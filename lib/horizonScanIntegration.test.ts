import { describe, expect, it } from "vitest";

import {
  mergeManualHorizonMeasurement,
  mergeReviewedHorizonMeasurements,
} from "@/lib/horizonScanIntegration";
import type { HorizonProfile } from "@/types/astronomy";

const REVIEWED_AT = new Date("2026-12-07T18:00:00.000Z");

function profile(
  points: HorizonProfile["points"],
): HorizonProfile {
  return { points };
}

describe("mergeReviewedHorizonMeasurements", () => {
  it("replaces a stored point within 7.5° and keeps the others", () => {
    const current = profile([
      {
        azimuth: 45,
        altitude: 10,
        measurement: {
          method: "manual",
          measuredAt: "2026-01-01T00:00:00.000Z",
          reviewed: true,
        },
      },
      {
        azimuth: 90,
        altitude: 4,
        measurement: {
          method: "manual",
          measuredAt: "2026-01-01T00:00:00.000Z",
          reviewed: true,
        },
      },
    ]);

    const merged = mergeReviewedHorizonMeasurements(
      current,
      [{ azimuth: 50, altitude: 14, capturedAt: "2026-12-01T22:00:00Z" }],
      REVIEWED_AT,
    );

    expect(merged.points).toHaveLength(2);
    expect(merged.points[0]).toMatchObject({
      azimuth: 50,
      altitude: 14,
      measurement: {
        method: "scan",
        measuredAt: "2026-12-01T22:00:00.000Z",
        reviewed: true,
      },
    });
    expect(merged.points[1]).toEqual(current.points[1]);
  });

  it("keeps a point 7.6° away", () => {
    const merged = mergeReviewedHorizonMeasurements(
      profile([{ azimuth: 0, altitude: 5 }]),
      [{ azimuth: 7.6, altitude: 9 }],
      REVIEWED_AT,
    );

    expect(merged.points).toHaveLength(2);
  });

  it("records quality and combined uncertainty", () => {
    const merged = mergeReviewedHorizonMeasurements(
      profile([]),
      [
        {
          azimuth: 120,
          altitude: 7.2,
          quality: "fair",
          uncertaintyDegrees: 1.6,
        },
      ],
      REVIEWED_AT,
    );

    expect(merged.points[0].measurement).toEqual({
      method: "scan",
      measuredAt: REVIEWED_AT.toISOString(),
      reviewed: true,
      quality: "fair",
      uncertaintyDegrees: 1.6,
    });
  });

  it("falls back to the review time for a missing capture time", () => {
    const merged = mergeReviewedHorizonMeasurements(
      profile([]),
      [{ azimuth: 200, altitude: 3, capturedAt: "invalid" }],
      REVIEWED_AT,
    );

    expect(merged.points[0].measurement?.measuredAt).toBe(
      REVIEWED_AT.toISOString(),
    );
  });

  it("ignores invalid altitudes and unpredictable azimuths", () => {
    const merged = mergeReviewedHorizonMeasurements(
      profile([{ azimuth: 0, altitude: 5 }]),
      [
        { azimuth: 20, altitude: 95 },
        { azimuth: Number.NaN, altitude: 4 },
      ],
      REVIEWED_AT,
    );

    expect(merged.points).toEqual([{ azimuth: 0, altitude: 5 }]);
  });

  it("sorts the merged profile by azimuth", () => {
    const merged = mergeReviewedHorizonMeasurements(
      profile([
        { azimuth: 300, altitude: 5 },
        { azimuth: 20, altitude: 5 },
      ]),
      [{ azimuth: 100, altitude: 8 }],
      REVIEWED_AT,
    );

    expect(merged.points.map((point) => point.azimuth)).toEqual([
      20, 100, 300,
    ]);
  });
});

describe("mergeManualHorizonMeasurement", () => {
  it("adds one manual measurement without discarding scan points", () => {
    const current = profile([
      {
        azimuth: 15,
        altitude: 6,
        measurement: {
          method: "scan",
          measuredAt: "2026-10-01T00:00:00.000Z",
          reviewed: true,
          quality: "good",
          uncertaintyDegrees: 1.1,
        },
      },
      {
        azimuth: 30,
        altitude: 8,
        measurement: {
          method: "scan",
          measuredAt: "2026-10-01T00:00:00.000Z",
          reviewed: true,
        },
      },
    ]);

    const merged = mergeManualHorizonMeasurement(
      current,
      120,
      12,
      REVIEWED_AT,
    );

    expect(merged.points).toHaveLength(3);
    expect(merged.points[0]).toEqual(current.points[0]);
    expect(merged.points[2]).toEqual({
      azimuth: 120,
      altitude: 12,
      measurement: {
        method: "manual",
        measuredAt: REVIEWED_AT.toISOString(),
        reviewed: true,
      },
    });
  });

  it("replaces a nearby measurement with a manual one", () => {
    const merged = mergeManualHorizonMeasurement(
      profile([
        {
          azimuth: 45,
          altitude: 10,
          measurement: {
            method: "scan",
            measuredAt: "2026-10-01T00:00:00.000Z",
            reviewed: true,
            uncertaintyDegrees: 1,
          },
        },
      ]),
      45,
      16,
      REVIEWED_AT,
    );

    expect(merged.points).toHaveLength(1);
    expect(merged.points[0]).toMatchObject({
      azimuth: 45,
      altitude: 16,
      measurement: { method: "manual", reviewed: true },
    });
  });

  it("returns the profile unchanged for invalid input", () => {
    const current = profile([{ azimuth: 0, altitude: 5 }]);

    expect(mergeManualHorizonMeasurement(current, 10, -1)).toBe(current);
    expect(
      mergeManualHorizonMeasurement(current, Number.NaN, 5),
    ).toBe(current);
  });
});
