/**
 * Local horizon visibility: one shared layer for the recommendation engine
 * and the 3D planetarium.
 *
 * Every obstruction value comes from `estimateHorizonAltitude` in
 * `lib/horizon.ts`, so the hard gate, the explanations, the 3D silhouette,
 * and the crossing times cannot disagree. This module adds:
 *
 * - measurement coverage (`summarizeHorizonCoverage`), so incomplete scans
 *   are communicated instead of treated as confirmed open sky;
 * - a local state (`below-mathematical-horizon`, `blocked`, `marginal`,
 *   `clear`) with a safety margin near the obstruction edge;
 * - a heuristic confidence label based on coverage and interpolation — never
 *   a validated probability;
 * - sampled times when a target clears the local obstruction, when the
 *   obstruction reaches it again, and when it drops below the horizon.
 *
 * Only stored horizon points (accepted manual or reviewed scan values) are
 * used. Interpolation and wide-gap bounds are labelled as such and never
 * promoted to measurements.
 */

import { getPositionedCatalogObject } from "@/lib/catalogPositions";
import {
  estimateHorizonAltitude,
  type HorizonAltitudeSource,
} from "@/lib/horizon";
import {
  measurementUncertaintyDegrees,
  normalizeHorizonAzimuth,
} from "@/lib/horizonMeasurements";
import { compassLabel } from "@/lib/skyCoordinates";
import type {
  AstronomicalObject,
  HorizonPoint,
  HorizonProfile,
  ObserverLocation,
  SkyPosition,
} from "@/types/astronomy";

/** Clearance under this is "too close to the local obstruction boundary". */
export const MARGINAL_CLEARANCE_DEGREES = 5;

/**
 * A direction inferred across a gap wider than 45° gets twice the margin,
 * because the profile there is a conservative bound, not a measurement.
 */
export const BOUNDED_MARGIN_MULTIPLIER = 2;

/** Azimuth step for the coverage grid, degrees. */
export const HORIZON_COVERAGE_STEP_DEGREES = 2;

/** A profile with fewer directions than this is not a full survey. */
export const MIN_SURVEYED_DIRECTIONS = 8;

/** Default forward sweep for local-obstruction crossing times. */
export const OBSTRUCTION_CROSSING_HOURS = 6;
export const OBSTRUCTION_CROSSING_STEP_MINUTES = 10;

export type HorizonCoverageLevel = "none" | "partial" | "surveyed";

export interface HorizonCoverage {
  level: HorizonCoverageLevel;
  /** Stored points in the profile (reviewed scans and manual entries). */
  measuredDirections: number;
  /** Uniform-azimuth samples whose gap is at most 45° (interpolated). */
  interpolatedPercent: number;
  /** Uniform-azimuth samples across a gap wider than 45° (bounded). */
  boundedPercent: number;
  /** Uniform-azimuth samples with no horizon information. */
  unknownPercent: number;
  /** Widest angular gap between consecutive stored points, degrees. */
  largestGapDegrees: number;
  hasMeasurements: boolean;
  /** One factual line for the UI. Never claims more than the data shows. */
  summary: string;
}

function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function largestGapBetweenPoints(points: readonly HorizonPoint[]): number {
  if (points.length === 0) return 360;
  if (points.length === 1) return 360;

  const azimuths = points
    .map((point) => normalizeHorizonAzimuth(point.azimuth))
    .sort((a, b) => a - b);
  let largest = 0;

  for (let index = 0; index < azimuths.length; index += 1) {
    const current = azimuths[index];
    const next =
      index + 1 < azimuths.length ? azimuths[index + 1] : azimuths[0] + 360;
    // The first point can sit above the second one (350° → 10°), so the gap
    // must wrap rather than go negative.
    const gap = next > current ? next - current : next + 360 - current;
    largest = Math.max(largest, gap);
  }

  return largest;
}

/**
 * Shares of the compass where the profile is interpolated, inferred across a
 * wide gap, or absent. Uses the same sampler as scoring and the silhouette.
 */
export function summarizeHorizonCoverage(
  profile: HorizonProfile,
): HorizonCoverage {
  const measuredDirections = profile.points.length;
  const hasMeasurements = measuredDirections > 0;
  const largestGapDegrees = largestGapBetweenPoints(profile.points);

  if (!hasMeasurements) {
    return {
      level: "none",
      measuredDirections: 0,
      interpolatedPercent: 0,
      boundedPercent: 0,
      unknownPercent: 100,
      largestGapDegrees: 360,
      hasMeasurements: false,
      summary:
        "No horizon measurements are saved. Visibility assumes a clear horizon in every direction.",
    };
  }

  let interpolated = 0;
  let bounded = 0;
  let unknown = 0;
  let samples = 0;

  for (
    let azimuth = 0;
    azimuth < 360;
    azimuth += HORIZON_COVERAGE_STEP_DEGREES
  ) {
    const estimate = estimateHorizonAltitude(azimuth, profile);
    samples += 1;

    if (estimate.source === "bounded") {
      bounded += 1;
    } else if (estimate.source === "none") {
      unknown += 1;
    } else {
      // "measured" only occurs exactly at stored directions; the share of
      // exact matches is negligible on a uniform grid, so a direction backed
      // by nearby measurements (interpolated or constant) counts as covered
      // by measurement data here. The per-direction source still carries the
      // exact provenance.
      interpolated += 1;
    }
  }

  const percent = (count: number) => round((count / samples) * 100);
  const interpolatedPercent = percent(interpolated);
  const boundedPercent = percent(bounded);
  const unknownPercent = percent(unknown);

  const surveyed =
    measuredDirections >= MIN_SURVEYED_DIRECTIONS && boundedPercent === 0;
  const level: HorizonCoverageLevel = surveyed ? "surveyed" : "partial";

  let summary: string;
  if (measuredDirections === 1) {
    summary =
      "One horizon measurement is applied in every direction. This is not a full survey.";
  } else if (surveyed) {
    summary = `${measuredDirections} measured directions; directions between them are interpolated, with a largest gap of ${largestGapDegrees.toFixed(0)}°.`;
  } else if (boundedPercent > 0) {
    summary = `${measuredDirections} measured directions; ${boundedPercent.toFixed(0)}% of directions span gaps wider than 45° and use the higher neighbouring obstruction.`;
  } else {
    summary = `${measuredDirections} measured directions; only ${Math.min(measuredDirections, MIN_SURVEYED_DIRECTIONS - 1)} of the 24 scan directions are covered, so most directions are interpolated.`;
  }

  return {
    level,
    measuredDirections,
    interpolatedPercent,
    boundedPercent,
    unknownPercent,
    largestGapDegrees: round(largestGapDegrees),
    hasMeasurements: true,
    summary,
  };
}

export type LocalVisibilityState =
  | "below-mathematical-horizon"
  | "blocked"
  | "marginal"
  | "clear";

/** Heuristic data-quality label; not a probability of seeing the object. */
export type HorizonVisibilityConfidence =
  | "high"
  | "medium"
  | "low"
  | "unknown";

export interface LocalHorizonAssessment {
  azimuth: number;
  /** 16-point compass direction of the target, e.g. "ENE". */
  direction: string;
  altitude: number;
  obstructionAltitude: number;
  clearanceDegrees: number;
  source: HorizonAltitudeSource;
  gapDegrees: number | null;
  conservative: boolean;
  hasHorizonData: boolean;
  state: LocalVisibilityState;
  confidence: HorizonVisibilityConfidence;
  /** One factual line with the actual calculated values. */
  summary: string;
}

/**
 * Classifies geometric visibility against the local obstruction.
 *
 * `marginal` is a clearance margin, not a second hard gate: the object is
 * above the obstruction but too close to treat as clearly visible.
 */
export function classifyLocalVisibility(
  altitude: number,
  obstructionAltitude: number,
  source: HorizonAltitudeSource = "none",
): LocalVisibilityState {
  if (!Number.isFinite(altitude) || altitude <= 0) {
    return "below-mathematical-horizon";
  }

  if (!Number.isFinite(obstructionAltitude) || altitude <= obstructionAltitude) {
    return "blocked";
  }

  const margin =
    source === "bounded"
      ? MARGINAL_CLEARANCE_DEGREES * BOUNDED_MARGIN_MULTIPLIER
      : MARGINAL_CLEARANCE_DEGREES;

  return altitude - obstructionAltitude < margin ? "marginal" : "clear";
}

function confidenceFor(
  source: HorizonAltitudeSource,
  lower: HorizonPoint | null,
): HorizonVisibilityConfidence {
  if (source === "none") return "unknown";
  if (source === "bounded") return "low";
  if (source === "measured") {
    const uncertainty = lower ? measurementUncertaintyDegrees(lower) : null;
    return uncertainty !== null && uncertainty > 5 ? "medium" : "high";
  }

  // Interpolated or a single constant measurement.
  return "medium";
}

interface LocalAssessmentInput {
  azimuth: number;
  altitude: number;
  obstructionAltitude: number;
  source: HorizonAltitudeSource;
  gapDegrees: number | null;
  conservative: boolean;
  lower: HorizonPoint | null;
}

function buildLocalAssessment({
  azimuth,
  altitude,
  obstructionAltitude,
  source,
  gapDegrees,
  conservative,
  lower,
}: LocalAssessmentInput): LocalHorizonAssessment {
  const normalizedAzimuth = normalizeHorizonAzimuth(azimuth);
  const direction = compassLabel(normalizedAzimuth);
  const hasHorizonData = source !== "none";
  const clearanceDegrees = altitude - obstructionAltitude;
  const state = classifyLocalVisibility(altitude, obstructionAltitude, source);
  const confidence = confidenceFor(source, lower);
  const values = `object ${altitude.toFixed(1)}°, horizon ${obstructionAltitude.toFixed(1)}° in the ${direction}`;

  let summary: string;

  if (state === "below-mathematical-horizon") {
    summary = `Below the mathematical horizon (${altitude.toFixed(1)}° in the ${direction}).`;
  } else if (state === "blocked") {
    if (source === "bounded") {
      summary = `Blocked: the ${direction} direction spans a gap wider than 45° and is bounded at ${obstructionAltitude.toFixed(1)}°, above the object (${altitude.toFixed(1)}°).`;
    } else if (source === "interpolated") {
      summary = `Blocked: the horizon is interpolated between measured directions here and reaches ${obstructionAltitude.toFixed(1)}° in the ${direction}, above the object (${altitude.toFixed(1)}°).`;
    } else if (source === "constant") {
      summary = `Blocked: one horizon measurement (${obstructionAltitude.toFixed(1)}°) is applied in every direction, above the object (${altitude.toFixed(1)}°).`;
    } else {
      summary = `Blocked by your local horizon in the ${direction} (${obstructionAltitude.toFixed(1)}°), above the object (${altitude.toFixed(1)}°).`;
    }
  } else if (state === "marginal") {
    summary = `Too close to the local obstruction boundary: only ${clearanceDegrees.toFixed(1)}° clear (${values}).${
      !hasHorizonData ? " No horizon scan is saved, so a clear horizon is assumed." : ""
    }${source === "bounded" ? " This direction is inferred across a wide gap." : ""}`;
  } else if (!hasHorizonData) {
    summary = `Visible: ${altitude.toFixed(1)}° above the mathematical horizon in the ${direction}. No horizon scan is saved, so a clear horizon is assumed.`;
  } else if (obstructionAltitude <= 0) {
    summary = `Visible: ${altitude.toFixed(1)}° up in the ${direction}, with no recorded obstruction there.`;
  } else {
    summary = `Visible: ${clearanceDegrees.toFixed(1)}° above your local horizon (${values}).${
      source === "interpolated" || source === "constant"
        ? " The obstruction value is interpolated between measurements here."
        : source === "bounded"
          ? " This direction is inferred across a wide gap."
          : ""
    }`;
  }

  return {
    azimuth: normalizedAzimuth,
    direction,
    altitude,
    obstructionAltitude,
    clearanceDegrees,
    source,
    gapDegrees,
    conservative,
    hasHorizonData,
    state,
    confidence,
    summary,
  };
}

/**
 * Assesses one target against the stored horizon profile. This is the single
 * helper used by the report, the recommendation model, and the planetarium.
 */
export function assessLocalHorizon(
  azimuth: number,
  altitude: number,
  profile: HorizonProfile,
): LocalHorizonAssessment {
  if (!Number.isFinite(azimuth) || !Number.isFinite(altitude)) {
    throw new Error("Azimuth and altitude must be finite numbers.");
  }

  const estimate = estimateHorizonAltitude(azimuth, profile);

  return buildLocalAssessment({
    azimuth,
    altitude,
    obstructionAltitude: estimate.altitude,
    source: estimate.source,
    gapDegrees: estimate.gapDegrees,
    conservative: estimate.conservative,
    lower: estimate.lower,
  });
}

/**
 * Fallback for callers that only have a precomputed obstruction altitude
 * (the legacy single-body diagnostic and direct model tests). A positive
 * obstruction is treated as a constant profile; zero is treated as no
 * horizon data.
 */
export function assessLocalHorizonFromValues(
  altitude: number,
  obstructionAltitude: number,
  azimuth: number = 0,
): LocalHorizonAssessment {
  return buildLocalAssessment({
    azimuth,
    altitude,
    obstructionAltitude,
    source: obstructionAltitude > 0 ? "constant" : "none",
    gapDegrees: null,
    conservative: false,
    lower: null,
  });
}

export function getLocalVisibilityLabel(state: LocalVisibilityState): string {
  switch (state) {
    case "below-mathematical-horizon":
      return "Below horizon";
    case "blocked":
      return "Blocked by horizon";
    case "marginal":
      return "Near horizon edge";
    default:
      return "Clear of horizon";
  }
}

// ---------------------------------------------------------------------------
// Time-aware local obstruction crossings
// ---------------------------------------------------------------------------

export interface ObstructionCrossingSample {
  minutesFromNow: number;
  altitude: number;
  azimuth: number;
  obstructionAltitude: number;
  clear: boolean;
  blocked: boolean;
}

export interface ObstructionCrossings {
  hours: number;
  stepMinutes: number;
  /** True when the target clears the horizon and obstruction at the start. */
  clearNow: boolean;
  /** First sampled time it clears the local obstruction when not clear now. */
  clearsAt: Date | null;
  clearsDirection: string | null;
  /** First sampled time after clearing that the obstruction reaches it again. */
  blockedAgainAt: Date | null;
  /** First sampled time after clearing that it drops below the horizon. */
  setsAt: Date | null;
  /** Sampled time of highest altitude in the window. */
  peakTime: Date | null;
  peakAltitude: number | null;
}

export interface ObstructionCrossingOptions {
  /** Same positioning that placed the object; usually the catalog engine. */
  positionAt: (date: Date) => SkyPosition;
  date: Date;
  horizon: HorizonProfile;
  hours?: number;
  stepMinutes?: number;
}

/**
 * Sweeps forward with the same obstruction lookup as the report. This is a
 * geometric sampling for planning, not a second score: it ignores weather,
 * twilight, and equipment, and the times are sample-accurate ("around"), not
 * an ephemeris.
 */
export function buildObstructionCrossings({
  positionAt,
  date,
  horizon,
  hours = OBSTRUCTION_CROSSING_HOURS,
  stepMinutes = OBSTRUCTION_CROSSING_STEP_MINUTES,
}: ObstructionCrossingOptions): ObstructionCrossings {
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Crossing date must be valid.");
  }
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new Error("Crossing window must be a positive number of hours.");
  }
  if (!Number.isFinite(stepMinutes) || stepMinutes <= 0) {
    throw new Error("Crossing step must be a positive number of minutes.");
  }

  const steps = Math.max(1, Math.round((hours * 60) / stepMinutes));
  const samples: ObstructionCrossingSample[] = [];

  for (let step = 0; step <= steps; step += 1) {
    const minutesFromNow = step * stepMinutes;
    const position = positionAt(
      new Date(date.getTime() + minutesFromNow * 60_000),
    );

    if (
      !Number.isFinite(position.altitude) ||
      !Number.isFinite(position.azimuth)
    ) {
      break;
    }

    const azimuth = normalizeHorizonAzimuth(position.azimuth);
    const obstructionAltitude = estimateHorizonAltitude(
      azimuth,
      horizon,
    ).altitude;
    const below = position.altitude <= 0;
    const clear = !below && position.altitude > obstructionAltitude;

    samples.push({
      minutesFromNow,
      altitude: position.altitude,
      azimuth,
      obstructionAltitude,
      clear,
      blocked: !below && !clear,
    });
  }

  if (samples.length === 0) {
    return {
      hours,
      stepMinutes,
      clearNow: false,
      clearsAt: null,
      clearsDirection: null,
      blockedAgainAt: null,
      setsAt: null,
      peakTime: null,
      peakAltitude: null,
    };
  }

  const timeOf = (minutes: number) =>
    new Date(date.getTime() + minutes * 60_000);

  const clearNow = samples[0].clear;
  const firstClearIndex = clearNow
    ? 0
    : samples.findIndex((sample) => sample.clear);

  const clearsAt =
    !clearNow && firstClearIndex >= 0
      ? timeOf(samples[firstClearIndex].minutesFromNow)
      : null;
  const clearsDirection =
    firstClearIndex >= 0 ? compassLabel(samples[firstClearIndex].azimuth) : null;

  let blockedAgainAt: Date | null = null;
  let setsAt: Date | null = null;

  if (firstClearIndex >= 0) {
    const searchFrom = clearNow ? 1 : firstClearIndex + 1;

    for (let index = searchFrom; index < samples.length; index += 1) {
      const sample = samples[index];
      if (sample.clear) continue;

      if (sample.blocked) {
        blockedAgainAt = timeOf(sample.minutesFromNow);
      } else {
        setsAt = timeOf(sample.minutesFromNow);
      }
      break;
    }
  }

  let peak = samples[0];
  for (const sample of samples) {
    if (sample.altitude > peak.altitude) peak = sample;
  }

  return {
    hours,
    stepMinutes,
    clearNow,
    clearsAt,
    clearsDirection,
    blockedAgainAt,
    setsAt,
    peakTime: timeOf(peak.minutesFromNow),
    peakAltitude: peak.altitude,
  };
}

/** Sweeps one catalog object against the profile from the given time. */
export function findObjectObstructionCrossings(
  object: AstronomicalObject,
  location: ObserverLocation,
  horizon: HorizonProfile,
  date: Date,
  options: { hours?: number; stepMinutes?: number } = {},
): ObstructionCrossings {
  return buildObstructionCrossings({
    positionAt: (time) =>
      getPositionedCatalogObject(object, location, time)?.position ?? {
        altitude: Number.NaN,
        azimuth: Number.NaN,
      },
    date,
    horizon,
    hours: options.hours,
    stepMinutes: options.stepMinutes,
  });
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * One factual line for a card or dome sheet. The times are sampled, so the
 * copy says "around". Returns null when there is nothing useful to say.
 */
export function describeObstructionCrossings(
  crossings: ObstructionCrossings,
  referenceTime: Date,
): string | null {
  if (!crossings.clearNow) {
    if (crossings.clearsAt) {
      return `Clears your local horizon${
        crossings.clearsDirection ? ` (${crossings.clearsDirection})` : ""
      } around ${formatClock(crossings.clearsAt)}.`;
    }
    return `Stays behind your local horizon for the next ${crossings.hours} h.`;
  }

  if (crossings.blockedAgainAt) {
    return `Drops behind your local horizon around ${formatClock(
      crossings.blockedAgainAt,
    )}.`;
  }

  if (crossings.setsAt && crossings.setsAt.getTime() > referenceTime.getTime()) {
    return `Sets around ${formatClock(crossings.setsAt)}.`;
  }

  return `Stays clear of your local horizon for the next ${crossings.hours} h.`;
}
