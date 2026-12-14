/**
 * Scoring for the real-world scanner benchmark (Phase 6).
 *
 * The scanner captures a 16:9 frame and reports a skyline as points in
 * percentage coordinates. Ground truth is stored the same way, so scoring does
 * not depend on the image's pixel size. Everything here is pure; the browser
 * benchmark page and the unit tests both use it.
 */

import type {
  SkylineBoundaryPoint,
  SkylineOutcome,
} from "./skylineDetection";

/** Column spacing of the scoring grid, in percent of frame width. */
export const ACCURACY_GRID_STEP_PERCENT = 1;

/**
 * Interpolate the annotated boundary at one column.
 *
 * Points must be sorted by x. Outside the annotated range the nearest endpoint
 * is extended, so an annotation that stops at 80% still scores every column.
 */
export function interpolateBoundaryY(
  points: SkylineBoundaryPoint[],
  xPercent: number,
): number | null {
  if (points.length === 0) return null;
  if (points.length === 1) return points[0].yPercent;

  const first = points[0];
  const last = points[points.length - 1];

  if (xPercent <= first.xPercent) return first.yPercent;
  if (xPercent >= last.xPercent) return last.yPercent;

  let low = 0;
  let high = points.length - 1;

  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (points[middle].xPercent <= xPercent) {
      low = middle;
    } else {
      high = middle;
    }
  }

  const left = points[low];
  const right = points[high];
  const span = right.xPercent - left.xPercent;

  if (span <= 0) return left.yPercent;

  const ratio = (xPercent - left.xPercent) / span;

  return left.yPercent + (right.yPercent - left.yPercent) * ratio;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil(p * sorted.length) - 1;

  return sorted[Math.max(0, Math.min(sorted.length - 1, index))];
}

/**
 * A detection that produced no usable boundary. Open sky is a usable answer
 * (a flat boundary at the bottom of the frame), not a failure.
 */
export function candidateBoundary(
  candidate: {
    outcome: SkylineOutcome;
    boundaryProfile?: SkylineBoundaryPoint[];
  },
): SkylineBoundaryPoint[] {
  const profile = candidate.boundaryProfile ?? [];

  if (profile.length >= 2) return profile;
  if (profile.length === 1) {
    return [
      { xPercent: 0, yPercent: profile[0].yPercent },
      { xPercent: 100, yPercent: profile[0].yPercent },
    ];
  }
  if (candidate.outcome === "open-sky") {
    return [
      { xPercent: 0, yPercent: 100 },
      { xPercent: 100, yPercent: 100 },
    ];
  }

  return [];
}

export interface BoundaryAccuracy {
  /** Columns that contributed to the score. */
  sampledColumns: number;
  /** Mean |detected − truth| in percent of frame height. */
  meanAbsoluteErrorPercent: number;
  /** 90th percentile of the per-column absolute error. */
  p90ErrorPercent: number;
  maxAbsoluteErrorPercent: number;
  /** Mean (detected − truth); positive means the scanner estimates lower. */
  signedBiasPercent: number;
  /** Share of annotated sky wrongly marked as obstruction (0–100). */
  falseObstructionPercent: number;
  /** Share of annotated obstruction wrongly marked as sky (0–100). */
  missedObstructionPercent: number;
  absoluteErrorsPercent: number[];
}

/**
 * Compare a detected skyline with the annotated one on a fixed 1% grid.
 *
 * Errors are measured in percent of frame height at the same 16:9 framing the
 * scanner uses, so a 640×360 benchmark frame and a 4000×2250 annotation are
 * directly comparable.
 */
export function evaluateBoundaryAccuracy(
  candidate: {
    outcome: SkylineOutcome;
    boundaryProfile?: SkylineBoundaryPoint[];
  },
  annotation: SkylineBoundaryPoint[],
): BoundaryAccuracy | null {
  if (candidate.outcome === "failed") return null;

  const detected = candidateBoundary(candidate);
  if (detected.length < 2 || annotation.length < 2) return null;

  const absoluteErrors: number[] = [];
  let signedTotal = 0;
  let falseObstructionArea = 0;
  let missedObstructionArea = 0;
  let annotatedSkyArea = 0;
  let annotatedObstructionArea = 0;

  for (let x = 0; x <= 100; x += ACCURACY_GRID_STEP_PERCENT) {
    const truthY = interpolateBoundaryY(annotation, x);
    const detectedY = interpolateBoundaryY(detected, x);

    if (truthY === null || detectedY === null) continue;

    const error = detectedY - truthY;

    absoluteErrors.push(Math.abs(error));
    signedTotal += error;
    falseObstructionArea += Math.max(0, truthY - detectedY);
    missedObstructionArea += Math.max(0, detectedY - truthY);
    annotatedSkyArea += truthY;
    annotatedObstructionArea += 100 - truthY;
  }

  if (absoluteErrors.length === 0) return null;

  return {
    sampledColumns: absoluteErrors.length,
    meanAbsoluteErrorPercent:
      absoluteErrors.reduce((sum, value) => sum + value, 0) /
      absoluteErrors.length,
    p90ErrorPercent: percentile(absoluteErrors, 0.9),
    maxAbsoluteErrorPercent: Math.max(...absoluteErrors),
    signedBiasPercent: signedTotal / absoluteErrors.length,
    falseObstructionPercent:
      annotatedSkyArea > 0
        ? (falseObstructionArea / annotatedSkyArea) * 100
        : 0,
    missedObstructionPercent:
      annotatedObstructionArea > 0
        ? (missedObstructionArea / annotatedObstructionArea) * 100
        : 0,
    absoluteErrorsPercent: absoluteErrors,
  };
}

export interface AccuracySample {
  outcome: SkylineOutcome;
  accuracy: BoundaryAccuracy | null;
}

export interface AccuracySummary {
  labeledImages: number;
  evaluatedImages: number;
  failedImages: number;
  detectionFailurePercent: number;
  outcomeCounts: Record<SkylineOutcome, number>;
  /** Pooled across every scored column. Null when nothing was scored. */
  meanAbsoluteErrorPercent: number | null;
  p90ErrorPercent: number | null;
  maxAbsoluteErrorPercent: number | null;
  /** Mean of the per-image signed bias; positive means estimates are low. */
  signedBiasPercent: number | null;
  /** Mean of the per-image rates (each image weighs the same). */
  falseObstructionPercent: number | null;
  missedObstructionPercent: number | null;
}

export function summarizeAccuracy(
  samples: AccuracySample[],
): AccuracySummary {
  const outcomeCounts: Record<SkylineOutcome, number> = {
    detected: 0,
    "open-sky": 0,
    uncertain: 0,
    failed: 0,
  };

  const scored = samples.filter(
    (sample) => sample.accuracy !== null,
  ) as Array<AccuracySample & { accuracy: BoundaryAccuracy }>;

  samples.forEach((sample) => {
    outcomeCounts[sample.outcome] += 1;
  });

  const failedImages = samples.length - scored.length;
  const pooledErrors = scored.flatMap(
    (sample) => sample.accuracy.absoluteErrorsPercent,
  );

  const average = (values: number[]): number | null =>
    values.length === 0
      ? null
      : values.reduce((sum, value) => sum + value, 0) / values.length;

  return {
    labeledImages: samples.length,
    evaluatedImages: scored.length,
    failedImages,
    detectionFailurePercent:
      samples.length === 0 ? 0 : (failedImages / samples.length) * 100,
    outcomeCounts,
    meanAbsoluteErrorPercent: average(pooledErrors),
    p90ErrorPercent:
      pooledErrors.length === 0 ? null : percentile(pooledErrors, 0.9),
    maxAbsoluteErrorPercent:
      pooledErrors.length === 0 ? null : Math.max(...pooledErrors),
    signedBiasPercent: average(
      scored.map((sample) => sample.accuracy.signedBiasPercent),
    ),
    falseObstructionPercent: average(
      scored.map((sample) => sample.accuracy.falseObstructionPercent),
    ),
    missedObstructionPercent: average(
      scored.map((sample) => sample.accuracy.missedObstructionPercent),
    ),
  };
}

export interface AltitudeAccuracySample {
  referenceDegrees: number;
  measuredDegrees: number;
}

export interface AltitudeSummary {
  sampleCount: number;
  meanAbsoluteErrorDegrees: number | null;
  p90ErrorDegrees: number | null;
  maxAbsoluteErrorDegrees: number | null;
  /** Mean (measured − reference); positive means the app reads too high. */
  signedBiasDegrees: number | null;
}

/** Compare app altitudes against independently measured physical angles. */
export function summarizeAltitudeAccuracy(
  samples: AltitudeAccuracySample[],
): AltitudeSummary {
  const errors = samples.map(
    (sample) => sample.measuredDegrees - sample.referenceDegrees,
  );

  if (errors.length === 0) {
    return {
      sampleCount: 0,
      meanAbsoluteErrorDegrees: null,
      p90ErrorDegrees: null,
      maxAbsoluteErrorDegrees: null,
      signedBiasDegrees: null,
    };
  }

  const absolute = errors.map(Math.abs);

  return {
    sampleCount: samples.length,
    meanAbsoluteErrorDegrees:
      absolute.reduce((sum, value) => sum + value, 0) / absolute.length,
    p90ErrorDegrees: percentile(absolute, 0.9),
    maxAbsoluteErrorDegrees: Math.max(...absolute),
    signedBiasDegrees:
      errors.reduce((sum, value) => sum + value, 0) / errors.length,
  };
}

export const HORIZON_CONDITIONS = [
  "clear",
  "trees",
  "buildings",
  "mountains",
  "cloudy",
  "sunset-low-light",
  "mixed",
  "other",
] as const;

export type HorizonCondition = (typeof HORIZON_CONDITIONS)[number];

export interface AccuracyDatasetEntry {
  id: string;
  /** Path relative to the dataset file, e.g. "trees-buildings.jpg". */
  file: string;
  condition: HorizonCondition;
  /** Manually annotated boundary; null while the image is unlabeled. */
  annotation: SkylineBoundaryPoint[] | null;
  /** Independent physical angle for the same direction, if measured. */
  referenceAltitudeDegrees?: number;
  /** AstroLens altitude reading corresponding to the reference. */
  measuredAltitudeDegrees?: number;
  notes?: string;
}

export interface AccuracyDataset {
  version: 1;
  entries: AccuracyDatasetEntry[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFinitePercent(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

/**
 * Validate a manually annotated boundary: at least two points, each percentage
 * in 0-100, sorted by strictly increasing x. Shared by the dataset parser and
 * the browser's stored annotations so both enforce the same rule.
 */
export function parseBoundaryPoints(
  value: unknown,
  path: string,
): SkylineBoundaryPoint[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value)) {
    throw new Error(`${path} must be an array of points or null.`);
  }
  if (value.length < 2) {
    throw new Error(`${path} needs at least two points.`);
  }

  const points = value.map((point, index) => {
    if (!isRecord(point)) {
      throw new Error(`${path}[${index}] must be an object.`);
    }
    if (
      !isFinitePercent(point.xPercent) ||
      !isFinitePercent(point.yPercent)
    ) {
      throw new Error(
        `${path}[${index}] needs xPercent and yPercent between 0 and 100.`,
      );
    }

    return {
      xPercent: point.xPercent,
      yPercent: point.yPercent,
    };
  });

  for (let index = 1; index < points.length; index++) {
    if (points[index].xPercent <= points[index - 1].xPercent) {
      throw new Error(`${path} must be sorted by strictly increasing xPercent.`);
    }
  }

  return points;
}

function parseOptionalDegrees(
  value: unknown,
  path: string,
): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${path} must be a number of degrees.`);
  }

  return value;
}

/**
 * Validate a benchmark dataset. Throws with the exact offending path so a
 * hand-edited manifest is easy to fix.
 */
export function parseAccuracyDataset(value: unknown): AccuracyDataset {
  if (!isRecord(value)) {
    throw new Error("The dataset must be an object.");
  }
  if (value.version !== 1) {
    throw new Error("The dataset version must be 1.");
  }
  if (!Array.isArray(value.entries)) {
    throw new Error("The dataset entries must be an array.");
  }

  const seen = new Set<string>();

  const entries = value.entries.map((entry, index) => {
    const path = `entries[${index}]`;

    if (!isRecord(entry)) {
      throw new Error(`${path} must be an object.`);
    }
    if (typeof entry.id !== "string" || entry.id.trim().length === 0) {
      throw new Error(`${path}.id must be a non-empty string.`);
    }
    if (seen.has(entry.id)) {
      throw new Error(`${path}.id "${entry.id}" is duplicated.`);
    }
    seen.add(entry.id);

    if (typeof entry.file !== "string" || entry.file.trim().length === 0) {
      throw new Error(`${path}.file must be a non-empty string.`);
    }
    if (
      typeof entry.condition !== "string" ||
      !HORIZON_CONDITIONS.includes(entry.condition as HorizonCondition)
    ) {
      throw new Error(
        `${path}.condition must be one of ${HORIZON_CONDITIONS.join(", ")}.`,
      );
    }

    const referenceAltitudeDegrees = parseOptionalDegrees(
      entry.referenceAltitudeDegrees,
      `${path}.referenceAltitudeDegrees`,
    );
    const measuredAltitudeDegrees = parseOptionalDegrees(
      entry.measuredAltitudeDegrees,
      `${path}.measuredAltitudeDegrees`,
    );

    if (
      measuredAltitudeDegrees !== undefined &&
      referenceAltitudeDegrees === undefined
    ) {
      throw new Error(
        `${path}.measuredAltitudeDegrees needs referenceAltitudeDegrees.`,
      );
    }

    if (entry.notes !== undefined && typeof entry.notes !== "string") {
      throw new Error(`${path}.notes must be a string.`);
    }

    return {
      id: entry.id,
      file: entry.file,
      condition: entry.condition as HorizonCondition,
      annotation: parseBoundaryPoints(entry.annotation, `${path}.annotation`),
      ...(referenceAltitudeDegrees === undefined
        ? {}
        : { referenceAltitudeDegrees }),
      ...(measuredAltitudeDegrees === undefined
        ? {}
        : { measuredAltitudeDegrees }),
      ...(entry.notes === undefined ? {} : { notes: entry.notes }),
    } satisfies AccuracyDatasetEntry;
  });

  return { version: 1, entries };
}
