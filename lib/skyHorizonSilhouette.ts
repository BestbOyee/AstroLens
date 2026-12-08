/**
 * Continuous horizon silhouette for the 3D dome.
 *
 * The profile is an angular measurement, not a 3D model of trees or buildings.
 * These samples are the only geometry the renderer receives: one altitude per
 * azimuth from the engine's interpolation/bounding rules. There is no invented
 * foliage between measured directions.
 *
 * Provenance travels with every sample so the top edge can be styled as
 * measured, interpolated, or bounded across a wide gap. Uncertainty is kept
 * only at directions with a recorded measurement; interpolated spans have no
 * defensible statistical interval and must not be given one.
 */

import {
  estimateHorizonAltitude,
  type HorizonAltitudeSource,
} from "@/lib/horizon";
import {
  measurementUncertaintyDegrees,
  normalizeHorizonAzimuth,
} from "@/lib/horizonMeasurements";
import type { HorizonProfile } from "@/types/astronomy";

export const HORIZON_SAMPLE_STEP_DEGREES = 1;

export interface HorizonSilhouetteSample {
  azimuth: number;
  altitude: number;
  source: HorizonAltitudeSource;
  /** Present only when this sample is an exact recorded direction. */
  uncertaintyDegrees: number | null;
}

export interface HorizonUncertaintyMarker {
  azimuth: number;
  altitude: number;
  uncertaintyDegrees: number;
}

export interface HorizonSilhouette {
  samples: HorizonSilhouetteSample[];
  uncertaintyMarkers: HorizonUncertaintyMarker[];
  maxAltitude: number;
  measuredDirections: number;
  hasSilhouette: boolean;
}

/**
 * Samples the same horizon engine used by scoring, rather than fitting a
 * separate curve. Profile azimuths are added to the regular grid so an exact
 * measured direction is never skipped by rounding.
 */
export function buildHorizonSilhouette(
  profile: HorizonProfile,
): HorizonSilhouette {
  if (profile.points.length === 0) {
    return {
      samples: [],
      uncertaintyMarkers: [],
      maxAltitude: 0,
      measuredDirections: 0,
      hasSilhouette: false,
    };
  }

  const azimuths = new Set<number>();

  for (
    let azimuth = 0;
    azimuth < 360;
    azimuth += HORIZON_SAMPLE_STEP_DEGREES
  ) {
    azimuths.add(azimuth);
  }

  for (const point of profile.points) {
    azimuths.add(normalizeHorizonAzimuth(point.azimuth));
  }

  // A wrap vertex keeps the last segment continuous with 0°.
  azimuths.add(360);

  const samples: HorizonSilhouetteSample[] = [...azimuths]
    .sort((a, b) => a - b)
    .map((azimuth) => {
      const estimate = estimateHorizonAltitude(azimuth, profile);
      const uncertainty =
        estimate.source === "measured" && estimate.lower
          ? measurementUncertaintyDegrees(estimate.lower)
          : null;

      return {
        azimuth,
        altitude: estimate.altitude,
        source: estimate.source,
        uncertaintyDegrees: uncertainty,
      };
    });

  const uncertaintyMarkers: HorizonUncertaintyMarker[] = profile.points
    .map((point) => {
      const uncertaintyDegrees = measurementUncertaintyDegrees(point);

      if (uncertaintyDegrees === null || uncertaintyDegrees <= 0) {
        return null;
      }

      return {
        azimuth: normalizeHorizonAzimuth(point.azimuth),
        altitude: point.altitude,
        uncertaintyDegrees,
      };
    })
    .filter(
      (marker): marker is HorizonUncertaintyMarker => marker !== null,
    );

  return {
    samples,
    uncertaintyMarkers,
    maxAltitude: Math.max(...samples.map((sample) => sample.altitude)),
    measuredDirections: profile.points.length,
    hasSilhouette: samples.some((sample) => sample.altitude > 0),
  };
}
