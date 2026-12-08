import type {
  HorizonMeasurementQuality,
  HorizonPoint,
  HorizonProfile,
} from "@/types/astronomy";

import {
  angularDifferenceDegrees,
  combineUncertaintyDegrees,
  normalizeHorizonAzimuth,
} from "@/lib/horizonMeasurements";

export type HorizonProfileLike = Pick<HorizonProfile, "points">;

/**
 * A replaced direction keeps a single point. Half a 15° scan sector is the
 * resolution at which two measurements describe the same direction.
 */
export const HORIZON_MEASUREMENT_REPLACE_RADIUS_DEGREES = 7.5;

export interface HorizonMeasurementInput {
  azimuth: number;
  altitude: number;
  /** ISO capture timestamp; defaults to the merge time. */
  capturedAt?: string;
  quality?: HorizonMeasurementQuality;
  uncertaintyDegrees?: number;
}

function isValidMeasurement(
  measurement: HorizonMeasurementInput,
): boolean {
  return (
    Number.isFinite(measurement.azimuth) &&
    Number.isFinite(measurement.altitude) &&
    measurement.altitude >= 0 &&
    measurement.altitude <= 90
  );
}

function isoOrFallback(
  capturedAt: string | undefined,
  fallback: Date,
): string {
  return capturedAt && !Number.isNaN(Date.parse(capturedAt))
    ? new Date(capturedAt).toISOString()
    : fallback.toISOString();
}

function mergePoints<T extends HorizonProfileLike>(
  current: T,
  incoming: readonly HorizonPoint[],
): T {
  const retainedPoints = current.points.filter(
    (existing) =>
      !incoming.some(
        (point) =>
          angularDifferenceDegrees(existing.azimuth, point.azimuth) <=
          HORIZON_MEASUREMENT_REPLACE_RADIUS_DEGREES,
      ),
  );

  const merged = [...retainedPoints, ...incoming].sort(
    (a, b) => a.azimuth - b.azimuth,
  );

  return { ...current, points: merged } as T;
}

/**
 * Merges explicitly reviewed scan measurements into an existing profile.
 *
 * Existing points are retained except within 7.5° of a new measurement, so
 * directions that were not rescanned keep their values and provenance. Every
 * accepted measurement records its capture time, quality, and combined
 * uncertainty; interpolation never gains this metadata.
 *
 * Important: pass only values the observer accepted. A calibrated altitude
 * comes from CalibratedSkylineAltitude.obstructionAltitudeDegrees; an
 * uncalibrated detection has no physical altitude to pass.
 */
export function mergeReviewedHorizonMeasurements<
  T extends HorizonProfileLike,
>(
  current: T,
  measurements: readonly HorizonMeasurementInput[],
  reviewedAt: Date = new Date(),
): T {
  const incoming: HorizonPoint[] = measurements
    .filter(isValidMeasurement)
    .map((measurement) => {
      const point: HorizonPoint = {
        azimuth: normalizeHorizonAzimuth(measurement.azimuth),
        altitude: measurement.altitude,
        measurement: {
          method: "scan",
          measuredAt: isoOrFallback(measurement.capturedAt, reviewedAt),
          reviewed: true,
        },
      };

      if (measurement.quality) {
        point.measurement!.quality = measurement.quality;
      }

      const uncertainty = combineUncertaintyDegrees([
        measurement.uncertaintyDegrees,
      ]);

      if (uncertainty !== null) {
        point.measurement!.uncertaintyDegrees = uncertainty;
      }

      return point;
    });

  return mergePoints(current, incoming);
}

/**
 * Records one manually entered direction without discarding the rest of the
 * profile. Used by the manual horizon editor so editing a direction after a
 * scan preserves every other measurement and its provenance.
 */
export function mergeManualHorizonMeasurement<T extends HorizonProfileLike>(
  current: T,
  azimuth: number,
  altitude: number,
  measuredAt: Date = new Date(),
): T {
  if (
    !Number.isFinite(azimuth) ||
    !Number.isFinite(altitude) ||
    altitude < 0 ||
    altitude > 90
  ) {
    return current;
  }

  const incoming: HorizonPoint = {
    azimuth: normalizeHorizonAzimuth(azimuth),
    altitude,
    measurement: {
      method: "manual",
      measuredAt: measuredAt.toISOString(),
      reviewed: true,
    },
  };

  return mergePoints(current, [incoming]);
}
