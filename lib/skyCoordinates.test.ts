import { describe, expect, it } from "vitest";

import {
  MAX_VIEW_PITCH_DEGREES,
  clampViewPitch,
  compassLabel,
  horizonToVector,
  vectorToHorizon,
  viewDirection,
} from "@/lib/skyCoordinates";

describe("horizonToVector", () => {
  it("places the cardinal horizon directions in the EUN frame", () => {
    const north = horizonToVector(0, 0);
    const east = horizonToVector(0, 90);
    const south = horizonToVector(0, 180);
    const west = horizonToVector(0, 270);

    expect(north.x).toBeCloseTo(0, 12);
    expect(north.y).toBeCloseTo(0, 12);
    expect(north.z).toBeCloseTo(1, 12);

    expect(east.x).toBeCloseTo(1, 12);
    expect(east.y).toBeCloseTo(0, 12);
    expect(east.z).toBeCloseTo(0, 12);

    expect(south.x).toBeCloseTo(0, 12);
    expect(south.y).toBeCloseTo(0, 12);
    expect(south.z).toBeCloseTo(-1, 12);

    expect(west.x).toBeCloseTo(-1, 12);
    expect(west.y).toBeCloseTo(0, 12);
    expect(west.z).toBeCloseTo(0, 12);
  });

  it("places the zenith on +Y", () => {
    const zenith = horizonToVector(90, 123);

    expect(zenith.x).toBeCloseTo(0, 12);
    expect(zenith.y).toBeCloseTo(1, 12);
    expect(zenith.z).toBeCloseTo(0, 12);
  });

  it("keeps altitude above the horizon further out in radius", () => {
    const point = horizonToVector(30, 0, 100);

    expect(point.y).toBeCloseTo(50, 10);
    expect(point.z).toBeCloseTo(86.6025403784, 6);
  });

  it("wraps azimuths outside 0–360", () => {
    expect(horizonToVector(0, 360).z).toBeCloseTo(1, 12);
    expect(horizonToVector(0, -90).x).toBeCloseTo(-1, 12);
  });

  it("rejects non-finite positions and invalid ranges", () => {
    expect(() => horizonToVector(Number.NaN, 0)).toThrow();
    expect(() => horizonToVector(0, Number.POSITIVE_INFINITY)).toThrow();
    expect(() => horizonToVector(91, 0)).toThrow();
    expect(() => horizonToVector(-91, 0)).toThrow();
    expect(() => horizonToVector(0, 0, 0)).toThrow();
  });
});

describe("vectorToHorizon", () => {
  it("recovers altitude and azimuth across the dome", () => {
    const samples = [
      { altitude: 0, azimuth: 0 },
      { altitude: 0, azimuth: 90 },
      { altitude: 30, azimuth: 45 },
      { altitude: 72, azimuth: 300 },
      { altitude: -20, azimuth: 179 },
      { altitude: 90, azimuth: 200 },
    ];

    for (const sample of samples) {
      const recovered = vectorToHorizon(
        horizonToVector(sample.altitude, sample.azimuth, 100),
      );

      expect(recovered.altitude).toBeCloseTo(sample.altitude, 8);
      if (Math.abs(sample.altitude) < 89.999) {
        expect(recovered.azimuth).toBeCloseTo(sample.azimuth, 8);
      }
    }
  });

  it("ignores the vector length", () => {
    const short = vectorToHorizon({ x: 0.5, y: 0.5, z: 0.7071067812 });
    const long = vectorToHorizon({
      x: 500,
      y: 500,
      z: 707.1067812,
    });

    expect(short.altitude).toBeCloseTo(long.altitude, 8);
    expect(short.azimuth).toBeCloseTo(long.azimuth, 8);
  });

  it("rejects zero-length and non-finite vectors", () => {
    expect(() => vectorToHorizon({ x: 0, y: 0, z: 0 })).toThrow();
    expect(() =>
      vectorToHorizon({ x: Number.NaN, y: 1, z: 0 }),
    ).toThrow();
  });
});

describe("viewDirection", () => {
  it("is the same transform as a horizontal position", () => {
    expect(viewDirection(52, 18)).toEqual(horizonToVector(18, 52));
  });
});

describe("clampViewPitch", () => {
  it("keeps the camera off the exact poles", () => {
    expect(clampViewPitch(90)).toBe(MAX_VIEW_PITCH_DEGREES);
    expect(clampViewPitch(-90)).toBe(-MAX_VIEW_PITCH_DEGREES);
    expect(clampViewPitch(12)).toBe(12);
    expect(clampViewPitch(Number.NaN)).toBe(0);
  });

  it("supports a tighter limit", () => {
    expect(clampViewPitch(70, 45)).toBe(45);
    expect(clampViewPitch(-70, 45)).toBe(-45);
  });
});

describe("compassLabel", () => {
  it("maps the 16-wind rose", () => {
    expect(compassLabel(0)).toBe("N");
    expect(compassLabel(22.5)).toBe("NNE");
    expect(compassLabel(45)).toBe("NE");
    expect(compassLabel(90)).toBe("E");
    expect(compassLabel(180)).toBe("S");
    expect(compassLabel(270)).toBe("W");
    expect(compassLabel(348.75)).toBe("N");
  });

  it("normalizes out-of-range azimuths", () => {
    expect(compassLabel(360)).toBe("N");
    expect(compassLabel(-45)).toBe("NW");
  });
});
