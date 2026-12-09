import { describe, expect, it } from "vitest";

import {
  angularSeparationDegrees,
  assessWeather,
  getAirmass,
  getMoonConditions,
  getMoonInterference,
  getSunConditions,
} from "@/lib/observingConditions";
import type { MoonConditions, ObserverLocation } from "@/types/astronomy";

const location: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const winterMidnight = new Date("2026-01-01T05:00:00Z");

function moon(overrides: Partial<MoonConditions> = {}): MoonConditions {
  return {
    altitude: 45,
    azimuth: 180,
    illumination: 0.9,
    phase: "Waxing Gibbous",
    phaseAngleDegrees: 135,
    ...overrides,
  };
}

describe("observing conditions", () => {
  it("reports astronomical night and a clear weather factor", () => {
    const sun = getSunConditions(location, winterMidnight);
    const weather = assessWeather({
      cloudCover: 0,
      relativeHumidity: 50,
      windSpeedKmh: 5,
      temperatureC: 12,
      visibilityKm: 30,
    });

    expect(sun.phase).toBe("night");
    expect(sun.darknessFactor).toBe(1);
    expect(weather.available).toBe(true);
    expect(weather.factor).toBe(1);
    expect(weather.limitations).toEqual([]);
  });

  it("reduces the weather factor as cloud cover increases", () => {
    const partial = assessWeather({
      cloudCover: 50,
      relativeHumidity: 50,
      windSpeedKmh: 5,
      temperatureC: 12,
      visibilityKm: 30,
    });
    const heavy = assessWeather({
      cloudCover: 95,
      relativeHumidity: 50,
      windSpeedKmh: 5,
      temperatureC: 12,
      visibilityKm: 30,
    });

    expect(partial.factor).toBeLessThan(1);
    expect(heavy.factor).toBeLessThan(partial.factor);
    expect(partial.limitations.length).toBeGreaterThan(0);
  });

  it("marks missing weather as unavailable without applying a bonus", () => {
    const weather = assessWeather(null);

    expect(weather.available).toBe(false);
    expect(weather.factor).toBe(1);
    expect(weather.limitations[0]).toContain("unavailable");
  });

  it("calculates lunar position and illuminated fraction", () => {
    const moonConditions = getMoonConditions(location, winterMidnight);

    expect(Number.isFinite(moonConditions.altitude)).toBe(true);
    expect(moonConditions.azimuth).toBeGreaterThanOrEqual(0);
    expect(moonConditions.azimuth).toBeLessThan(360);
    expect(moonConditions.illumination).toBeGreaterThanOrEqual(0);
    expect(moonConditions.illumination).toBeLessThanOrEqual(1);
    expect(moonConditions.phase.length).toBeGreaterThan(0);
  });

  it("computes great-circle separation", () => {
    expect(
      angularSeparationDegrees(
        { altitude: 45, azimuth: 10 },
        { altitude: 45, azimuth: 10 },
      ),
    ).toBeCloseTo(0, 8);
    expect(
      angularSeparationDegrees(
        { altitude: 0, azimuth: 0 },
        { altitude: 0, azimuth: 90 },
      ),
    ).toBeCloseTo(90, 8);
  });

  it("makes lunar interference object-dependent and separation-dependent", () => {
    const target = { altitude: 35, azimuth: 185 };
    const closeGalaxy = getMoonInterference(
      moon({ altitude: 50, azimuth: 180 }),
      target,
      "galaxy",
    );
    const farGalaxy = getMoonInterference(
      moon({ altitude: 50, azimuth: 0 }),
      target,
      "galaxy",
    );
    const closePlanet = getMoonInterference(
      moon({ altitude: 50, azimuth: 180 }),
      target,
      "planet",
    );

    expect(closeGalaxy.factor).toBeLessThan(farGalaxy.factor);
    expect(closePlanet.factor).toBeGreaterThan(closeGalaxy.factor);
  });

  it("applies no lunar penalty when the Moon is below the horizon", () => {
    const result = getMoonInterference(
      moon({ altitude: -5 }),
      { altitude: 40, azimuth: 180 },
      "nebula",
    );

    expect(result.factor).toBe(1);
    expect(result.positive).toContain("below the horizon");
  });

  it("returns relative airmass of one at the zenith and grows lower down", () => {
    expect(getAirmass(90)).toBe(1);
    expect(getAirmass(30)).toBeGreaterThan(getAirmass(60));
    expect(getAirmass(10)).toBeGreaterThan(1);
    expect(() => getAirmass(Number.NaN)).toThrow();
  });
});
