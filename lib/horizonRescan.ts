/**
 * Incremental rescanning of a stored horizon profile.
 *
 * A full sweep replaces everything the observer captured; a rescan should
 * touch only the directions that changed. This module groups stored
 * measurements into scan sectors, finds the previous measurement for a new
 * capture, and decides whether the difference is larger than the combined
 * uncertainty. A flagged change is shown for review; nothing is applied
 * automatically.
 */

import type { HorizonPoint, HorizonProfile } from "@/types/astronomy";

import {
  HORIZON_MEASUREMENT_REPLACE_RADIUS_DEGREES,
} from "@/lib/horizonScanIntegration";
import {
  angularDifferenceDegrees,
  normalizeHorizonAzimuth,
} from "@/lib/horizonMeasurements";

export const DEFAULT_RESCAN_SECTOR_COUNT = 24;
export const DEFAULT_RESCAN_SECTOR_SIZE_DEGREES =
  360 / DEFAULT_RESCAN_SECTOR_COUNT;

/**
 * A rescan difference below this is reported as unchanged even when no
 * uncertainty was recorded. Two degrees is the scale at which the skyline
 * change would matter for observing decisions but is still within compass and
 * capture-repeatability noise.
 */
export const MIN_CHANGE_THRESHOLD_DEGREES = 2;

export interface RescanTarget {
  sector: number;
  sectorCenterDegrees: number;
  /** Stored measurements inside this sector, sorted by azimuth. */
  measurements: HorizonPoint[];
}

export function rescanSectorForAzimuth(
  azimuth: number,
  sectorCount: number = DEFAULT_RESCAN_SECTOR_COUNT,
): number {
  const safeCount =
    Number.isInteger(sectorCount) && sectorCount > 0
      ? sectorCount
      : DEFAULT_RESCAN_SECTOR_COUNT;

  return (
    Math.floor(
      (normalizeHorizonAzimuth(azimuth) * safeCount) / 360,
    ) % safeCount
  );
}

/**
 * Lists the sectors that currently hold at least one measurement. These are
 * the rescan choices: directions with no stored measurement are omitted
 * because there is nothing to preserve or compare against.
 */
export function listRescanTargets(
  profile: HorizonProfile,
  sectorCount: number = DEFAULT_RESCAN_SECTOR_COUNT,
): RescanTarget[] {
  const safeCount =
    Number.isInteger(sectorCount) && sectorCount > 0
      ? sectorCount
      : DEFAULT_RESCAN_SECTOR_COUNT;
  const sectorSize = 360 / safeCount;
  const bySector = new Map<number, HorizonPoint[]>();

  for (const point of profile.points) {
    if (
      !Number.isFinite(point.azimuth) ||
      !Number.isFinite(point.altitude)
    ) {
      continue;
    }

    const sector = rescanSectorForAzimuth(point.azimuth, safeCount);
    const points = bySector.get(sector) ?? [];
    points.push(point);
    bySector.set(sector, points);
  }

  return Array.from(bySector.entries())
    .map(([sector, measurements]) => ({
      sector,
      sectorCenterDegrees: sector * sectorSize + sectorSize / 2,
      measurements: measurements
        .slice()
        .sort((a, b) => a.azimuth - b.azimuth),
    }))
    .sort((a, b) => a.sector - b.sector);
}

/**
 * Finds the stored measurement that a new capture at `azimuth` would replace,
 * using the same 7.5° radius as the profile merge.
 */
export function findComparableMeasurement(
  azimuth: number,
  points: readonly HorizonPoint[],
  radiusDegrees: number = HORIZON_MEASUREMENT_REPLACE_RADIUS_DEGREES,
): HorizonPoint | null {
  let best: HorizonPoint | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const point of points) {
    if (
      !Number.isFinite(point.azimuth) ||
      !Number.isFinite(point.altitude)
    ) {
      continue;
    }

    const distance = angularDifferenceDegrees(azimuth, point.azimuth);

    if (distance <= radiusDegrees && distance < bestDistance) {
      best = point;
      bestDistance = distance;
    }
  }

  return best;
}

export interface HorizonChangeAssessment {
  previous: HorizonPoint | null;
  deltaDegrees: number | null;
  /** Difference must exceed this to be called a change. */
  thresholdDegrees: number;
  changed: boolean;
  /** Previous existed and the difference is within tolerance. */
  withinUncertainty: boolean;
}

/**
 * Compares a candidate value with the stored measurement it would replace.
 *
 * The threshold is the larger of 2° and the combined recorded uncertainty, so
 * a 3° difference between two ±2° measurements is not reported as a change.
 * Unknown uncertainties contribute nothing, which keeps the minimum at 2°.
 */
export function compareHorizonMeasurement(
  previous: HorizonPoint | null,
  next: { altitude: number; uncertaintyDegrees?: number | null },
): HorizonChangeAssessment {
  if (
    !previous ||
    !Number.isFinite(previous.altitude) ||
    !Number.isFinite(next.altitude)
  ) {
    return {
      previous: previous ?? null,
      deltaDegrees: null,
      thresholdDegrees: MIN_CHANGE_THRESHOLD_DEGREES,
      changed: false,
      withinUncertainty: false,
    };
  }

  const previousUncertainty =
    typeof previous.measurement?.uncertaintyDegrees === "number" &&
    Number.isFinite(previous.measurement.uncertaintyDegrees)
      ? previous.measurement.uncertaintyDegrees
      : 0;

  const nextUncertainty =
    typeof next.uncertaintyDegrees === "number" &&
    Number.isFinite(next.uncertaintyDegrees)
      ? next.uncertaintyDegrees
      : 0;

  const thresholdDegrees = Math.max(
    MIN_CHANGE_THRESHOLD_DEGREES,
    previousUncertainty + nextUncertainty,
  );
  const deltaDegrees = next.altitude - previous.altitude;
  const changed = Math.abs(deltaDegrees) > thresholdDegrees;

  return {
    previous,
    deltaDegrees,
    thresholdDegrees,
    changed,
    withinUncertainty: !changed,
  };
}
