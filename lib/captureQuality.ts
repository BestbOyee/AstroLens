/**
 * Capture-quality heuristics for the 24-sector horizon scan.
 *
 * These scores exist to help an observer notice an unreliable capture before
 * its image analysis is trusted for horizon review. They are heuristics, not
 * calibrated probabilities: the thresholds are chosen from the scanner's own
 * capture settings and are expected to be tuned against real captures.
 */

import type {
  SkylineMethod,
  SkylineOutcome,
} from "@/lib/skylineDetection";

const MOTION_WINDOW_MS = 1_000;
const HEADING_DEVIATION_GOOD = 5;
const HEADING_DEVIATION_BAD = 25;
const HEADING_RATE_GOOD = 12;
const HEADING_RATE_BAD = 80;
const TILT_RANGE_GOOD = 5;
const TILT_RANGE_BAD = 30;

const ORIENTATION_GOOD_DEGREES = 20;
const ORIENTATION_BAD_DEGREES = 60;

const DARK_LUMINANCE_BAD = 3;
const DARK_LUMINANCE_GOOD = 18;
const CLIPPED_FRACTION_GOOD = 0.05;
const CLIPPED_FRACTION_BAD = 0.5;
const SHARPNESS_BAD = 0.25;
const SHARPNESS_GOOD = 1.8;

export interface ImageQualityMetrics {
  /** Mean perceived luminance, 0–255. */
  meanLuminance: number;
  /** Fraction of pixels below 16/255 luminance. */
  darkFraction: number;
  /** Fraction of pixels above 240/255 luminance. */
  clippedFraction: number;
  /** Mean absolute Laplacian response on downsampled luma. */
  sharpness: number;
}

export interface MotionSample {
  timeMs: number;
  heading: number;
  pitch: number | null;
  roll: number | null;
}

export interface MotionMetrics {
  sampleCount: number;
  windowMs: number;
  headingDeviationDegrees: number;
  headingRateDegPerSec: number;
  pitchRangeDegrees: number | null;
  rollRangeDegrees: number | null;
}

export interface CaptureOrientation {
  pitch: number | null;
  roll: number | null;
}

export interface DetectionQualityInput {
  confidencePercent: number;
  outcome: SkylineOutcome;
  method: SkylineMethod;
}

export interface CaptureConditions {
  image: ImageQualityMetrics;
  motion: MotionMetrics | null;
  orientation: CaptureOrientation;
}

export interface CaptureQualityInput extends CaptureConditions {
  detection: DetectionQualityInput;
}

export interface CaptureQualityFactors {
  headingStability: number;
  orientation: number;
  exposure: number;
  sharpness: number;
  detection: number;
}

export interface CaptureQuality {
  score: number;
  status: "good" | "fair" | "poor";
  factors: CaptureQualityFactors;
  issues: string[];
  recaptureRecommended: boolean;
}

export const EMPTY_IMAGE_QUALITY: ImageQualityMetrics = {
  meanLuminance: 0,
  darkFraction: 1,
  clippedFraction: 0,
  sharpness: 0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

function angularDifference(a: number, b: number): number {
  const difference = Math.abs(normalizeAzimuth(a) - normalizeAzimuth(b));
  return Math.min(difference, 360 - difference);
}

/** Higher values are better: 1 at `good`, 0 at `bad`, linear between. */
function factorBetween(value: number, bad: number, good: number): number {
  if (good === bad) return 0;
  return clamp01((value - bad) / (good - bad));
}

/** Lower values are better: 1 at `good`, 0 at `bad`, linear between. */
function penaltyBetween(value: number, good: number, bad: number): number {
  if (good === bad) return 0;
  return clamp01((bad - value) / (bad - good));
}

/**
 * Measures exposure and sharpness from RGBA pixels.
 *
 * Sharpness is the mean absolute Laplacian over the interior of the image.
 * The caller should use a small image (the scanner analyses 240×135), which
 * keeps the result comparable across captures and cheap to compute.
 */
export function measureImageQuality(
  pixels: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): ImageQualityMetrics {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    pixels.length < width * height * 4
  ) {
    return { ...EMPTY_IMAGE_QUALITY };
  }

  const pixelCount = width * height;
  const luma = new Uint8Array(pixelCount);

  let lumaSum = 0;
  let darkPixels = 0;
  let clippedPixels = 0;

  for (let i = 0; i < pixelCount; i++) {
    const offset = i * 4;
    const r = pixels[offset];
    const g = pixels[offset + 1];
    const b = pixels[offset + 2];

    const value = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    luma[i] = value;
    lumaSum += value;

    if (value < 16) darkPixels++;
    if (value > 240) clippedPixels++;
  }

  let laplacianSum = 0;
  let laplacianCount = 0;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;
      const laplacian =
        4 * luma[index] -
        luma[index - 1] -
        luma[index + 1] -
        luma[index - width] -
        luma[index + width];

      laplacianSum += Math.abs(laplacian);
      laplacianCount++;
    }
  }

  return {
    meanLuminance: Math.round((lumaSum / pixelCount) * 100) / 100,
    darkFraction: Math.round((darkPixels / pixelCount) * 1000) / 1000,
    clippedFraction:
      Math.round((clippedPixels / pixelCount) * 1000) / 1000,
    sharpness:
      laplacianCount > 0
        ? Math.round((laplacianSum / laplacianCount) * 100) / 100
        : 0,
  };
}

/**
 * Summarises the recent orientation samples for one capture.
 *
 * Returns null when there are fewer than two samples in the window, because
 * a single reading cannot demonstrate stability.
 */
export function analyzeMotion(
  samples: MotionSample[],
  nowMs: number,
  windowMs: number = MOTION_WINDOW_MS,
): MotionMetrics | null {
  const window = samples.filter(
    (sample) =>
      Number.isFinite(sample.timeMs) &&
      sample.timeMs <= nowMs &&
      nowMs - sample.timeMs <= windowMs,
  );

  if (window.length < 2) {
    return null;
  }

  const referenceHeading = window[window.length - 1].heading;

  let headingDeviationDegrees = 0;
  let headingRateDegPerSec = 0;
  let maxHeadingRate = 0;

  for (let i = 0; i < window.length; i++) {
    headingDeviationDegrees = Math.max(
      headingDeviationDegrees,
      angularDifference(window[i].heading, referenceHeading),
    );

    if (i > 0) {
      const previous = window[i - 1];
      const current = window[i];
      const elapsed = current.timeMs - previous.timeMs;

      if (elapsed > 0) {
        maxHeadingRate = Math.max(
          maxHeadingRate,
          angularDifference(previous.heading, current.heading) /
            (elapsed / 1000),
        );
      }
    }
  }

  headingRateDegPerSec = maxHeadingRate;

  function range(values: (number | null)[]): number | null {
    const finite = values.filter(
      (value): value is number => value !== null && Number.isFinite(value),
    );

    if (finite.length < 2) return null;

    return Math.max(...finite) - Math.min(...finite);
  }

  return {
    sampleCount: window.length,
    windowMs,
    headingDeviationDegrees:
      Math.round(headingDeviationDegrees * 10) / 10,
    headingRateDegPerSec: Math.round(headingRateDegPerSec * 10) / 10,
    pitchRangeDegrees: range(window.map((sample) => sample.pitch)),
    rollRangeDegrees: range(window.map((sample) => sample.roll)),
  };
}

/**
 * Estimates how far the camera is from pointing at the horizon.
 *
 * Upright portrait (pitch ≈ +90° or −90°) and upright landscape
 * (pitch ≈ 0° with a rolled device) both count as usable; a phone lying flat
 * does not.
 */
function orientationErrorDegrees(
  orientation: CaptureOrientation,
): number | null {
  const { pitch, roll } = orientation;

  if (pitch === null || !Number.isFinite(pitch)) {
    return null;
  }

  const portraitError = Math.min(
    Math.abs(pitch - 90),
    Math.abs(pitch + 90),
  );

  const landscapeError =
    roll !== null &&
    Number.isFinite(roll) &&
    Math.abs(roll) >= 45
      ? Math.min(Math.abs(pitch), Math.abs(pitch - 180))
      : Number.POSITIVE_INFINITY;

  return Math.min(portraitError, landscapeError);
}

function headingStabilityFactor(
  motion: MotionMetrics | null,
  issues: string[],
): number {
  if (motion === null) {
    issues.push(
      "Not enough motion history to confirm a stable heading; hold steady for a moment before capturing.",
    );
    return 0.5;
  }

  const deviationFactor = penaltyBetween(
    motion.headingDeviationDegrees,
    HEADING_DEVIATION_GOOD,
    HEADING_DEVIATION_BAD,
  );
  const rateFactor = penaltyBetween(
    motion.headingRateDegPerSec,
    HEADING_RATE_GOOD,
    HEADING_RATE_BAD,
  );

  const tiltRange =
    motion.pitchRangeDegrees === null && motion.rollRangeDegrees === null
      ? null
      : Math.max(
          motion.pitchRangeDegrees ?? 0,
          motion.rollRangeDegrees ?? 0,
        );

  const tiltFactor =
    tiltRange === null
      ? 1
      : penaltyBetween(tiltRange, TILT_RANGE_GOOD, TILT_RANGE_BAD);

  if (motion.headingDeviationDegrees > HEADING_DEVIATION_GOOD * 2) {
    issues.push("Compass heading moved while capturing.");
  }
  if (motion.headingRateDegPerSec > HEADING_RATE_GOOD * 3.5) {
    issues.push("Device rotated while capturing.");
  }
  if (tiltRange !== null && tiltRange > TILT_RANGE_GOOD * 2.5) {
    issues.push("Device tilted while capturing.");
  }

  return Math.min(deviationFactor, rateFactor, tiltFactor);
}

function orientationFactor(
  orientation: CaptureOrientation,
  issues: string[],
): number {
  const error = orientationErrorDegrees(orientation);

  if (error === null) {
    issues.push(
      "Device tilt is unavailable; hold the phone upright and try again.",
    );
    return 0.5;
  }

  const factor = penaltyBetween(
    error,
    ORIENTATION_GOOD_DEGREES,
    ORIENTATION_BAD_DEGREES,
  );

  if (factor < 0.6) {
    issues.push(
      "Hold the phone upright so the camera faces the horizon rather than the ground or sky.",
    );
  }

  return factor;
}

function exposureFactor(
  image: ImageQualityMetrics,
  issues: string[],
): number {
  const darkFactor = factorBetween(
    image.meanLuminance,
    DARK_LUMINANCE_BAD,
    DARK_LUMINANCE_GOOD,
  );
  const clippedFactor = penaltyBetween(
    image.clippedFraction,
    CLIPPED_FRACTION_GOOD,
    CLIPPED_FRACTION_BAD,
  );

  if (darkFactor < 0.6) {
    issues.push(
      "The image is very dark; the skyline may be hard to detect.",
    );
  }
  if (clippedFactor < 0.6) {
    issues.push(
      "The image is overexposed; bright areas may hide the skyline.",
    );
  }

  return Math.min(darkFactor, clippedFactor);
}

function sharpnessFactor(
  image: ImageQualityMetrics,
  issues: string[],
): number {
  const factor = factorBetween(
    image.sharpness,
    SHARPNESS_BAD,
    SHARPNESS_GOOD,
  );

  if (factor < 0.6) {
    issues.push(
      "The image looks soft or blurry; hold still and recapture this direction.",
    );
  }

  return factor;
}

function detectionFactor(
  detection: DetectionQualityInput,
  issues: string[],
): number {
  if (detection.outcome === "failed") {
    issues.push(
      "Skyline detection failed for this image; recapture this direction.",
    );
    return 0;
  }

  const confidence = clamp01(detection.confidencePercent / 100);
  const methodFactor =
    detection.method === "on-device-heuristic" ? 0.9 : 1;

  if (detection.outcome === "uncertain") {
    issues.push(
      "Skyline detection was uncertain for this image; recapture or verify it manually.",
    );

    return clamp01((0.3 + 0.3 * confidence) * methodFactor);
  }

  return clamp01((0.6 + 0.4 * confidence) * methodFactor);
}

/**
 * Combines capture conditions and detection confidence into a 0–100 score.
 *
 * Weights: detection 35%, heading stability 20%, sharpness 20%,
 * exposure 15%, orientation 10%.
 */
export function evaluateCaptureQuality(
  input: CaptureQualityInput,
): CaptureQuality {
  const issues: string[] = [];

  const factors: CaptureQualityFactors = {
    headingStability: headingStabilityFactor(input.motion, issues),
    orientation: orientationFactor(input.orientation, issues),
    exposure: exposureFactor(input.image, issues),
    sharpness: sharpnessFactor(input.image, issues),
    detection: detectionFactor(input.detection, issues),
  };

  const weighted =
    factors.detection * 0.35 +
    factors.headingStability * 0.2 +
    factors.sharpness * 0.2 +
    factors.exposure * 0.15 +
    factors.orientation * 0.1;

  const detectionFailed = input.detection.outcome === "failed";
  const score = detectionFailed
    ? Math.min(40, Math.round(clamp01(weighted) * 100))
    : Math.round(clamp01(weighted) * 100);
  const status: CaptureQuality["status"] = detectionFailed
    ? "poor"
    : score >= 75
      ? "good"
      : score >= 50
        ? "fair"
        : "poor";

  return {
    score,
    status,
    factors,
    issues,
    recaptureRecommended: status === "poor",
  };
}
