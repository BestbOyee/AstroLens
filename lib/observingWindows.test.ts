import * as Astronomy from "astronomy-engine";
import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { buildObservingWindows } from "@/lib/observingWindows";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

const location: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const equator: ObserverLocation = { latitude: 0, longitude: 0 };

const clearHorizon: HorizonProfile = { points: [] };

const clearWeather = {
  cloudCover: 0,
  relativeHumidity: 50,
  windSpeedKmh: 5,
  temperatureC: 10,
  visibilityKm: 30,
};

const cloudyWeather = { ...clearWeather, cloudCover: 100 };

const night = new Date("2026-01-15T03:00:00Z");

/** Above 40° at every hour from the default latitude. */
const circumpolar: AstronomicalObject = {
  id: "test-circumpolar",
  name: "Test Circumpolar",
  type: "star",
  rightAscension: 6,
  declination: 89.9,
};

/** Circumpolar but always below the horizon from the default latitude. */
const neverRises: AstronomicalObject = {
  id: "test-never-rises",
  name: "Test Never Rises",
  type: "star",
  rightAscension: 18,
  declination: -89.9,
};

/**
 * At the equator, declination 0 puts the object at altitude 90° − |hour angle|.
 * Seven sidereal hours before transit is therefore about −15°, rising.
 */
function risingObject(from: Date): AstronomicalObject {
  const sidereal = Astronomy.SiderealTime(from);
  const rightAscension = (((sidereal + 7) % 24) + 24) % 24;

  return {
    id: "test-rising",
    name: "Test Rising",
    type: "star",
    rightAscension,
    declination: 0,
  };
}

describe("buildObservingWindows", () => {
  it("returns a six-hour window for an always-usable target", () => {
    const window = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
      { weather: clearWeather },
    ).get(circumpolar.id);

    expect(window).not.toBeNull();
    expect(window?.startsNow).toBe(true);
    expect(window?.start.getTime()).toBe(night.getTime());
    expect(window?.end.getTime()).toBe(night.getTime() + 6 * 3_600_000);
    expect(window?.durationMinutes).toBe(360);
    expect(window?.peakAltitude).toBeGreaterThan(40);
    expect(window?.peakScore).toBeGreaterThan(0);
    expect(window?.peakTime.getTime()).toBeGreaterThanOrEqual(
      window?.start.getTime() ?? 0,
    );
  });

  it("returns null when the measured horizon blocks the target all night", () => {
    const tallHorizon: HorizonProfile = {
      points: [{ azimuth: 0, altitude: 60 }],
    };
    const window = buildObservingWindows(
      [circumpolar],
      location,
      tallHorizon,
      night,
      4,
      { weather: clearWeather },
    ).get(circumpolar.id);

    expect(window).toBeNull();
  });

  it("starts a later window for a target that rises during the sweep", () => {
    const from = new Date("2026-03-20T00:00:00Z");
    const object = risingObject(from);
    const window = buildObservingWindows(
      [object],
      equator,
      clearHorizon,
      from,
      4,
      { weather: clearWeather },
    ).get(object.id);

    expect(window).not.toBeNull();
    expect(window?.startsNow).toBe(false);
    expect(window?.start.getTime()).toBeGreaterThan(from.getTime());
    expect(window?.start.getTime()).toBeLessThanOrEqual(
      from.getTime() + 90 * 60_000,
    );
    expect(window?.end.getTime()).toBe(from.getTime() + 6 * 3_600_000);
    expect(window?.durationMinutes).toBeGreaterThanOrEqual(270);
  });

  it("keeps the geometric window while cloud cover lowers the peak score", () => {
    const clear = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
      { weather: clearWeather },
    ).get(circumpolar.id);
    const cloudy = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
      { weather: cloudyWeather },
    ).get(circumpolar.id);

    expect(clear).not.toBeNull();
    expect(cloudy).not.toBeNull();
    expect(cloudy?.start.getTime()).toBe(clear?.start.getTime());
    expect(cloudy?.peakScore).toBeLessThan(clear?.peakScore ?? 0);
  });

  it("moves the peak to a clearer hour when an hourly forecast is supplied", () => {
    const clearAfter = night.getTime() + 2 * 3_600_000;
    const window = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
      {
        weather: clearWeather,
        weatherAt: (time) =>
          time.getTime() < clearAfter ? cloudyWeather : clearWeather,
      },
    ).get(circumpolar.id);

    expect(window).not.toBeNull();
    expect(window?.peakTime.getTime()).toBeGreaterThanOrEqual(clearAfter);
    expect(window?.peakCloudCover).toBe(0);
  });

  it("falls back to the current weather when the forecast has no value", () => {
    const window = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
      { weather: cloudyWeather, weatherAt: () => null },
    ).get(circumpolar.id);

    expect(window?.peakCloudCover).toBe(100);
  });

  it("reports no cloud cover when weather is unavailable", () => {
    const window = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
    ).get(circumpolar.id);

    expect(window?.peakCloudCover).toBeNull();
  });

  it("reports no window for a target that never clears the horizon", () => {
    const windows = buildObservingWindows(
      [neverRises],
      location,
      clearHorizon,
      night,
      4,
      { weather: clearWeather },
    );

    expect(windows.get(neverRises.id)).toBeNull();
  });

  it("does not plan a window for the Sun while it is up", () => {
    const noonish = new Date("2026-07-01T17:00:00Z");
    const sun = astronomicalObjects.find((object) => object.id === "sun");
    if (!sun) throw new Error("Missing Sun");

    const window = buildObservingWindows(
      [sun],
      location,
      clearHorizon,
      noonish,
      4,
      { weather: clearWeather },
    ).get("sun");

    expect(window).toBeNull();
  });

  it("honors the requested range and sampling step", () => {
    const window = buildObservingWindows(
      [circumpolar],
      location,
      clearHorizon,
      night,
      4,
      { weather: clearWeather, hours: 2, stepMinutes: 30 },
    ).get(circumpolar.id);

    expect(window?.end.getTime()).toBe(night.getTime() + 2 * 3_600_000);
    expect(window?.durationMinutes).toBe(120);
  });

  it("returns an entry for every requested object", () => {
    const windows = buildObservingWindows(
      astronomicalObjects,
      location,
      clearHorizon,
      night,
      5,
      { weather: clearWeather },
    );

    expect(windows.size).toBe(astronomicalObjects.length);
    for (const object of astronomicalObjects) {
      expect(windows.has(object.id)).toBe(true);
    }
  });
});
