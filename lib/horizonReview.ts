/**
 * Review workflow for captured horizon directions.
 *
 * The scanner can flag a direction for several reasons (failed or uncertain
 * detection, low capture quality, no calibration, unconfirmed open sky). The
 * review step turns the captures the observer accepts into horizon-profile
 * measurements. This module keeps that logic pure so validation, prioritising,
 * and the save gate can be unit-tested without a DOM.
 */

import type { SkylineOutcome } from "@/lib/skylineDetection";
import type { HorizonMeasurementQuality } from "@/types/astronomy";

import {
  QUALITY_UNCERTAINTY_PENALTY_DEGREES,
  combineUncertaintyDegrees,
} from "@/lib/horizonMeasurements";

export interface ReviewCalibratedAltitude {
  altitudeDegrees: number;
  obstructionAltitudeDegrees: number;
  uncertaintyDegrees: number;
}

/** Minimal frame shape needed for review; HorizonScanFrame is assignable. */
export interface ReviewFrameLike {
  azimuth: number;
  capturedAt: string;
  obstruction?: {
    outcome: SkylineOutcome;
    confidencePercent: number;
  } | null;
  quality?: {
    status: "good" | "fair" | "poor";
    recaptureRecommended: boolean;
  } | null;
  calibratedAltitude?: ReviewCalibratedAltitude | null;
}

export type ReviewFlag =
  | "failed"
  | "uncertain"
  | "low-quality"
  | "uncalibrated"
  | "open-sky-unconfirmed"
  | "no-analysis";

export type ReviewDecision =
  | { kind: "blank" }
  | { kind: "measurement"; altitude: number }
  | { kind: "invalid" };

export interface ReviewFrameState<
  T extends ReviewFrameLike = ReviewFrameLike,
> {
  frame: T;
  flag: ReviewFlag | null;
  decision: ReviewDecision;
  /** Calibrated value, or 0 for a confirmed open-sky direction. */
  suggestedAltitude: number | null;
  /** Flagged/invalid and still lacking a valid measurement. */
  needsAttention: boolean;
  isReady: boolean;
  isInvalid: boolean;
}

export type ReviewFilter = "all" | "attention" | "ready";
export type ReviewSortMode = "priority" | "azimuth";

export interface ReviewedHorizonMeasurement {
  azimuth: number;
  altitude: number;
  /** ISO capture time, carried into the stored measurement's provenance. */
  capturedAt?: string;
  quality?: HorizonMeasurementQuality;
  /** Calibration and capture-quality uncertainty, degrees. */
  uncertaintyDegrees?: number;
}

/**
 * Uncertainty for an accepted altitude, combining the calibration estimate
 * with a capture-quality penalty. A manually entered altitude in an
 * uncalibrated frame has no known uncertainty, so this returns null rather
 * than implying a precise value.
 */
export function reviewMeasurementUncertaintyDegrees(
  frame: ReviewFrameLike,
): number | null {
  const qualityPenalty =
    frame.quality && frame.quality.status !== "good"
      ? QUALITY_UNCERTAINTY_PENALTY_DEGREES[frame.quality.status]
      : undefined;

  return combineUncertaintyDegrees([
    frame.calibratedAltitude?.uncertaintyDegrees,
    qualityPenalty,
  ]);
}

export interface ReviewSummary {
  total: number;
  measurements: number;
  invalid: number;
  skipped: number;
  flagged: number;
  unresolvedFlagged: number;
  attention: number;
  canSave: boolean;
}

const FLAG_PRIORITY: Record<ReviewFlag, number> = {
  "no-analysis": 5,
  failed: 5,
  uncertain: 4,
  "low-quality": 3,
  uncalibrated: 2,
  "open-sky-unconfirmed": 2,
};

function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

function isFiniteAltitude(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 90;
}

/**
 * Parses a review input. Blank means "leave this direction out"; anything
 * non-numeric or outside 0–90° is invalid and blocks saving.
 */
export function parseReviewAltitude(
  raw: string | null | undefined,
): ReviewDecision {
  if (raw === undefined || raw === null) return { kind: "blank" };

  const trimmed = raw.trim();
  if (trimmed === "") return { kind: "blank" };

  const altitude = Number(trimmed);

  return isFiniteAltitude(altitude)
    ? { kind: "measurement", altitude }
    : { kind: "invalid" };
}

/** The reason this capture needs attention, independent of the observer input. */
export function reviewFlag(
  frame: ReviewFrameLike,
): ReviewFlag | null {
  const outcome = frame.obstruction?.outcome;

  if (!frame.obstruction) return "no-analysis";
  if (outcome === "failed") return "failed";
  if (outcome === "uncertain") return "uncertain";

  if (
    frame.quality?.status === "poor" ||
    frame.quality?.recaptureRecommended
  ) {
    return "low-quality";
  }

  if (outcome === "open-sky") return "open-sky-unconfirmed";

  if (!frame.calibratedAltitude) return "uncalibrated";

  return null;
}

function suggestedAltitudeFor(
  frame: ReviewFrameLike,
): number | null {
  const outcome = frame.obstruction?.outcome;

  if (outcome === "open-sky") return 0;

  if (outcome === "detected" || outcome === "uncertain") {
    return frame.calibratedAltitude?.obstructionAltitudeDegrees ?? null;
  }

  return null;
}

/** Builds one review state per captured direction, sorted by azimuth. */
export function buildReviewStates<T extends ReviewFrameLike>(
  frames: readonly T[],
  altitudes: Readonly<Record<string, string>>,
): ReviewFrameState<T>[] {
  return frames
    .filter((frame) => Number.isFinite(frame.azimuth))
    .slice()
    .sort(
      (a, b) =>
        normalizeAzimuth(a.azimuth) - normalizeAzimuth(b.azimuth),
    )
    .map((frame) => {
      const flag = reviewFlag(frame);
      const decision = parseReviewAltitude(altitudes[frame.capturedAt]);
      const isReady = decision.kind === "measurement";
      const isInvalid = decision.kind === "invalid";

      return {
        frame,
        flag,
        decision,
        suggestedAltitude: suggestedAltitudeFor(frame),
        needsAttention:
          isInvalid || (flag !== null && !isReady),
        isReady,
        isInvalid,
      };
    });
}

/** Higher values are reviewed first, regardless of the current input. */
export function reviewPriority(state: ReviewFrameState): number {
  return state.flag === null ? 0 : FLAG_PRIORITY[state.flag];
}

/**
 * Sorts by capture severity, then azimuth. The order deliberately ignores the
 * current input so cards do not jump while the observer types.
 */
export function sortReviewStates<T extends ReviewFrameLike>(
  states: readonly ReviewFrameState<T>[],
  mode: ReviewSortMode = "priority",
): ReviewFrameState<T>[] {
  return states.slice().sort((a, b) => {
    if (mode === "priority") {
      // An invalid entry blocks saving, so surface it immediately even when
      // its capture was otherwise clean.
      const invalidDifference =
        Number(b.isInvalid) - Number(a.isInvalid);

      if (invalidDifference !== 0) return invalidDifference;

      const priorityDifference =
        reviewPriority(b) - reviewPriority(a);

      if (priorityDifference !== 0) return priorityDifference;
    }

    return (
      normalizeAzimuth(a.frame.azimuth) -
      normalizeAzimuth(b.frame.azimuth)
    );
  });
}

export function filterReviewStates<T extends ReviewFrameLike>(
  states: readonly ReviewFrameState<T>[],
  filter: ReviewFilter,
): ReviewFrameState<T>[] {
  if (filter === "attention") {
    return states.filter((state) => state.needsAttention);
  }

  if (filter === "ready") {
    return states.filter((state) => state.isReady);
  }

  return states.slice();
}

export function summarizeReview(
  states: readonly ReviewFrameState[],
): ReviewSummary {
  const measurements = states.filter((state) => state.isReady).length;
  const invalid = states.filter((state) => state.isInvalid).length;
  const flagged = states.filter((state) => state.flag !== null).length;
  const unresolvedFlagged = states.filter(
    (state) => state.flag !== null && !state.isReady,
  ).length;

  return {
    total: states.length,
    measurements,
    invalid,
    skipped: states.length - measurements - invalid,
    flagged,
    unresolvedFlagged,
    attention: states.filter((state) => state.needsAttention).length,
    canSave: measurements > 0 && invalid === 0,
  };
}

export function buildReviewMeasurements(
  states: readonly ReviewFrameState[],
): ReviewedHorizonMeasurement[] {
  return states.flatMap((state) => {
    if (
      state.decision.kind !== "measurement" ||
      !Number.isFinite(state.frame.azimuth)
    ) {
      return [];
    }

    const uncertainty = reviewMeasurementUncertaintyDegrees(
      state.frame,
    );

    return [
      {
        azimuth: normalizeAzimuth(state.frame.azimuth),
        altitude: state.decision.altitude,
        capturedAt: state.frame.capturedAt,
        quality: state.frame.quality?.status,
        uncertaintyDegrees: uncertainty ?? undefined,
      },
    ];
  });
}

/**
 * Fills only blank directions whose calibrated altitude exists. Explicitly
 * entered and invalid values are left untouched.
 */
export function applyCalibratedSuggestions(
  frames: readonly ReviewFrameLike[],
  altitudes: Readonly<Record<string, string>>,
): Record<string, string> {
  const next = { ...altitudes };

  for (const frame of frames) {
    if (parseReviewAltitude(next[frame.capturedAt]).kind !== "blank") {
      continue;
    }

    const outcome = frame.obstruction?.outcome;
    if (outcome !== "detected" && outcome !== "uncertain") continue;

    const suggested =
      frame.calibratedAltitude?.obstructionAltitudeDegrees;

    if (suggested === undefined || !isFiniteAltitude(suggested)) continue;

    next[frame.capturedAt] = suggested.toFixed(1);
  }

  return next;
}

/**
 * Fills only blank open-sky directions with 0°. The observer still triggers
 * this explicitly; detection never silently becomes a horizon value.
 */
export function applyOpenSkySuggestions(
  frames: readonly ReviewFrameLike[],
  altitudes: Readonly<Record<string, string>>,
): Record<string, string> {
  const next = { ...altitudes };

  for (const frame of frames) {
    if (parseReviewAltitude(next[frame.capturedAt]).kind !== "blank") {
      continue;
    }

    if (frame.obstruction?.outcome !== "open-sky") continue;

    next[frame.capturedAt] = "0.0";
  }

  return next;
}
