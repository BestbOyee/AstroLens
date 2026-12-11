import { describe, expect, it } from "vitest";

import { focusViewOnTarget, searchSkyTargets } from "@/lib/skyObjectSearch";
import type { SkyTarget } from "@/lib/skyScene";

function target(
  id: string,
  name: string,
  extra: Partial<SkyTarget> = {},
): SkyTarget {
  return {
    id,
    name,
    type: "nebula",
    altitude: 40,
    azimuth: 90,
    ...extra,
  };
}

const TARGETS: SkyTarget[] = [
  target("orion-nebula", "Orion Nebula"),
  target("andromeda-galaxy", "Andromeda Galaxy"),
  target("betelgeuse", "Betelgeuse", { type: "star" }),
  target("moon", "Moon", { type: "moon", blocked: true }),
  target("almach", "Almach", { type: "star" }),
  target("m31", "Andromeda"),
];

describe("searchSkyTargets", () => {
  it("returns nothing for a blank query", () => {
    expect(searchSkyTargets(TARGETS, "")).toEqual([]);
    expect(searchSkyTargets(TARGETS, "   ")).toEqual([]);
  });

  it("ranks exact, prefix, word-start, and substring matches in that order", () => {
    const results = searchSkyTargets(TARGETS, "andromeda", 5).map(
      (entry) => entry.id,
    );

    expect(results).toEqual(["m31", "andromeda-galaxy"]);
  });

  it("matches names case-insensitively", () => {
    expect(searchSkyTargets(TARGETS, "MOON")[0]?.id).toBe("moon");
  });

  it("matches accented names without requiring accents", () => {
    const targets = [target("alcyone", "Alcyóne")];

    expect(searchSkyTargets(targets, "alcyone")[0]?.id).toBe("alcyone");
  });

  it("matches a word-start query inside a longer name", () => {
    expect(searchSkyTargets(TARGETS, "neb")[0]?.id).toBe("orion-nebula");
  });

  it("does not match on object type", () => {
    expect(searchSkyTargets(TARGETS, "star")).toEqual([]);
  });

  it("returns no matches for an unknown name", () => {
    expect(searchSkyTargets(TARGETS, "zzz")).toEqual([]);
  });

  it("respects the limit and sorts equal matches alphabetically", () => {
    const results = searchSkyTargets(TARGETS, "a", 3);

    expect(results).toHaveLength(3);
    expect(results.map((entry) => entry.name)).toEqual([
      "Almach",
      "Andromeda",
      "Andromeda Galaxy",
    ]);
  });

  it("keeps blocked targets searchable so the finder can explain them", () => {
    expect(searchSkyTargets(TARGETS, "moon")[0]?.blocked).toBe(true);
  });
});

describe("focusViewOnTarget", () => {
  it("centres yaw on the target azimuth and pitch on its altitude", () => {
    const view = focusViewOnTarget({ altitude: 37.9, azimuth: 89.2 });

    expect(view.yaw).toBeCloseTo(89.2, 10);
    expect(view.pitch).toBe(37.9);
  });

  it("normalizes azimuth into 0–360°", () => {
    expect(focusViewOnTarget({ altitude: 10, azimuth: 370 }).yaw).toBe(10);
    expect(focusViewOnTarget({ altitude: 10, azimuth: -12 }).yaw).toBe(348);
  });

  it("centres a near-zenith target without stopping short of it", () => {
    expect(focusViewOnTarget({ altitude: 88, azimuth: 0 }).pitch).toBe(88);
    expect(focusViewOnTarget({ altitude: 90, azimuth: 0 }).pitch).toBe(90);
    expect(focusViewOnTarget({ altitude: -5, azimuth: 0 }).pitch).toBe(-5);
  });

  it("rejects non-finite angles instead of centring on NaN", () => {
    expect(() =>
      focusViewOnTarget({ altitude: Number.NaN, azimuth: 10 }),
    ).toThrow();
  });
});
