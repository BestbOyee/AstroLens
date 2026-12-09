import { describe, expect, it } from "vitest";

import { buildSessionPlan } from "@/lib/sessionPlanner";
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
const nightEnd = new Date("2026-01-15T09:00:00Z");

/** Always high above the horizon from the default latitude. */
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

/** Peaks at about 10° from the default latitude. */
const lowTarget: AstronomicalObject = {
  id: "test-low",
  name: "Test Low",
  type: "star",
  rightAscension: 6,
  declination: -39.3,
};

function plan(
  objects: AstronomicalObject[],
  options: Parameters<typeof buildSessionPlan>[6] = {},
) {
  return buildSessionPlan(
    objects,
    location,
    clearHorizon,
    night,
    nightEnd,
    4,
    { weather: clearWeather, ...options },
  );
}

describe("buildSessionPlan", () => {
  it("schedules an always-usable target with a reason", () => {
    const result = plan([circumpolar]);

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].object.id).toBe(circumpolar.id);
    expect(result.entries[0].start.getTime()).toBe(night.getTime());
    expect(result.entries[0].reason.length).toBeGreaterThan(0);
    expect(result.entries[0].score).toBeGreaterThan(0);
  });

  it("does not schedule a target that never clears the horizon", () => {
    const result = plan([neverRises]);

    expect(result.entries).toHaveLength(0);
    expect(result.targets[0].window).toBeNull();
  });

  it("honors the configured minimum altitude", () => {
    const strict = plan([lowTarget], { minAltitude: 20 });
    const relaxed = plan([lowTarget], { minAltitude: 5 });

    expect(strict.entries).toHaveLength(0);
    expect(relaxed.entries).toHaveLength(1);
    expect(relaxed.entries[0].window.peakAltitude).toBeLessThan(15);
  });

  it("keeps entries chronological, non-overlapping, and inside the session", () => {
    const result = plan([circumpolar, lowTarget], { minAltitude: 5 });

    expect(result.entries.length).toBeGreaterThan(0);

    for (let index = 0; index < result.entries.length; index += 1) {
      const entry = result.entries[index];
      expect(entry.start.getTime()).toBeGreaterThanOrEqual(night.getTime());
      expect(entry.end.getTime()).toBeLessThanOrEqual(nightEnd.getTime());
      expect(entry.end.getTime()).toBeGreaterThan(entry.start.getTime());

      if (index > 0) {
        expect(entry.start.getTime()).toBeGreaterThanOrEqual(
          result.entries[index - 1].end.getTime(),
        );
      }
    }
  });

  it("caps each block at the requested length", () => {
    const result = plan([circumpolar], { blockMinutes: 45 });

    expect(result.entries[0].end.getTime() - result.entries[0].start.getTime()).toBe(
      45 * 60_000,
    );
  });

  it("samples the session at the requested step", () => {
    const result = plan([circumpolar], { stepMinutes: 30 });

    expect(result.targets[0].samples).toHaveLength(13);
    expect(result.targets[0].samples[1].time.getTime()).toBe(
      night.getTime() + 30 * 60_000,
    );
  });

  it("lowers the peak score under cloud cover", () => {
    const clear = plan([circumpolar]);
    const cloudy = plan([circumpolar], { weather: cloudyWeather });

    expect(cloudy.targets[0].window?.peakScore).toBeLessThan(
      clear.targets[0].window?.peakScore ?? 0,
    );
  });

  it("does not schedule anything while the Sun is up", () => {
    const noon = new Date("2026-07-01T17:00:00Z");
    const result = buildSessionPlan(
      [circumpolar],
      location,
      clearHorizon,
      noon,
      new Date(noon.getTime() + 6 * 3_600_000),
      4,
      { weather: clearWeather },
    );

    expect(result.entries).toHaveLength(0);
  });

  it("reports the session conditions once", () => {
    const result = plan([circumpolar]);

    expect(result.conditions.sun.phase).toBe("night");
    expect(result.conditions.weather.available).toBe(true);
    expect(result.minAltitude).toBe(15);
  });
});
