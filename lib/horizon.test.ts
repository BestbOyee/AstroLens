
import { describe, expect, it } from "vitest";
import {
  estimateHorizonAltitude,
  getHorizonAltitude,
  MAX_INTERPOLATION_GAP_DEGREES,
} from "@/lib/horizon";
import type { HorizonProfile } from "@/types/astronomy";

const sampleHorizon: HorizonProfile = {
  points: [
    { azimuth: 0, altitude: 8 },
    { azimuth: 45, altitude: 12 },
    { azimuth: 90, altitude: 4 },
    { azimuth: 135, altitude: 4 },
    { azimuth: 180, altitude: 7 },
    { azimuth: 225, altitude: 18 },
    { azimuth: 270, altitude: 25 },
    { azimuth: 315, altitude: 15 },
  ],
};

describe("getHorizonAltitude", () => {
  it("returns the altitude at an exact azimuth", () => {
    expect(getHorizonAltitude(0, sampleHorizon)).toBe(8);
    expect(getHorizonAltitude(90, sampleHorizon)).toBe(4);
  });

  it("interpolates between adjacent points", () => {
    expect(getHorizonAltitude(22.5, sampleHorizon)).toBe(10);
  });

  it("handles azimuths that wrap around north", () => {
    expect(getHorizonAltitude(337.5, sampleHorizon)).toBe(11.5);
  });

  it("normalizes azimuths outside 0–360 degrees", () => {
    expect(getHorizonAltitude(360, sampleHorizon)).toBe(8);
    expect(getHorizonAltitude(-45, sampleHorizon)).toBe(15);
  });

  it("returns zero for an empty horizon profile", () => {
    expect(
      getHorizonAltitude(180, { points: [] })
    ).toBe(0);
  });

  it("reports where an altitude came from", () => {
    expect(estimateHorizonAltitude(90, sampleHorizon)).toMatchObject({
      altitude: 4,
      source: "measured",
      gapDegrees: null,
    });

    expect(estimateHorizonAltitude(22.5, sampleHorizon)).toMatchObject({
      altitude: 10,
      source: "interpolated",
      gapDegrees: 45,
      conservative: false,
    });

    expect(estimateHorizonAltitude(180, { points: [] })).toMatchObject({
      altitude: 0,
      source: "none",
    });
  });

  it("does not interpolate across a gap wider than the limit", () => {
    const sparse: HorizonProfile = {
      points: [
        { azimuth: 0, altitude: 5 },
        { azimuth: 90, altitude: 20 },
      ],
    };

    expect(MAX_INTERPOLATION_GAP_DEGREES).toBe(45);

    const estimate = estimateHorizonAltitude(45, sparse);

    expect(estimate).toMatchObject({
      altitude: 20,
      source: "bounded",
      gapDegrees: 90,
      conservative: true,
    });
    expect(getHorizonAltitude(45, sparse)).toBe(20);
  });

  it("uses one measurement as a constant horizon", () => {
    const profile: HorizonProfile = {
      points: [{ azimuth: 120, altitude: 7 }],
    };

    expect(estimateHorizonAltitude(300, profile)).toMatchObject({
      altitude: 7,
      source: "constant",
    });
  });

  it("rejects invalid horizon altitudes", () => {
    expect(() =>
      getHorizonAltitude(90, {
        points: [{ azimuth: 90, altitude: 95 }],
      })
    ).toThrow();
  });
});
