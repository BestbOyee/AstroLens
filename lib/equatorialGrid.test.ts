import { describe, expect, it } from "vitest";

import { buildEquatorialGrid } from "@/lib/equatorialGrid";
import { getStarPosition } from "@/lib/starField";

const location = { latitude: 40.7128, longitude: -74.006, elevation: 10 };
const date = new Date("2027-01-15T03:00:00Z");

describe("equatorial grid", () => {
  it("builds a full reference grid", () => {
    const segments = buildEquatorialGrid(location, date);

    expect(segments.length).toBeGreaterThan(900);

    for (const segment of segments) {
      expect(Number.isFinite(segment.from.altitude)).toBe(true);
      expect(Number.isFinite(segment.to.altitude)).toBe(true);
      expect(segment.from.altitude).toBeGreaterThanOrEqual(-90);
      expect(segment.from.altitude).toBeLessThanOrEqual(90);
      expect(segment.from.azimuth).toBeGreaterThanOrEqual(0);
      expect(segment.from.azimuth).toBeLessThan(360);
    }
  });

  it("uses the same precession and refraction path as the star field", () => {
    const segments = buildEquatorialGrid(location, date);
    const expected = getStarPosition(
      { rightAscension: 0, declination: 0 },
      location,
      date,
    );
    const match = segments.find(
      (segment) =>
        Math.abs(segment.from.altitude - expected.altitude) < 1e-6 &&
        Math.abs(segment.from.azimuth - expected.azimuth) < 1e-6,
    );

    expect(match).toBeDefined();
  });

  it("rejects an invalid observer location", () => {
    expect(() =>
      buildEquatorialGrid({ latitude: 120, longitude: 0 }, date),
    ).toThrow();
  });
});
