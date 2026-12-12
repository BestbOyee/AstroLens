import { describe, expect, it } from "vitest";

import type { SkyTarget } from "@/lib/skyScene";
import {
  buildMarkerAtlasPlan,
  hasPhaseDisc,
  markerAtlasSignature,
  markerSymbolForTarget,
  MARKER_ATLAS_COLUMNS,
  phaseBucket,
} from "@/lib/targetMarkerAtlas";

function target(overrides: Partial<SkyTarget> & { id: string }): SkyTarget {
  return {
    name: overrides.id,
    type: "planet",
    altitude: 30,
    azimuth: 90,
    ...overrides,
  };
}

const VENUS = target({
  id: "venus",
  type: "planet",
  phaseFraction: 0.5,
  angularDiameterArcsec: 24,
  phaseLitSide: "right",
});

const MOON = target({
  id: "moon",
  type: "moon",
  phaseFraction: 0.5,
  angularDiameterArcsec: 1800,
  phaseLitSide: "right",
});

describe("marker symbols", () => {
  it("gives the Sun its own symbol and falls back for unknown types", () => {
    expect(markerSymbolForTarget(target({ id: "sun", type: "star" }))).toBe(
      "sun",
    );
    expect(
      markerSymbolForTarget(target({ id: "m31", type: "galaxy" })),
    ).toBe("galaxy");
    expect(
      markerSymbolForTarget(target({ id: "mystery", type: "comet" })),
    ).toBe("object");
  });

  it("uses a symbol only when there is no phase disc", () => {
    expect(markerSymbolForTarget(VENUS)).toBeNull();
    expect(
      markerSymbolForTarget(
        target({ id: "mars", type: "planet", angularDiameterArcsec: 8 }),
      ),
    ).toBe("planet");
  });

  it("requires both phase geometry fields", () => {
    expect(hasPhaseDisc(VENUS)).toBe(true);
    expect(
      hasPhaseDisc(
        target({ id: "mars", angularDiameterArcsec: 8 }),
      ),
    ).toBe(false);
  });

  it("buckets and clamps the illuminated fraction", () => {
    expect(phaseBucket(0)).toBe(0);
    expect(phaseBucket(1)).toBe(1);
    expect(phaseBucket(0.52)).toBe(0.5);
    expect(phaseBucket(-4)).toBe(0);
    expect(phaseBucket(4)).toBe(1);
  });
});

describe("buildMarkerAtlasPlan", () => {
  it("returns an empty plan for no targets", () => {
    expect(buildMarkerAtlasPlan([])).toEqual({
      columns: MARKER_ATLAS_COLUMNS,
      rows: 0,
      cells: [],
      cellByTargetId: {},
    });
  });

  it("shares one cell per symbol and maps every target to it", () => {
    const plan = buildMarkerAtlasPlan([
      target({ id: "jupiter", type: "planet" }),
      target({ id: "m31", type: "galaxy" }),
      target({ id: "m42", type: "nebula" }),
      target({ id: "m45", type: "cluster" }),
      target({ id: "sun", type: "star" }),
    ]);

    expect(plan.cells).toEqual([
      { kind: "symbol", symbol: "planet" },
      { kind: "symbol", symbol: "galaxy" },
      { kind: "symbol", symbol: "nebula" },
      { kind: "symbol", symbol: "cluster" },
      { kind: "symbol", symbol: "sun" },
    ]);
    expect(plan.cellByTargetId.jupiter).toBe(0);
    expect(plan.cellByTargetId.sun).toBe(4);
    expect(plan.rows).toBe(2);
  });

  it("deduplicates identical phase discs but keeps Moon fill distinct", () => {
    const plan = buildMarkerAtlasPlan([
      VENUS,
      target({
        id: "mercury",
        type: "planet",
        phaseFraction: 0.51,
        angularDiameterArcsec: 7,
        phaseLitSide: "right",
      }),
      MOON,
    ]);

    expect(plan.cells).toEqual([
      { kind: "disc", fill: "planet", bucket: 0.5, litSide: "right" },
      { kind: "disc", fill: "moon", bucket: 0.5, litSide: "right" },
    ]);
    expect(plan.cellByTargetId.venus).toBe(0);
    expect(plan.cellByTargetId.mercury).toBe(0);
    expect(plan.cellByTargetId.moon).toBe(1);
  });

  it("gives opposite lit limbs their own cells", () => {
    const plan = buildMarkerAtlasPlan([
      VENUS,
      target({
        id: "venus-left",
        phaseFraction: 0.5,
        angularDiameterArcsec: 24,
        phaseLitSide: "left",
      }),
    ]);

    expect(plan.cellByTargetId.venus).toBe(0);
    expect(plan.cellByTargetId["venus-left"]).toBe(1);
    expect(plan.rows).toBe(1);
  });
});

describe("markerAtlasSignature", () => {
  it("stays fixed across a scene refresh that keeps the same cells", () => {
    const first = buildMarkerAtlasPlan([VENUS, MOON]);
    const refreshed = buildMarkerAtlasPlan([
      { ...VENUS, altitude: 41, azimuth: 212 },
      { ...MOON, altitude: 8, azimuth: 95 },
    ]);

    expect(markerAtlasSignature(refreshed)).toBe(markerAtlasSignature(first));
  });

  it("changes when a symbol set or a phase bucket changes", () => {
    const base = markerAtlasSignature(buildMarkerAtlasPlan([VENUS, MOON]));
    const newSymbol = markerAtlasSignature(
      buildMarkerAtlasPlan([
        VENUS,
        MOON,
        target({ id: "m31", type: "galaxy" }),
      ]),
    );
    const newPhase = markerAtlasSignature(
      buildMarkerAtlasPlan([
        { ...VENUS, phaseFraction: 0.62 },
        MOON,
      ]),
    );

    expect(newSymbol).not.toBe(base);
    expect(newPhase).not.toBe(base);
  });
});
