import { describe, expect, it } from "vitest";

import {
  combineUncertaintyDegrees,
  formatMeasurementSource,
  measurementUncertaintyDegrees,
  parseHorizonMeasurement,
  parseHorizonProfile,
  summarizeHorizonProvenance,
} from "@/lib/horizonMeasurements";
import type { HorizonProfile } from "@/types/astronomy";

const MEASUREMENT = {
  method: "scan" as const,
  measuredAt: "2026-10-09T21:15:00.000Z",
  reviewed: true,
  quality: "fair" as const,
  uncertaintyDegrees: 1.4,
};

describe("combineUncertaintyDegrees", () => {
  it("combines terms in quadrature", () => {
    expect(combineUncertaintyDegrees([3, 4])).toBe(5);
    expect(combineUncertaintyDegrees([1, 1, 1])).toBe(1.7);
  });

  it("returns null when nothing is known", () => {
    expect(combineUncertaintyDegrees([])).toBeNull();
    expect(
      combineUncertaintyDegrees([undefined, null, Number.NaN, -2]),
    ).toBeNull();
  });

  it("caps the combined term at 25°", () => {
    expect(combineUncertaintyDegrees([20, 20])).toBe(25);
  });
});

describe("parseHorizonMeasurement", () => {
  it("accepts a valid scan measurement and normalizes the timestamp", () => {
    expect(
      parseHorizonMeasurement({
        ...MEASUREMENT,
        measuredAt: "2026-10-09T21:15:00Z",
      }),
    ).toEqual({
      ...MEASUREMENT,
      measuredAt: "2026-10-09T21:15:00.000Z",
    });
  });

  it("rejects malformed provenance", () => {
    expect(parseHorizonMeasurement(null)).toBeUndefined();
    expect(
      parseHorizonMeasurement({ ...MEASUREMENT, method: "guess" }),
    ).toBeUndefined();
    expect(
      parseHorizonMeasurement({ ...MEASUREMENT, measuredAt: "not a date" }),
    ).toBeUndefined();
    expect(
      parseHorizonMeasurement({ ...MEASUREMENT, reviewed: "yes" }),
    ).toBeUndefined();
  });

  it("drops an invalid quality or uncertainty but keeps the measurement", () => {
    expect(
      parseHorizonMeasurement({
        ...MEASUREMENT,
        quality: "excellent",
        uncertaintyDegrees: 400,
      }),
    ).toEqual({
      method: "scan",
      measuredAt: MEASUREMENT.measuredAt,
      reviewed: true,
    });
  });
});

describe("measurementUncertaintyDegrees", () => {
  it("returns a recorded uncertainty within range", () => {
    expect(
      measurementUncertaintyDegrees({
        measurement: MEASUREMENT,
      }),
    ).toBe(1.4);
  });

  it("returns null for missing or implausible values", () => {
    expect(measurementUncertaintyDegrees({})).toBeNull();
    expect(
      measurementUncertaintyDegrees({
        measurement: { ...MEASUREMENT, uncertaintyDegrees: 90 },
      }),
    ).toBeNull();
  });
});

describe("parseHorizonProfile", () => {
  it("keeps valid points, normalizes azimuths, and preserves provenance", () => {
    const profile = parseHorizonProfile({
      points: [
        { azimuth: 350, altitude: 4, measurement: MEASUREMENT },
        { azimuth: -10, altitude: 6 },
      ],
    });

    expect(profile.points).toHaveLength(1);
    expect(profile.points[0]).toEqual({
      azimuth: 350,
      altitude: 4,
      measurement: MEASUREMENT,
    });
  });

  it("drops invalid points and falls back to an empty profile", () => {
    expect(
      parseHorizonProfile({
        points: [
          { azimuth: 10, altitude: 4 },
          { azimuth: 400, altitude: 5 },
          { azimuth: 20, altitude: -1 },
          { azimuth: 30, altitude: 95 },
          "nope",
        ],
      }).points,
    ).toEqual([{ azimuth: 10, altitude: 4 }]);

    expect(parseHorizonProfile(null).points).toEqual([]);
    expect(parseHorizonProfile({ points: "none" }).points).toEqual([]);
  });

  it("strips invalid metadata but keeps the measured altitude", () => {
    const profile = parseHorizonProfile({
      points: [
        {
          azimuth: 90,
          altitude: 12,
          measurement: { ...MEASUREMENT, reviewed: null },
        },
      ],
    });

    expect(profile.points).toEqual([{ azimuth: 90, altitude: 12 }]);
  });

  it("collapses duplicate azimuths so interpolation cannot throw", () => {
    const profile = parseHorizonProfile({
      points: [
        { azimuth: 45, altitude: 5 },
        { azimuth: 45, altitude: 9 },
      ],
    });

    expect(profile.points).toEqual([{ azimuth: 45, altitude: 5 }]);
  });
});

describe("summarizeHorizonProvenance", () => {
  const profile: HorizonProfile = {
    points: [
      {
        azimuth: 0,
        altitude: 4,
        measurement: { ...MEASUREMENT, uncertaintyDegrees: 1 },
      },
      {
        azimuth: 15,
        altitude: 6,
        measurement: {
          method: "manual",
          measuredAt: "2026-11-02T10:00:00.000Z",
          reviewed: true,
        },
      },
      { azimuth: 30, altitude: 8 },
    ],
  };

  it("counts methods, review state, and unrecorded points", () => {
    const summary = summarizeHorizonProvenance(profile);

    expect(summary).toMatchObject({
      total: 3,
      measured: 2,
      scanned: 1,
      manual: 1,
      reviewed: 2,
      unrecorded: 1,
      medianUncertaintyDegrees: 1,
    });
  });

  it("reports the oldest and newest measurement times", () => {
    const summary = summarizeHorizonProvenance(profile);

    expect(summary.oldestMeasuredAt).toBe("2026-10-09T21:15:00.000Z");
    expect(summary.newestMeasuredAt).toBe("2026-11-02T10:00:00.000Z");
  });

  it("handles an empty profile", () => {
    expect(summarizeHorizonProvenance({ points: [] })).toMatchObject({
      total: 0,
      measured: 0,
      medianUncertaintyDegrees: null,
      oldestMeasuredAt: null,
    });
  });
});

describe("formatMeasurementSource", () => {
  it("renders method, quality, uncertainty, and date", () => {
    expect(formatMeasurementSource(MEASUREMENT)).toBe(
      "Scanned · Fair · ±1.4° · 2026-10-09",
    );
  });

  it("omits unknown fields", () => {
    expect(
      formatMeasurementSource({
        method: "manual",
        measuredAt: "2026-01-02T00:00:00.000Z",
        reviewed: true,
      }),
    ).toBe("Manual · 2026-01-02");
  });
});
