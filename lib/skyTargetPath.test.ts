import { describe, expect, it } from "vitest";

import { getDeepSkyPosition } from "@/lib/astronomy";
import { getHorizonAltitude } from "@/lib/horizon";
import {
  buildSkyTargetPath,
  describeSkyTargetPath,
  SKY_TARGET_PATH_HOURS,
  SKY_TARGET_PATH_STEP_MINUTES,
} from "@/lib/skyTargetPath";
import type { HorizonProfile, ObserverLocation } from "@/types/astronomy";

const NYC: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const VEGA = { rightAscension: 18.6156, declination: 38.7837 };
const POLARIS = { rightAscension: 2.5303, declination: 89.2641 };

/** The real position engine, so the test exercises what the route uses. */
function starPosition(star: { rightAscension: number; declination: number }) {
  return (date: Date) =>
    getDeepSkyPosition(star.rightAscension, star.declination, NYC, date);
}

const CLEAR_HORIZON: HorizonProfile = { points: [] };

/** A uniform 15° obstruction, so a descending target crosses it. */
const WALL_HORIZON: HorizonProfile = {
  points: [0, 90, 180, 270].map((azimuth) => ({ azimuth, altitude: 15 })),
};

const MORNING = new Date("2026-12-12T01:00:00Z");

describe("buildSkyTargetPath", () => {
  it("samples the shared position engine at the configured step", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: CLEAR_HORIZON,
    });

    const expectedSteps =
      (SKY_TARGET_PATH_HOURS * 60) / SKY_TARGET_PATH_STEP_MINUTES;
    const first = path.samples[0];
    const position = getDeepSkyPosition(
      VEGA.rightAscension,
      VEGA.declination,
      NYC,
      MORNING,
    );

    expect(path.samples).toHaveLength(expectedSteps + 1);
    expect(path.hours).toBe(SKY_TARGET_PATH_HOURS);
    expect(path.stepMinutes).toBe(SKY_TARGET_PATH_STEP_MINUTES);
    expect(first.minutesFromNow).toBe(0);
    expect(first.altitude).toBeCloseTo(position.altitude, 6);
    expect(first.azimuth).toBeCloseTo(position.azimuth, 6);
    expect(path.samples.at(-1)?.minutesFromNow).toBe(
      SKY_TARGET_PATH_HOURS * 60,
    );
  });

  it("spaces samples evenly and marks obstruction from the profile", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: WALL_HORIZON,
    });

    path.samples.forEach((sample, index) => {
      expect(sample.minutesFromNow).toBe(
        index * SKY_TARGET_PATH_STEP_MINUTES,
      );
      expect(sample.azimuth).toBeGreaterThanOrEqual(0);
      expect(sample.azimuth).toBeLessThan(360);
      expect(sample.horizonAltitude).toBeCloseTo(
        getHorizonAltitude(sample.azimuth, WALL_HORIZON),
        10,
      );
      expect(sample.blocked).toBe(
        sample.altitude <= getHorizonAltitude(sample.azimuth, WALL_HORIZON),
      );
    });
  });

  it("carries the measured obstruction altitude along the path", () => {
    // Readings every 15°, because wider gaps are bounded by the higher
    // neighbour instead of interpolated and would look constant.
    const uneven: HorizonProfile = {
      points: Array.from({ length: 24 }, (_, index) => ({
        azimuth: index * 15,
        altitude: 5 + ((index * 7) % 30),
      })),
    };
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: uneven,
    });

    for (const sample of path.samples) {
      expect(sample.horizonAltitude).toBeCloseTo(
        getHorizonAltitude(sample.azimuth, uneven),
        10,
      );
    }

    // The star moves through azimuth, so the obstruction must vary too.
    expect(new Set(path.samples.map((sample) => sample.horizonAltitude)).size)
      .toBeGreaterThan(1);
    expect(path.samples.some((sample) => sample.horizonAltitude > 0)).toBe(
      true,
    );
  });

  it("places the set time between the two samples that straddle the horizon", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: CLEAR_HORIZON,
    });

    expect(path.setsAt).not.toBeNull();
    expect(path.obscuredAt).toBeNull();

    const setAltitude = getDeepSkyPosition(
      VEGA.rightAscension,
      VEGA.declination,
      NYC,
      path.setsAt!,
    ).altitude;
    const setMinutes = (path.setsAt!.getTime() - MORNING.getTime()) / 60_000;
    const before = path.samples.filter(
      (sample) => sample.minutesFromNow < setMinutes,
    );
    const after = path.samples.filter(
      (sample) => sample.minutesFromNow > setMinutes,
    );

    expect(Math.abs(setAltitude)).toBeLessThan(0.5);
    expect(before.every((sample) => sample.altitude > 0)).toBe(true);
    expect(after.every((sample) => sample.altitude <= 0)).toBe(true);
  });

  it("reports no set time for a star that stays up", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(POLARIS),
      date: MORNING,
      horizon: CLEAR_HORIZON,
    });

    expect(path.setsAt).toBeNull();
    expect(path.obscuredAt).toBeNull();
    expect(path.samples.every((sample) => sample.altitude > 0)).toBe(true);
    // An empty or flat profile is a clear horizon, not missing data.
    expect(path.samples.every((sample) => sample.horizonAltitude === 0)).toBe(
      true,
    );
  });

  it("finds when the measured horizon will hide the target", () => {
    const clear = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: CLEAR_HORIZON,
    });
    const walled = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: WALL_HORIZON,
    });

    expect(walled.samples[0].blocked).toBe(false);
    expect(walled.samples.some((sample) => sample.blocked)).toBe(true);
    expect(walled.obscuredAt).not.toBeNull();

    // The obstruction hides it at or before the mathematical horizon does.
    if (clear.setsAt) {
      expect(walled.obscuredAt!.getTime()).toBeLessThanOrEqual(
        clear.setsAt.getTime(),
      );
    }

    // The interpolated instant really is at the obstruction's edge.
    const position = getDeepSkyPosition(
      VEGA.rightAscension,
      VEGA.declination,
      NYC,
      walled.obscuredAt!,
    );
    const clearance =
      position.altitude - getHorizonAltitude(position.azimuth, WALL_HORIZON);

    expect(Math.abs(clearance)).toBeLessThan(2);
  });

  it("never reports a crossing for a target already below the horizon", () => {
    const below = new Date("2026-12-12T05:00:00Z");
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: below,
      horizon: CLEAR_HORIZON,
    });

    expect(path.samples[0].altitude).toBeLessThan(0);
    expect(path.setsAt).toBeNull();
    expect(path.obscuredAt).toBeNull();
  });

  it("rejects an invalid date or window", () => {
    expect(() =>
      buildSkyTargetPath({
        positionAt: starPosition(VEGA),
        date: new Date("nope"),
        horizon: CLEAR_HORIZON,
      }),
    ).toThrow(/valid/);

    expect(() =>
      buildSkyTargetPath({
        positionAt: starPosition(VEGA),
        date: MORNING,
        horizon: CLEAR_HORIZON,
        hours: 0,
      }),
    ).toThrow(/hours/);

    expect(() =>
      buildSkyTargetPath({
        positionAt: starPosition(VEGA),
        date: MORNING,
        horizon: CLEAR_HORIZON,
        stepMinutes: -5,
      }),
    ).toThrow(/minutes/);
  });
});

describe("describeSkyTargetPath", () => {
  it("names the measured-horizon crossing when there is one", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: WALL_HORIZON,
    });
    const copy = describeSkyTargetPath(path, MORNING);

    expect(copy).toContain("measured horizon");
    expect(copy).toContain("in about");
  });

  it("falls back to the mathematical horizon", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: MORNING,
      horizon: CLEAR_HORIZON,
    });

    expect(describeSkyTargetPath(path, MORNING)).toContain("Sets around");
  });

  it("says the target stays up when nothing crosses", () => {
    const path = buildSkyTargetPath({
      positionAt: starPosition(POLARIS),
      date: MORNING,
      horizon: CLEAR_HORIZON,
    });

    expect(describeSkyTargetPath(path, MORNING)).toBe(
      "Stays above the horizon for the next 4 h.",
    );
  });

  it("stays quiet when the target is already behind the horizon", () => {
    const below = new Date("2026-12-12T05:00:00Z");
    const path = buildSkyTargetPath({
      positionAt: starPosition(VEGA),
      date: below,
      horizon: CLEAR_HORIZON,
    });

    expect(describeSkyTargetPath(path, below)).toBeNull();
  });
});
