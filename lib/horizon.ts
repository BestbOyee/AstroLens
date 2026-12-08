import type { HorizonPoint, HorizonProfile } from "@/types/astronomy";

/**
 * Interpolating across a wide gap invents detail between measurements that
 * were never taken. Up to two half-sectors (45°) is treated as a reasonable
 * span between neighbouring measurements; wider gaps are bounded by the
 * higher obstruction instead, so the profile never understates the skyline.
 */
export const MAX_INTERPOLATION_GAP_DEGREES = 45;

export type HorizonAltitudeSource =
  | "measured"
  | "interpolated"
  | "bounded"
  | "constant"
  | "none";

export interface HorizonAltitudeEstimate {
  /** Obstruction altitude in degrees, as used by the visibility engines. */
  altitude: number;
  source: HorizonAltitudeSource;
  /** Angular gap between the bracketing measurements, when there are two. */
  gapDegrees: number | null;
  /** Lower measurement, clockwise from the target azimuth. */
  lower: HorizonPoint | null;
  /** Upper measurement, counter-clockwise from the target azimuth. */
  upper: HorizonPoint | null;
  /** True when the gap exceeded MAX_INTERPOLATION_GAP_DEGREES. */
  conservative: boolean;
}

/**
 * Normalize an azimuth to the range [0, 360).
 *
 * 0° = North, 90° = East, 180° = South, 270° = West.
 */
function normalizeAzimuth(azimuth: number): number {
  return ((azimuth % 360) + 360) % 360;
}

function sortedProfilePoints(profile: HorizonProfile): HorizonPoint[] {
  for (const point of profile.points) {
    if (
      !Number.isFinite(point.azimuth) ||
      !Number.isFinite(point.altitude) ||
      point.altitude < 0 ||
      point.altitude > 90
    ) {
      throw new Error(
        "Horizon points must have finite azimuths and altitudes between 0° and 90°.",
      );
    }
  }

  const sorted: HorizonPoint[] = [...profile.points]
    .map((point) => ({
      ...point,
      azimuth: normalizeAzimuth(point.azimuth),
    }))
    .sort((a, b) => a.azimuth - b.azimuth);

  // Reject duplicate directions, including 0° and 360°.
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].azimuth === sorted[i - 1].azimuth) {
      throw new Error("Horizon points must have unique azimuths.");
    }
  }

  return sorted;
}

export function estimateHorizonAltitude(
  azimuth: number,
  profile: HorizonProfile,
): HorizonAltitudeEstimate {
  if (!Number.isFinite(azimuth)) {
    throw new Error("Azimuth must be a finite number.");
  }

  if (profile.points.length === 0) {
    return {
      altitude: 0,
      source: "none",
      gapDegrees: null,
      lower: null,
      upper: null,
      conservative: false,
    };
  }

  const sorted = sortedProfilePoints(profile);
  const target = normalizeAzimuth(azimuth);

  // A single measurement defines a constant horizon.
  if (sorted.length === 1) {
    return {
      altitude: sorted[0].altitude,
      source: "constant",
      gapDegrees: null,
      lower: null,
      upper: null,
      conservative: false,
    };
  }

  // Return exact measurements without interpolation.
  const exact = sorted.find((point) => point.azimuth === target);
  if (exact) {
    return {
      altitude: exact.altitude,
      source: "measured",
      gapDegrees: null,
      lower: exact,
      upper: exact,
      conservative: false,
    };
  }

  // Find the two measurements surrounding the target.
  for (let i = 0; i < sorted.length; i++) {
    const left = sorted[i];
    const right = sorted[(i + 1) % sorted.length];

    const adjustedTarget = target < left.azimuth ? target + 360 : target;

    const adjustedRight =
      right.azimuth <= left.azimuth
        ? right.azimuth + 360
        : right.azimuth;

    if (
      adjustedTarget > left.azimuth &&
      adjustedTarget < adjustedRight
    ) {
      const gapDegrees = adjustedRight - left.azimuth;

      if (gapDegrees > MAX_INTERPOLATION_GAP_DEGREES) {
        return {
          altitude: Math.max(left.altitude, right.altitude),
          source: "bounded",
          gapDegrees,
          lower: left,
          upper: right,
          conservative: true,
        };
      }

      const fraction =
        (adjustedTarget - left.azimuth) / gapDegrees;

      return {
        altitude:
          left.altitude + fraction * (right.altitude - left.altitude),
        source: "interpolated",
        gapDegrees,
        lower: left,
        upper: right,
        conservative: false,
      };
    }
  }

  // Defensive fallback; valid profiles should return earlier.
  return {
    altitude: 0,
    source: "none",
    gapDegrees: null,
    lower: null,
    upper: null,
    conservative: false,
  };
}

/**
 * Estimate the obstruction altitude at a given azimuth.
 *
 * Uses linear interpolation between measured horizon points when the gap is
 * at most MAX_INTERPOLATION_GAP_DEGREES, and the higher neighbouring
 * obstruction beyond that. Interpolation wraps around from 360° back to 0°.
 *
 * @param azimuth Direction to check, in degrees.
 * @param profile User's measured horizon profile.
 * @returns Obstruction altitude in degrees.
 */
export function getHorizonAltitude(
  azimuth: number,
  profile: HorizonProfile,
): number {
  return estimateHorizonAltitude(azimuth, profile).altitude;
}
