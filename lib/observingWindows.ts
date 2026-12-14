import { getPositionedCatalogObject } from "@/lib/catalogPositions";
import { assessEquipment } from "@/lib/equipment";
import { assessLocalHorizon } from "@/lib/horizonVisibility";
import {
  assessWeather,
  getMoonConditions,
  getMoonInterference,
  getSunConditions,
  type WeatherInput,
} from "@/lib/observingConditions";
import { assessTarget } from "@/lib/recommendationModel";
import {
  getVisibilityProfile,
  type RecommendationOptions,
} from "@/lib/recommendations";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

/**
 * Planning sweep over the next few hours.
 *
 * This does not introduce a second scoring model: it calls the same
 * `assessTarget` used by the current-sky report at each sample time, with the
 * Sun and Moon recomputed at that time. Bortle class is held constant. Weather
 * comes from `weatherAt` when the caller supplies an hourly forecast, and
 * otherwise falls back to the current conditions, so a window is an
 * approximate planning window rather than a forecast of sky quality.
 */

export const OBSERVING_WINDOW_STEP_MINUTES = 10;
export const OBSERVING_WINDOW_HOURS = 6;

export interface ObservingWindow {
  /** First sampled time the target is usable. */
  start: Date;
  /** Last sampled time the target is usable, extended by one step. */
  end: Date;
  peakTime: Date;
  peakAltitude: number;
  peakAzimuth: number;
  peakScore: number;
  durationMinutes: number;
  /** Cloud cover at the peak sample, when weather data covers that time. */
  peakCloudCover: number | null;
  /** True when the target is already usable at the start of the sweep. */
  startsNow: boolean;
}

export interface ObservingWindowOptions extends RecommendationOptions {
  /** How far ahead to sweep, in hours. */
  hours?: number;
  /** Sampling interval in minutes. */
  stepMinutes?: number;
  /**
   * Weather for a given sample time, typically from an hourly forecast.
   * Returning `null` or `undefined` falls back to `options.weather`.
   */
  weatherAt?: (time: Date) => WeatherInput | null | undefined;
}

interface Sample {
  time: Date;
  usable: boolean;
  score: number;
  altitude: number;
  azimuth: number;
  cloudCover: number | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function findBestRun(
  samples: readonly Sample[],
  stepMinutes: number,
  rangeEnd: Date,
): ObservingWindow | null {
  let bestStart = -1;
  let bestEnd = -1;
  let bestPeak = -1;
  let bestPeakScore = -1;

  let index = 0;
  while (index < samples.length) {
    if (!samples[index].usable) {
      index += 1;
      continue;
    }

    const start = index;
    while (index + 1 < samples.length && samples[index + 1].usable) {
      index += 1;
    }
    const end = index;

    let peak = start;
    for (let cursor = start; cursor <= end; cursor += 1) {
      if (samples[cursor].score > samples[peak].score) peak = cursor;
    }

    const longer = bestStart === -1 || end - start > bestEnd - bestStart;
    if (samples[peak].score > bestPeakScore || (samples[peak].score === bestPeakScore && longer)) {
      bestStart = start;
      bestEnd = end;
      bestPeak = peak;
      bestPeakScore = samples[peak].score;
    }

    index += 1;
  }

  if (bestStart === -1) return null;

  const start = samples[bestStart].time;
  const end = new Date(
    Math.min(
      samples[bestEnd].time.getTime() + stepMinutes * 60_000,
      rangeEnd.getTime(),
    ),
  );
  const peakSample = samples[bestPeak];

  return {
    start,
    end,
    peakTime: peakSample.time,
    peakAltitude: peakSample.altitude,
    peakAzimuth: peakSample.azimuth,
    peakScore: peakSample.score,
    durationMinutes: Math.round((end.getTime() - start.getTime()) / 60_000),
    peakCloudCover: peakSample.cloudCover,
    startsNow: bestStart === 0,
  };
}

/**
 * Evaluate every object across the coming hours and return the best contiguous
 * window for each. Objects that are never usable in the range map to `null`.
 */
export function buildObservingWindows(
  objects: readonly AstronomicalObject[],
  location: ObserverLocation,
  horizon: HorizonProfile,
  from: Date = new Date(),
  bortleClass: number = 6,
  options: ObservingWindowOptions = {},
): Map<string, ObservingWindow | null> {
  const stepMinutes = clamp(
    Math.round(options.stepMinutes ?? OBSERVING_WINDOW_STEP_MINUTES),
    1,
    120,
  );
  const hours = clamp(options.hours ?? OBSERVING_WINDOW_HOURS, 0.25, 24);
  const totalMinutes = Math.max(stepMinutes, Math.round(hours * 60));
  const sampleCount = Math.floor(totalMinutes / stepMinutes) + 1;
  const rangeEnd = new Date(from.getTime() + totalMinutes * 60_000);
  const stepMs = stepMinutes * 60_000;

  const telescope = options.telescope ?? null;
  const eyepiece = options.eyepiece ?? null;
  const profiles = new Map(
    objects.map((object) => [object.id, getVisibilityProfile(object)]),
  );
  const equipment = new Map(
    objects.map((object) => [
      object.id,
      assessEquipment({ object, telescope, eyepiece, gear: options.gear ?? null }),
    ]),
  );
  const samplesById = new Map<string, Sample[]>(
    objects.map((object) => [object.id, []]),
  );

  for (let index = 0; index < sampleCount; index += 1) {
    const time = new Date(from.getTime() + index * stepMs);
    const sun = getSunConditions(location, time);
    const moon = getMoonConditions(location, time);
    const sampleWeather = options.weatherAt?.(time) ?? options.weather;
    const weather = assessWeather(sampleWeather);
    const cloudCover =
      sampleWeather && Number.isFinite(sampleWeather.cloudCover)
        ? sampleWeather.cloudCover
        : null;

    for (const object of objects) {
      const samples = samplesById.get(object.id);
      if (!samples) continue;

      const positioned = getPositionedCatalogObject(object, location, time);
      if (!positioned) {
        // Keep sample arrays aligned so a missing position never merges two
        // separate visibility runs.
        samples.push({
          time,
          usable: false,
          score: 0,
          altitude: -90,
          azimuth: 0,
          cloudCover,
        });
        continue;
      }

      const { altitude, azimuth } = positioned.position;
      const localHorizon = assessLocalHorizon(azimuth, altitude, horizon);
      const obstructionAltitude = localHorizon.obstructionAltitude;
      const moonInterference = getMoonInterference(
        moon,
        positioned.position,
        object.type,
      );
      const assessment = assessTarget({
        object,
        altitude,
        obstructionAltitude,
        localHorizon,
        profile: profiles.get(object.id) ?? getVisibilityProfile(object),
        bortleClass,
        sun,
        weather,
        moon: moonInterference,
        equipment:
          equipment.get(object.id) ??
          assessEquipment({ object, telescope, eyepiece, gear: options.gear ?? null }),
      });

      samples.push({
        time,
        usable: assessment.observable,
        score: assessment.score,
        altitude,
        azimuth,
        cloudCover,
      });
    }
  }

  return new Map(
    objects.map((object) => {
      const samples = samplesById.get(object.id) ?? [];

      return [
        object.id,
        findBestRun(samples, stepMinutes, rangeEnd),
      ];
    }),
  );
}
