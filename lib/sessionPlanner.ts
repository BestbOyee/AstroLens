import { getPositionedCatalogObject } from "@/lib/catalogPositions";
import { assessEquipment } from "@/lib/equipment";
import { assessLocalHorizon } from "@/lib/horizonVisibility";
import {
  assessWeather,
  getMoonConditions,
  getMoonInterference,
  getSunConditions,
  type SunConditions,
  type WeatherAssessment,
  type WeatherInput,
} from "@/lib/observingConditions";
import {
  assessTarget,
  type RecommendationRating,
} from "@/lib/recommendationModel";
import {
  getVisibilityProfile,
  type RecommendationOptions,
} from "@/lib/recommendations";
import type {
  AstronomicalObject,
  HorizonProfile,
  MoonConditions,
  ObserverLocation,
} from "@/types/astronomy";

/**
 * Observing session planner.
 *
 * This is a scheduling layer over the existing assessment model, not a second
 * scoring model: every sample calls `assessTarget`, and a target is only
 * scheduled when the same model says it is observable and it is above the
 * configured minimum altitude. Times come from the sampled sweep, so they are
 * accurate to the sampling step rather than to the second.
 */

export const SESSION_STEP_MINUTES = 10;
export const SESSION_BLOCK_MINUTES = 30;
export const SESSION_MIN_ALTITUDE = 15;
export const SESSION_MAX_ENTRIES = 8;

export interface SessionSample {
  time: Date;
  altitude: number;
  azimuth: number;
  obstructionAltitude: number;
  score: number;
  /** Observable under the full model and above the minimum altitude. */
  usable: boolean;
}

export interface SessionWindow {
  start: Date;
  end: Date;
  peakTime: Date;
  peakAltitude: number;
  peakScore: number;
  rating: RecommendationRating;
}

export interface SessionTarget {
  object: AstronomicalObject;
  samples: SessionSample[];
  /** Best contiguous usable run, or null when the target is never usable. */
  window: SessionWindow | null;
  /** First/last sampled time above the obstruction and the mathematical horizon. */
  firstAboveHorizon: Date | null;
  lastAboveHorizon: Date | null;
  /** First/last sampled time at or above the configured minimum altitude. */
  firstAboveMinimum: Date | null;
  lastAboveMinimum: Date | null;
  peakTime: Date | null;
  peakAltitude: number | null;
  peakScore: number;
}

export interface ScheduleEntry {
  object: AstronomicalObject;
  start: Date;
  end: Date;
  score: number;
  rating: RecommendationRating;
  /** Why this target was placed at this point in the sequence. */
  reason: string;
  window: SessionWindow;
}

export interface SessionPlan {
  start: Date;
  end: Date;
  minAltitude: number;
  blockMinutes: number;
  /** Sampling interval used for every target and the Sun. */
  stepMinutes: number;
  targets: SessionTarget[];
  entries: ScheduleEntry[];
  /** Sun altitude per sample, for twilight shading in the timeline. */
  sunSamples: { time: Date; altitude: number }[];
  conditions: {
    sun: SunConditions;
    moon: MoonConditions;
    weather: WeatherAssessment;
  };
}

export interface SessionPlanOptions extends RecommendationOptions {
  /** Sampling interval in minutes. */
  stepMinutes?: number;
  /** Preferred length of one scheduled block, in minutes. */
  blockMinutes?: number;
  /** Minimum altitude for a target to be scheduled. */
  minAltitude?: number;
  /** Weather for a given sample time, typically the hourly forecast. */
  weatherAt?: (time: Date) => WeatherInput | null | undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function isDeepSky(object: AstronomicalObject): boolean {
  return (
    object.type === "galaxy" ||
    object.type === "nebula" ||
    object.type === "cluster"
  );
}

function findBestWindow(
  samples: readonly SessionSample[],
  stepMinutes: number,
  rangeEnd: Date,
): SessionWindow | null {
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

    if (samples[peak].score > bestPeakScore) {
      bestStart = start;
      bestEnd = end;
      bestPeak = peak;
      bestPeakScore = samples[peak].score;
    }

    index += 1;
  }

  if (bestStart === -1) return null;

  const peakSample = samples[bestPeak];

  return {
    start: samples[bestStart].time,
    end: new Date(
      Math.min(
        samples[bestEnd].time.getTime() + stepMinutes * 60_000,
        rangeEnd.getTime(),
      ),
    ),
    peakTime: peakSample.time,
    peakAltitude: peakSample.altitude,
    peakScore: peakSample.score,
    rating: ratingForScore(peakSample.score),
  };
}

function ratingForScore(score: number): RecommendationRating {
  if (score <= 0) return "unobservable";
  if (score >= 75) return "excellent";
  if (score >= 55) return "good";
  if (score >= 35) return "fair";

  return "poor";
}

function describeEntry(
  target: SessionTarget,
  cursor: Date,
  blockEnd: Date,
  sunPhase: SunConditions["phase"],
): string {
  const window = target.window;
  if (!window) return "";

  const minutesLeft = (window.end.getTime() - cursor.getTime()) / 60_000;
  const peakInBlock =
    window.peakTime.getTime() >= cursor.getTime() &&
    window.peakTime.getTime() <= blockEnd.getTime();

  const reasons: string[] = [];

  if (minutesLeft <= 60) {
    reasons.push(
      `Its usable window closes at ${formatClock(window.end)}, so it goes early.`,
    );
  } else if (peakInBlock) {
    reasons.push(
      `It is near its highest point (${window.peakAltitude.toFixed(0)}°) around ${formatClock(window.peakTime)}.`,
    );
  } else {
    reasons.push(
      `Highest suitability among targets usable at ${formatClock(cursor)}.`,
    );
  }

  if (isDeepSky(target.object) && sunPhase === "night") {
    reasons.push("Scheduled during astronomical darkness.");
  }

  return reasons.join(" ");
}

function buildEntries(
  targets: readonly SessionTarget[],
  start: Date,
  end: Date,
  blockMinutes: number,
  sunPhase: SunConditions["phase"],
): ScheduleEntry[] {
  const remaining = targets.filter(
    (target): target is SessionTarget & { window: SessionWindow } =>
      target.window !== null,
  );
  const entries: ScheduleEntry[] = [];
  let cursor = start;

  while (entries.length < SESSION_MAX_ENTRIES && cursor < end) {
    const usableNow = remaining.filter(
      (target) =>
        target.window.start.getTime() <= cursor.getTime() &&
        target.window.end.getTime() > cursor.getTime(),
    );

    if (usableNow.length === 0) {
      const nextStart = remaining
        .map((target) => target.window.start)
        .filter((time) => time.getTime() > cursor.getTime())
        .sort((left, right) => left.getTime() - right.getTime())[0];

      if (!nextStart) break;

      cursor = nextStart;
      continue;
    }

    const chosen = usableNow
      .map((target) => {
        const minutesLeft =
          (target.window.end.getTime() - cursor.getTime()) / 60_000;
        // Targets that are about to be lost outrank slightly better ones that
        // stay up all night.
        const urgency = clamp(1 - minutesLeft / 180, 0, 1);

        return {
          target,
          priority: (target.window.peakScore / 100) * 0.65 + urgency * 0.35,
        };
      })
      .sort((left, right) => right.priority - left.priority)[0].target;

    const blockEnd = new Date(
      Math.min(
        cursor.getTime() + blockMinutes * 60_000,
        chosen.window.end.getTime(),
        end.getTime(),
      ),
    );

    entries.push({
      object: chosen.object,
      start: cursor,
      end: blockEnd,
      score: chosen.window.peakScore,
      rating: chosen.window.rating,
      reason: describeEntry(chosen, cursor, blockEnd, sunPhase),
      window: chosen.window,
    });

    remaining.splice(remaining.indexOf(chosen), 1);
    cursor = blockEnd;
  }

  return entries;
}

/**
 * Build a chronological plan for one session.
 *
 * Every object is sampled across the session with the same assessment model
 * used by `/sky`. The scheduler then walks forward in time, preferring targets
 * whose usable window is about to close, and assigns each a block of at most
 * `blockMinutes`.
 */
export function buildSessionPlan(
  objects: readonly AstronomicalObject[],
  location: ObserverLocation,
  horizon: HorizonProfile,
  start: Date,
  end: Date,
  bortleClass: number = 6,
  options: SessionPlanOptions = {},
): SessionPlan {
  const stepMinutes = clamp(
    Math.round(options.stepMinutes ?? SESSION_STEP_MINUTES),
    1,
    60,
  );
  const blockMinutes = clamp(
    Math.round(options.blockMinutes ?? SESSION_BLOCK_MINUTES),
    5,
    180,
  );
  const minAltitude = clamp(
    options.minAltitude ?? SESSION_MIN_ALTITUDE,
    0,
    90,
  );
  const stepMs = stepMinutes * 60_000;
  const totalMs = Math.max(stepMs, end.getTime() - start.getTime());
  const sampleCount = Math.floor(totalMs / stepMs) + 1;
  const rangeEnd = new Date(start.getTime() + totalMs);

  const telescope = options.telescope ?? null;
  const eyepiece = options.eyepiece ?? null;

  const times: Date[] = [];
  const sunByIndex: SunConditions[] = [];
  const moonByIndex: MoonConditions[] = [];
  const weatherByIndex: WeatherAssessment[] = [];

  for (let index = 0; index < sampleCount; index += 1) {
    const time = new Date(start.getTime() + index * stepMs);
    times.push(time);
    sunByIndex.push(getSunConditions(location, time));
    moonByIndex.push(getMoonConditions(location, time));
    weatherByIndex.push(
      assessWeather(options.weatherAt?.(time) ?? options.weather),
    );
  }

  const targets: SessionTarget[] = objects.map((object) => {
    const profile = getVisibilityProfile(object);
    const equipment = assessEquipment({ object, telescope, eyepiece, gear: options.gear ?? null });
    const samples: SessionSample[] = [];

    for (let index = 0; index < times.length; index += 1) {
      const time = times[index];
      const positioned = getPositionedCatalogObject(object, location, time);

      if (!positioned) {
        samples.push({
          time,
          altitude: -90,
          azimuth: 0,
          obstructionAltitude: 0,
          score: 0,
          usable: false,
        });
        continue;
      }

      const { altitude, azimuth } = positioned.position;
      const localHorizon = assessLocalHorizon(azimuth, altitude, horizon);
      const obstructionAltitude = localHorizon.obstructionAltitude;
      const sun = sunByIndex[index];
      const assessment = assessTarget({
        object,
        altitude,
        obstructionAltitude,
        localHorizon,
        profile,
        bortleClass,
        sun,
        weather: weatherByIndex[index],
        moon: getMoonInterference(moonByIndex[index], positioned.position, object.type),
        equipment,
      });

      samples.push({
        time,
        altitude,
        azimuth,
        obstructionAltitude,
        score: assessment.score,
        // A session does not start before civil twilight ends, even for bright
        // targets; the score still reflects how dark the sky actually is.
        usable:
          assessment.observable &&
          altitude >= minAltitude &&
          sun.altitude <= -6,
      });
    }

    let firstAboveHorizon: Date | null = null;
    let lastAboveHorizon: Date | null = null;
    let firstAboveMinimum: Date | null = null;
    let lastAboveMinimum: Date | null = null;
    let peakTime: Date | null = null;
    let peakAltitude: number | null = null;
    let peakScore = 0;

    for (const sample of samples) {
      if (sample.altitude > 0 && sample.altitude > sample.obstructionAltitude) {
        firstAboveHorizon ??= sample.time;
        lastAboveHorizon = sample.time;
      }

      if (sample.altitude >= minAltitude) {
        firstAboveMinimum ??= sample.time;
        lastAboveMinimum = sample.time;
      }

      if (peakAltitude === null || sample.altitude > peakAltitude) {
        peakAltitude = sample.altitude;
        peakTime = sample.time;
      }

      peakScore = Math.max(peakScore, sample.score);
    }

    return {
      object,
      samples,
      window: findBestWindow(samples, stepMinutes, rangeEnd),
      firstAboveHorizon,
      lastAboveHorizon,
      firstAboveMinimum,
      lastAboveMinimum,
      peakTime,
      peakAltitude,
      peakScore,
    };
  });

  const entries = buildEntries(
    targets,
    start,
    rangeEnd,
    blockMinutes,
    sunByIndex[0].phase,
  );

  return {
    start,
    end: rangeEnd,
    minAltitude,
    blockMinutes,
    stepMinutes,
    targets,
    entries,
    sunSamples: times.map((time, index) => ({
      time,
      altitude: sunByIndex[index].altitude,
    })),
    conditions: {
      sun: sunByIndex[0],
      moon: moonByIndex[0],
      weather: weatherByIndex[0],
    },
  };
}
