/**
 * Where the selected sky target is going, not just where it is.
 *
 * A planetarium habit worth keeping: a dotted arc from the target's current
 * position shows whether it is climbing or about to set. The samples come from
 * the same position function that placed the marker (`getBodyPosition` or
 * `getDeepSkyPosition` through the route), so the arc cannot disagree with the
 * sky. Nothing here interpolates a horizon profile or invents motion; the
 * crossing times are a straight-line interpolation between two real samples
 * and are labelled approximate.
 */

import { getHorizonAltitude } from "@/lib/horizon";
import type { HorizonProfile, SkyPosition } from "@/types/astronomy";

export const SKY_TARGET_PATH_HOURS = 4;
export const SKY_TARGET_PATH_STEP_MINUTES = 15;

export interface SkyPathSample {
  /** Minutes after the reference time. */
  minutesFromNow: number;
  altitude: number;
  azimuth: number;
  /**
   * The measured obstruction at this sample's azimuth, in degrees. Zero means
   * no obstruction; it is the same profile value that decides `blocked`.
   */
  horizonAltitude: number;
  /** True when the measured horizon reaches this sample's altitude. */
  blocked: boolean;
}

export interface SkyTargetPath {
  samples: SkyPathSample[];
  /** Interpolated time the target reaches the mathematical horizon, if it does. */
  setsAt: Date | null;
  /** Interpolated time the measured horizon starts hiding it, if it does. */
  obscuredAt: Date | null;
  hours: number;
  stepMinutes: number;
}

export interface BuildSkyTargetPathOptions {
  /** Same positioning the marker used; usually the shared catalog dispatcher. */
  positionAt: (date: Date) => SkyPosition;
  /** The instant the sky views are showing, not wall-clock now. */
  date: Date;
  horizon: HorizonProfile;
  hours?: number;
  stepMinutes?: number;
}

function normalizeAzimuth(azimuth: number): number {
  return ((azimuth % 360) + 360) % 360;
}

/** First visible → hidden crossing, interpolated on the given margin. */
function firstCrossingMinutes(
  samples: readonly SkyPathSample[],
  marginAt: (sample: SkyPathSample) => number,
): number | null {
  for (let index = 1; index < samples.length; index++) {
    const previous = samples[index - 1];
    const current = samples[index];
    const previousMargin = marginAt(previous);
    const currentMargin = marginAt(current);

    if (previousMargin > 0 && currentMargin <= 0) {
      const span = previousMargin - currentMargin;
      const ratio = span === 0 ? 1 : previousMargin / span;
      const minutes =
        previous.minutesFromNow +
        ratio * (current.minutesFromNow - previous.minutesFromNow);

      return minutes;
    }
  }

  return null;
}

function toDate(date: Date, minutes: number | null): Date | null {
  return minutes === null
    ? null
    : new Date(date.getTime() + minutes * 60_000);
}

/**
 * Samples the target's altitude and azimuth forward from the reference time.
 * `positionAt` is evaluated once per step; a non-finite position stops the
 * path rather than plotting a hole.
 */
export function buildSkyTargetPath({
  positionAt,
  date,
  horizon,
  hours = SKY_TARGET_PATH_HOURS,
  stepMinutes = SKY_TARGET_PATH_STEP_MINUTES,
}: BuildSkyTargetPathOptions): SkyTargetPath {
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Path date must be valid.");
  }

  if (!Number.isFinite(hours) || hours <= 0) {
    throw new Error("Path length must be a positive number of hours.");
  }

  if (!Number.isFinite(stepMinutes) || stepMinutes <= 0) {
    throw new Error("Path step must be a positive number of minutes.");
  }

  const steps = Math.max(1, Math.round((hours * 60) / stepMinutes));
  const samples: SkyPathSample[] = [];

  for (let step = 0; step <= steps; step++) {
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

    const azimuth = normalizeAzimuth(position.azimuth);
    const horizonAltitude = getHorizonAltitude(azimuth, horizon);

    samples.push({
      minutesFromNow,
      altitude: position.altitude,
      azimuth,
      horizonAltitude,
      blocked: position.altitude <= horizonAltitude,
    });
  }

  const setsInMinutes = firstCrossingMinutes(
    samples,
    (sample) => sample.altitude,
  );

  /**
   * The obstruction edge is not a straight line in time, so this crossing is
   * an estimate between two samples; the copy calls it approximate. A clear or
   * flat profile has no obstruction to cross, so its crossing is the set time
   * below and is not reported twice.
   */
  const obscuredInMinutes = firstCrossingMinutes(
    samples,
    (sample) => sample.altitude - sample.horizonAltitude,
  );
  const obscuredInstant = toDate(date, obscuredInMinutes);
  const obstructionAtCrossing = obscuredInstant
    ? getHorizonAltitude(
        normalizeAzimuth(positionAt(obscuredInstant).azimuth),
        horizon,
      )
    : 0;
  const obscuredAt = obstructionAtCrossing > 0.5 ? obscuredInstant : null;

  return {
    samples,
    setsAt: toDate(date, setsInMinutes),
    obscuredAt,
    hours,
    stepMinutes,
  };
}

function formatDuration(minutes: number): string {
  const rounded = Math.max(1, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;

  if (hours === 0) return `${remainder} min`;
  if (remainder === 0) return `${hours} h`;

  return `${hours} h ${remainder} min`;
}

/**
 * Honest one-line horizon note for the details card. Returns null when the
 * target is already behind the measured horizon at the reference time, because
 * the card's status line already says so, and when nothing was sampled.
 */
export function describeSkyTargetPath(
  path: SkyTargetPath,
  referenceTime: Date,
): string | null {
  const first = path.samples[0];
  if (!first || first.blocked) return null;

  const formatTime = (value: Date) =>
    value.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });

  const minutesUntil = (value: Date) =>
    (value.getTime() - referenceTime.getTime()) / 60_000;

  if (path.obscuredAt) {
    return `Drops behind your measured horizon around ${formatTime(
      path.obscuredAt,
    )}, in about ${formatDuration(minutesUntil(path.obscuredAt))}.`;
  }

  if (path.setsAt) {
    return `Sets around ${formatTime(path.setsAt)}, in about ${formatDuration(
      minutesUntil(path.setsAt),
    )}.`;
  }

  return `Stays above the horizon for the next ${path.hours} h.`;
}
