import { describe, expect, it } from "vitest";

import {
  compareHorizonMeasurement,
  findComparableMeasurement,
  listRescanTargets,
  rescanSectorForAzimuth,
} from "@/lib/horizonRescan";
import type { HorizonPoint, HorizonProfile } from "@/types/astronomy";

function point(
  azimuth: number,
  altitude: number,
  uncertaintyDegrees?: number,
): HorizonPoint {
  return {
    azimuth,
    altitude,
    measurement: {
      method: "scan",
      measuredAt: "2026-10-01T00:00:00.000Z",
      reviewed: true,
      ...(uncertaintyDegrees === undefined
        ? {}
        : { uncertaintyDegrees }),
    },
  };
}

describe("rescanSectorForAzimuth", () => {
  it("maps azimuths into 15° sectors", () => {
    expect(rescanSectorForAzimuth(0)).toBe(0);
    expect(rescanSectorForAzimuth(7.5)).toBe(0);
    expect(rescanSectorForAzimuth(15)).toBe(1);
    expect(rescanSectorForAzimuth(359)).toBe(23);
    expect(rescanSectorForAzimuth(-1)).toBe(23);
  });

  it("falls back to 24 sectors for invalid counts", () => {
    expect(rescanSectorForAzimuth(90, 0)).toBe(6);
    expect(rescanSectorForAzimuth(90, 2.5)).toBe(6);
  });
});

describe("listRescanTargets", () => {
  it("groups stored measurements by sector and sorts them", () => {
    const profile: HorizonProfile = {
      points: [
        point(52, 12, 1.2),
        point(100, 4),
        point(48, 10),
        point(359, 6),
      ],
    };

    const targets = listRescanTargets(profile);

    expect(targets.map((target) => target.sector)).toEqual([3, 6, 23]);
    expect(targets[0]).toMatchObject({
      sector: 3,
      sectorCenterDegrees: 52.5,
    });
    expect(targets[0].measurements.map((p) => p.azimuth)).toEqual([
      48, 52,
    ]);
    expect(targets[2].measurements.map((p) => p.azimuth)).toEqual([359]);
  });

  it("omits sectors with no stored measurement", () => {
    const targets = listRescanTargets({
      points: [point(200, 3)],
    });

    expect(targets).toHaveLength(1);
    expect(targets[0].sector).toBe(13);
  });

  it("returns no targets for an empty profile", () => {
    expect(listRescanTargets({ points: [] })).toEqual([]);
  });
});

describe("findComparableMeasurement", () => {
  const points = [point(0, 5), point(10, 8), point(200, 3)];

  it("finds the nearest stored measurement within the radius", () => {
    expect(findComparableMeasurement(8, points)?.altitude).toBe(8);
    expect(findComparableMeasurement(2, points)?.altitude).toBe(5);
  });

  it("returns null beyond the radius", () => {
    expect(findComparableMeasurement(30, points)).toBeNull();
  });

  it("uses angular distance across north", () => {
    expect(findComparableMeasurement(359, points)?.altitude).toBe(5);
  });
});

describe("compareHorizonMeasurement", () => {
  it("reports no comparison without a previous measurement", () => {
    expect(
      compareHorizonMeasurement(null, { altitude: 8 }),
    ).toMatchObject({
      previous: null,
      deltaDegrees: null,
      thresholdDegrees: 2,
      changed: false,
      withinUncertainty: false,
    });
  });

  it("flags a change larger than the combined uncertainty", () => {
    const comparison = compareHorizonMeasurement(point(20, 10, 1), {
      altitude: 15,
      uncertaintyDegrees: 1,
    });

    expect(comparison).toMatchObject({
      deltaDegrees: 5,
      thresholdDegrees: 2,
      changed: true,
      withinUncertainty: false,
    });
  });

  it("treats a difference inside the combined uncertainty as unchanged", () => {
    const comparison = compareHorizonMeasurement(point(20, 10, 2), {
      altitude: 13,
      uncertaintyDegrees: 2,
    });

    expect(comparison).toMatchObject({
      deltaDegrees: 3,
      thresholdDegrees: 4,
      changed: false,
      withinUncertainty: true,
    });
  });

  it("never drops the threshold below 2°", () => {
    const comparison = compareHorizonMeasurement(
      {
        azimuth: 20,
        altitude: 10,
        measurement: {
          method: "manual",
          measuredAt: "2026-01-01T00:00:00.000Z",
          reviewed: true,
        },
      },
      { altitude: 11.9 },
    );

    expect(comparison.thresholdDegrees).toBe(2);
    expect(comparison.changed).toBe(false);
  });

  it("flags a negative change", () => {
    const comparison = compareHorizonMeasurement(point(20, 10), {
      altitude: 4,
    });

    expect(comparison.deltaDegrees).toBe(-6);
    expect(comparison.changed).toBe(true);
  });
});
