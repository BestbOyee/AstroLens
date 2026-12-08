/**
 * Provenance and uncertainty for horizon measurements.
 *
 * A horizon point may be a direct measurement (entered by the observer or
 * accepted from a scan) or an interpolation between measurements. Only the
 * former carries a `measurement` block; interpolation is never promoted to a
 * measurement. The helpers here keep stored-profile parsing, uncertainty
 * combination, and provenance summaries pure and testable.
 */

import type {
  HorizonMeasurement,
  HorizonMeasurementMethod,
  HorizonMeasurementQuality,
  HorizonPoint,
  HorizonProfile,
} from "@/types/astronomy";

/** Upper bound used when combining calibration and quality terms. */
export const MAX_MEASUREMENT_UNCERTAINTY_DEGREES = 25;

/** Capture-quality penalty added to the calibration uncertainty, degrees. */
export const QUALITY_UNCERTAINTY_PENALTY_DEGREES: Record<
  HorizonMeasurementQuality,
  number
> = {
  good: 0,
  fair: 1,
  poor: 3,
};

const METHODS: readonly HorizonMeasurementMethod[] = ["manual", "scan"];
const QUALITIES: readonly HorizonMeasurementQuality[] = [
  "good",
  "fair",
  "poor",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" && value !== null && !Array.isArray(value)
  );
}

function round(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function normalizeHorizonAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

export function angularDifferenceDegrees(a: number, b: number): number {
  const difference = Math.abs(
    normalizeHorizonAzimuth(a) - normalizeHorizonAzimuth(b),
  );
  return Math.min(difference, 360 - difference);
}

export function isMeasurementMethod(
  value: unknown,
): value is HorizonMeasurementMethod {
  return (
    typeof value === "string" &&
    METHODS.includes(value as HorizonMeasurementMethod)
  );
}

export function isMeasurementQuality(
  value: unknown,
): value is HorizonMeasurementQuality {
  return (
    typeof value === "string" &&
    QUALITIES.includes(value as HorizonMeasurementQuality)
  );
}

/**
 * Combines independent uncertainty terms in quadrature.
 *
 * Returns null when no term is known: an entered altitude without calibration
 * has no defensible numeric uncertainty, and inventing one would overstate
 * the measurement's reliability.
 */
export function combineUncertaintyDegrees(
  values: readonly (number | null | undefined)[],
): number | null {
  const terms = values.filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value) && value >= 0,
  );

  if (terms.length === 0) return null;

  const combined = Math.sqrt(
    terms.reduce((sum, value) => sum + value * value, 0),
  );

  return round(
    Math.min(MAX_MEASUREMENT_UNCERTAINTY_DEGREES, combined),
    1,
  );
}

/** Stored uncertainty for a point, or null when it was never recorded. */
export function measurementUncertaintyDegrees(
  point: Pick<HorizonPoint, "measurement">,
): number | null {
  const uncertainty = point.measurement?.uncertaintyDegrees;

  return typeof uncertainty === "number" &&
    Number.isFinite(uncertainty) &&
    uncertainty >= 0 &&
    uncertainty <= MAX_MEASUREMENT_UNCERTAINTY_DEGREES
    ? uncertainty
    : null;
}

export function parseHorizonMeasurement(
  value: unknown,
): HorizonMeasurement | undefined {
  if (!isRecord(value)) return undefined;

  if (!isMeasurementMethod(value.method)) return undefined;

  const measuredAt = value.measuredAt;
  if (
    typeof measuredAt !== "string" ||
    Number.isNaN(Date.parse(measuredAt))
  ) {
    return undefined;
  }

  if (typeof value.reviewed !== "boolean") return undefined;

  const measurement: HorizonMeasurement = {
    method: value.method,
    measuredAt: new Date(measuredAt).toISOString(),
    reviewed: value.reviewed,
  };

  if (isMeasurementQuality(value.quality)) {
    measurement.quality = value.quality;
  }

  if (
    typeof value.uncertaintyDegrees === "number" &&
    Number.isFinite(value.uncertaintyDegrees) &&
    value.uncertaintyDegrees >= 0 &&
    value.uncertaintyDegrees <= MAX_MEASUREMENT_UNCERTAINTY_DEGREES
  ) {
    measurement.uncertaintyDegrees = round(value.uncertaintyDegrees);
  }

  return measurement;
}

/**
 * Validates a horizon profile read from storage.
 *
 * Invalid points are dropped rather than trusted, metadata that fails
 * validation is stripped (the measured altitude itself is still usable), and
 * duplicate azimuths are collapsed so `getHorizonAltitude` cannot throw on a
 * profile this loader accepted. An unusable value yields an empty profile.
 */
export function parseHorizonProfile(value: unknown): HorizonProfile {
  if (!isRecord(value) || !Array.isArray(value.points)) {
    return { points: [] };
  }

  const points: HorizonPoint[] = [];

  for (const raw of value.points) {
    if (!isRecord(raw)) continue;

    const azimuth = raw.azimuth;
    const altitude = raw.altitude;

    if (
      typeof azimuth !== "number" ||
      !Number.isFinite(azimuth) ||
      azimuth < 0 ||
      azimuth >= 360 ||
      typeof altitude !== "number" ||
      !Number.isFinite(altitude) ||
      altitude < 0 ||
      altitude > 90
    ) {
      continue;
    }

    const point: HorizonPoint = {
      azimuth: normalizeHorizonAzimuth(azimuth),
      altitude,
    };

    const measurement = parseHorizonMeasurement(raw.measurement);
    if (measurement) {
      point.measurement = measurement;
    }

    points.push(point);
  }

  points.sort((a, b) => a.azimuth - b.azimuth);

  return {
    points: points.filter(
      (point, index) =>
        index === 0 || point.azimuth !== points[index - 1].azimuth,
    ),
  };
}

export interface HorizonProvenanceSummary {
  total: number;
  /** Points with validated provenance metadata. */
  measured: number;
  scanned: number;
  manual: number;
  reviewed: number;
  /** Older profiles stored before provenance existed. */
  unrecorded: number;
  /** Median recorded uncertainty, or null when none is known. */
  medianUncertaintyDegrees: number | null;
  oldestMeasuredAt: string | null;
  newestMeasuredAt: string | null;
}

/** Summarizes how much of a profile is measured, and how well. */
export function summarizeHorizonProvenance(
  profile: HorizonProfile,
): HorizonProvenanceSummary {
  const measurements = profile.points
    .map((point) => point.measurement)
    .filter((measurement): measurement is HorizonMeasurement =>
      Boolean(measurement),
    );

  const uncertainties = measurements
    .map((measurement) => measurement.uncertaintyDegrees)
    .filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value),
    )
    .sort((a, b) => a - b);

  const medianUncertaintyDegrees =
    uncertainties.length === 0
      ? null
      : round(uncertainties[Math.floor(uncertainties.length / 2)]);

  const timestamps = measurements
    .map((measurement) => Date.parse(measurement.measuredAt))
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);

  return {
    total: profile.points.length,
    measured: measurements.length,
    scanned: measurements.filter((m) => m.method === "scan").length,
    manual: measurements.filter((m) => m.method === "manual").length,
    reviewed: measurements.filter((m) => m.reviewed).length,
    unrecorded: profile.points.length - measurements.length,
    medianUncertaintyDegrees,
    oldestMeasuredAt:
      timestamps.length > 0
        ? new Date(timestamps[0]).toISOString()
        : null,
    newestMeasuredAt:
      timestamps.length > 0
        ? new Date(timestamps[timestamps.length - 1]).toISOString()
        : null,
  };
}

export function measurementMethodLabel(
  method: HorizonMeasurementMethod,
): string {
  return method === "scan" ? "Scanned" : "Manual";
}

/**
 * Human-readable provenance, e.g. "Scanned · good · ±1.2° · 2026-10-09".
 * The date is the ISO calendar date so display stays locale-independent.
 */
export function formatMeasurementSource(
  measurement: HorizonMeasurement,
): string {
  const parts = [measurementMethodLabel(measurement.method)];

  if (measurement.quality) {
    parts.push(
      measurement.quality[0].toUpperCase() + measurement.quality.slice(1),
    );
  }

  if (
    typeof measurement.uncertaintyDegrees === "number" &&
    Number.isFinite(measurement.uncertaintyDegrees)
  ) {
    parts.push(`±${measurement.uncertaintyDegrees.toFixed(1)}°`);
  }

  parts.push(measurement.measuredAt.slice(0, 10));

  return parts.join(" · ");
}
