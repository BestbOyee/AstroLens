/**
 * Camera and sensor calibration for the horizon scanner.
 *
 * The image detectors locate a skyline in image coordinates. Turning that row
 * into a physical horizon altitude needs two device-specific quantities:
 *
 * 1. the vertical field of view of the captured 16:9 frame (intrinsics), and
 * 2. the offset between the device-orientation pitch reading and the true
 *    elevation of the camera's optical axis (sensor/extrinsics bias).
 *
 * Both are measured with the same two-reference procedure: the observer holds
 * the true horizon on a known overlay row and the app records the camera pitch
 * reported by the orientation sensor. A third reference row verifies the fit.
 *
 * The projection is the standard pinhole model, so rows are converted with a
 * tangent, not a linear angle-per-pixel scale. The capture is assumed to be a
 * centred 16:9 crop of the camera image; the calibration measures that crop.
 */

import type {
  SkylineBoundaryPoint,
  SkylineOutcome,
} from "@/lib/skylineDetection";

export const CAMERA_CALIBRATION_VERSION = 1 as const;
export const CAPTURE_ASPECT_RATIO = 16 / 9;

/** Overlay rows used by the guided calibration, percent from the image top. */
export const CALIBRATION_CENTER_ROW_PERCENT = 50;
export const CALIBRATION_UPPER_ROW_PERCENT = 20;
export const CALIBRATION_LOWER_ROW_PERCENT = 80;

export const MIN_VERTICAL_FOV_DEGREES = 10;
export const MAX_VERTICAL_FOV_DEGREES = 120;
export const MAX_PITCH_OFFSET_DEGREES = 20;
export const MAX_VERIFICATION_ERROR_DEGREES = 8;
export const MIN_REFERENCE_TILT_DEGREES = 2;

const DEGREES_TO_RADIANS = Math.PI / 180;
const RADIANS_TO_DEGREES = 180 / Math.PI;

/**
 * Tangent-plane offset at the upper reference row, i.e.
 * `2 * (rowPercent / 100 - 0.5)`. Negative because the row is above centre.
 */
const UPPER_ROW_TANGENT = 2 * (CALIBRATION_UPPER_ROW_PERCENT / 100 - 0.5);

/** Positive because the verification row is below centre. */
const LOWER_ROW_TANGENT = 2 * (CALIBRATION_LOWER_ROW_PERCENT / 100 - 0.5);

export interface CameraCalibration {
  version: typeof CAMERA_CALIBRATION_VERSION;
  /** Vertical FOV of the 16:9 capture frame, degrees. */
  verticalFovDegrees: number;
  /** Added to the pitch reading: true pitch = reading + offset, degrees. */
  pitchOffsetDegrees: number;
  /** Difference between the predicted and measured verification reference. */
  verificationErrorDegrees: number | null;
  captureAspectRatio: number;
  source: "horizon-reference";
  calibratedAt: string;
}

export type CameraCalibrationErrorCode =
  | "missing-reading"
  | "not-enough-tilt"
  | "fov-out-of-range"
  | "pitch-offset-out-of-range"
  | "verification-failed";

export type ComputeCameraCalibrationInput = {
  centerPitchDegrees: number;
  upperPitchDegrees: number;
  lowerPitchDegrees?: number | null;
  now?: Date;
};

export type CameraCalibrationResult =
  | { ok: true; calibration: CameraCalibration }
  | { ok: false; code: CameraCalibrationErrorCode; reason: string };

export interface CalibratedAltitudeInput {
  outcome: SkylineOutcome;
  skylineYPercent: number;
  boundaryProfile?: readonly SkylineBoundaryPoint[];
  /** Raw camera pitch at capture, before the calibration offset. */
  cameraPitchReadingDegrees: number | null;
  /** Device roll (gamma) at capture, degrees. */
  rollDegrees?: number | null;
  calibration: CameraCalibration | null;
}

export interface CalibratedSkylineAltitude {
  /** Physical angular height of the detected skyline, degrees. */
  altitudeDegrees: number;
  /** Altitude clamped to 0–90° for use in a horizon profile. */
  obstructionAltitudeDegrees: number;
  /** Estimated uncertainty, degrees. Not a statistical confidence interval. */
  uncertaintyDegrees: number;
  verticalFovDegrees: number;
  /** Optical-axis elevation after applying the calibration offset. */
  cameraPitchDegrees: number;
  calibratedAt: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Elevation of the rear camera's optical axis from device orientation.
 *
 * The rear camera looks along the device's −z axis. Rotating the device frame
 * (Z-X'-Y'' Euler angles alpha/beta/gamma) into the world frame gives the
 * optical axis an upward component of `−cos(beta) · cos(gamma)`, so the
 * elevation depends only on beta and gamma. This is valid in portrait and
 * landscape and does not need the compass heading.
 *
 * Returns null when a reading is missing or outside the orientation ranges.
 */
export function cameraPitchFromDeviceOrientation(
  betaDegrees: number | null,
  gammaDegrees: number | null,
): number | null {
  if (
    !isFiniteNumber(betaDegrees) ||
    !isFiniteNumber(gammaDegrees) ||
    Math.abs(betaDegrees) > 180 ||
    Math.abs(gammaDegrees) > 90
  ) {
    return null;
  }

  const upwardComponent =
    -Math.cos(betaDegrees * DEGREES_TO_RADIANS) *
    Math.cos(gammaDegrees * DEGREES_TO_RADIANS);

  return Math.asin(clamp(upwardComponent, -1, 1)) * RADIANS_TO_DEGREES;
}

/**
 * Converts an image row to a physical altitude using a pinhole projection.
 *
 * `skylineYPercent` is measured from the top of the captured frame, so 50 is
 * the optical axis. The angle below the axis is `atan(2·v·tan(fov/2))`; it is
 * subtracted from the camera pitch. The result is clamped to −90…90°.
 *
 * Returns null for invalid input rather than inventing an angle.
 */
export function skylineAltitudeDegrees(
  skylineYPercent: number,
  verticalFovDegrees: number,
  cameraPitchDegrees: number,
): number | null {
  if (
    !isFiniteNumber(skylineYPercent) ||
    skylineYPercent < 0 ||
    skylineYPercent > 100 ||
    !isFiniteNumber(verticalFovDegrees) ||
    verticalFovDegrees < MIN_VERTICAL_FOV_DEGREES ||
    verticalFovDegrees > MAX_VERTICAL_FOV_DEGREES ||
    !isFiniteNumber(cameraPitchDegrees) ||
    cameraPitchDegrees < -90 ||
    cameraPitchDegrees > 90
  ) {
    return null;
  }

  const verticalOffset =
    2 *
    (skylineYPercent / 100 - 0.5) *
    Math.tan((verticalFovDegrees * DEGREES_TO_RADIANS) / 2);

  const altitude =
    cameraPitchDegrees -
    Math.atan(verticalOffset) * RADIANS_TO_DEGREES;

  return clamp(altitude, -90, 90);
}

/**
 * Solves the camera calibration from horizon references.
 *
 * - The horizon on the centre row means the true optical-axis elevation is 0,
 *   so the sensor pitch offset is the negative of that reading.
 * - The horizon on the upper row gives the angle between centre and that row,
 *   which yields the vertical field of view.
 * - The lower row is a verification reference: with the fitted model, the
 *   sensor should read `centre + (centre − upper)` there.
 */
export function computeCameraCalibration(
  input: ComputeCameraCalibrationInput,
): CameraCalibrationResult {
  const { centerPitchDegrees, upperPitchDegrees } = input;

  if (
    !isFiniteNumber(centerPitchDegrees) ||
    !isFiniteNumber(upperPitchDegrees) ||
    centerPitchDegrees < -90 ||
    centerPitchDegrees > 90 ||
    upperPitchDegrees < -90 ||
    upperPitchDegrees > 90
  ) {
    return {
      ok: false,
      code: "missing-reading",
      reason:
        "A camera pitch reading is missing or implausible. Wait for the tilt sensor and try again.",
    };
  }

  // With the horizon on the upper row the camera is pitched down, so this is
  // positive for a sensible calibration.
  const referenceTilt = centerPitchDegrees - upperPitchDegrees;

  if (referenceTilt < MIN_REFERENCE_TILT_DEGREES) {
    return {
      ok: false,
      code: "not-enough-tilt",
      reason:
        "The phone barely changed pitch between the centre and upper references. Tilt it farther so the horizon moves from the centre line to the upper line.",
    };
  }

  const tangent = Math.tan(referenceTilt * DEGREES_TO_RADIANS) /
    Math.abs(UPPER_ROW_TANGENT);
  const verticalFovDegrees =
    2 * Math.atan(tangent) * RADIANS_TO_DEGREES;

  if (
    verticalFovDegrees < MIN_VERTICAL_FOV_DEGREES ||
    verticalFovDegrees > MAX_VERTICAL_FOV_DEGREES
  ) {
    return {
      ok: false,
      code: "fov-out-of-range",
      reason:
        "Those readings imply an implausible camera field of view. Keep the horizon exactly on each line and try again.",
    };
  }

  const pitchOffsetDegrees = -centerPitchDegrees;

  if (Math.abs(pitchOffsetDegrees) > MAX_PITCH_OFFSET_DEGREES) {
    return {
      ok: false,
      code: "pitch-offset-out-of-range",
      reason:
        "The device tilt sensor disagrees with the horizon by more than 20°. Hold the phone normally with the horizon centred and retry.",
    };
  }

  let verificationErrorDegrees: number | null = null;

  if (input.lowerPitchDegrees !== undefined && input.lowerPitchDegrees !== null) {
    if (
      !isFiniteNumber(input.lowerPitchDegrees) ||
      input.lowerPitchDegrees < -90 ||
      input.lowerPitchDegrees > 90
    ) {
      return {
        ok: false,
        code: "missing-reading",
        reason:
          "The verification pitch reading is missing or implausible. Wait for the tilt sensor and try again.",
      };
    }

    // The fitted model predicts the sensor reading at the verification row.
    const predictedLowerPitch =
      Math.atan(LOWER_ROW_TANGENT * tangent) * RADIANS_TO_DEGREES -
      pitchOffsetDegrees;
    const error = Math.abs(
      input.lowerPitchDegrees - predictedLowerPitch,
    );

    if (error > MAX_VERIFICATION_ERROR_DEGREES) {
      return {
        ok: false,
        code: "verification-failed",
        reason: `The lower reference missed the fitted prediction by ${error.toFixed(
          1,
        )}°. Keep the horizon exactly on the lower line and retry the verification.`,
      };
    }

    verificationErrorDegrees = round(error, 1);
  }

  return {
    ok: true,
    calibration: {
      version: CAMERA_CALIBRATION_VERSION,
      verticalFovDegrees: round(verticalFovDegrees, 1),
      pitchOffsetDegrees: round(pitchOffsetDegrees, 1),
      verificationErrorDegrees,
      captureAspectRatio: CAPTURE_ASPECT_RATIO,
      source: "horizon-reference",
      calibratedAt: (input.now ?? new Date()).toISOString(),
    },
  };
}

function usableCalibration(
  calibration: CameraCalibration | null,
): calibration is CameraCalibration {
  return (
    calibration !== null &&
    calibration.version === CAMERA_CALIBRATION_VERSION &&
    isFiniteNumber(calibration.verticalFovDegrees) &&
    calibration.verticalFovDegrees >= MIN_VERTICAL_FOV_DEGREES &&
    calibration.verticalFovDegrees <= MAX_VERTICAL_FOV_DEGREES &&
    isFiniteNumber(calibration.pitchOffsetDegrees) &&
    Math.abs(calibration.pitchOffsetDegrees) <= MAX_PITCH_OFFSET_DEGREES
  );
}

function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return 0;

  const index = clamp(
    Math.round((sorted.length - 1) * fraction),
    0,
    sorted.length - 1,
  );

  return sorted[index];
}

/**
 * How much the detected boundary varies across the frame, in degrees.
 * Half of the p25–p75 angular range is used as an uncertainty term.
 */
function boundarySpreadDegrees(
  profile: readonly SkylineBoundaryPoint[] | undefined,
  verticalFovDegrees: number,
  cameraPitchDegrees: number,
): number {
  if (!profile || profile.length < 8) return 0;

  const rows = profile
    .map((point) => point.yPercent)
    .filter((value) => isFiniteNumber(value) && value >= 0 && value <= 100)
    .sort((a, b) => a - b);

  if (rows.length < 8) return 0;

  const low = skylineAltitudeDegrees(
    percentile(rows, 0.25),
    verticalFovDegrees,
    cameraPitchDegrees,
  );
  const high = skylineAltitudeDegrees(
    percentile(rows, 0.75),
    verticalFovDegrees,
    cameraPitchDegrees,
  );

  if (low === null || high === null) return 0;

  return Math.abs(high - low) / 2;
}

/**
 * Converts a detected skyline row into a physical horizon altitude.
 *
 * Returns null for open sky, failed detection, missing calibration, or missing
 * camera attitude. Uncertain detections keep their altitude but gain a larger
 * uncertainty term.
 */
export function calibratedSkylineAltitude(
  input: CalibratedAltitudeInput,
): CalibratedSkylineAltitude | null {
  if (input.outcome !== "detected" && input.outcome !== "uncertain") {
    return null;
  }

  if (!usableCalibration(input.calibration)) return null;

  if (
    !isFiniteNumber(input.cameraPitchReadingDegrees) ||
    input.cameraPitchReadingDegrees < -90 ||
    input.cameraPitchReadingDegrees > 90
  ) {
    return null;
  }

  const cameraPitchDegrees =
    input.cameraPitchReadingDegrees +
    input.calibration.pitchOffsetDegrees;

  if (cameraPitchDegrees < -90 || cameraPitchDegrees > 90) {
    return null;
  }

  const altitudeDegrees = skylineAltitudeDegrees(
    input.skylineYPercent,
    input.calibration.verticalFovDegrees,
    cameraPitchDegrees,
  );

  if (altitudeDegrees === null) return null;

  const spread = boundarySpreadDegrees(
    input.boundaryProfile,
    input.calibration.verticalFovDegrees,
    cameraPitchDegrees,
  );

  const verificationError =
    input.calibration.verificationErrorDegrees === null
      ? 2.5
      : Math.max(0.5, input.calibration.verificationErrorDegrees * 0.5);

  const roll = isFiniteNumber(input.rollDegrees)
    ? Math.min(4, Math.abs(input.rollDegrees) * 0.2)
    : 1;

  const uncertainPenalty = input.outcome === "uncertain" ? 3 : 0;

  const uncertaintyDegrees = round(
    clamp(
      Math.hypot(
        1.5,
        verificationError,
        spread,
        roll,
        uncertainPenalty,
      ),
      0.5,
      25,
    ),
    1,
  );

  return {
    altitudeDegrees: round(altitudeDegrees, 1),
    obstructionAltitudeDegrees: round(
      clamp(altitudeDegrees, 0, 90),
      1,
    ),
    uncertaintyDegrees,
    verticalFovDegrees: input.calibration.verticalFovDegrees,
    cameraPitchDegrees: round(cameraPitchDegrees, 1),
    calibratedAt: input.calibration.calibratedAt,
  };
}

/**
 * Validates a calibration read from storage. Unknown versions, implausible
 * fields, and a changed capture aspect ratio are rejected rather than trusted.
 */
export function parseCameraCalibration(
  raw: string | null,
): CameraCalibration | null {
  if (!raw) return null;

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null) return null;

  const value = parsed as Record<string, unknown>;

  if (value.version !== CAMERA_CALIBRATION_VERSION) return null;
  if (value.source !== "horizon-reference") return null;

  if (
    !isFiniteNumber(value.captureAspectRatio) ||
    Math.abs(value.captureAspectRatio - CAPTURE_ASPECT_RATIO) > 0.001
  ) {
    return null;
  }

  if (
    !isFiniteNumber(value.verticalFovDegrees) ||
    value.verticalFovDegrees < MIN_VERTICAL_FOV_DEGREES ||
    value.verticalFovDegrees > MAX_VERTICAL_FOV_DEGREES
  ) {
    return null;
  }

  if (
    !isFiniteNumber(value.pitchOffsetDegrees) ||
    Math.abs(value.pitchOffsetDegrees) > MAX_PITCH_OFFSET_DEGREES
  ) {
    return null;
  }

  if (
    value.verificationErrorDegrees !== null &&
    (!isFiniteNumber(value.verificationErrorDegrees) ||
      value.verificationErrorDegrees < 0 ||
      value.verificationErrorDegrees > MAX_VERIFICATION_ERROR_DEGREES)
  ) {
    return null;
  }

  if (
    typeof value.calibratedAt !== "string" ||
    Number.isNaN(Date.parse(value.calibratedAt))
  ) {
    return null;
  }

  return {
    version: CAMERA_CALIBRATION_VERSION,
    verticalFovDegrees: value.verticalFovDegrees,
    pitchOffsetDegrees: value.pitchOffsetDegrees,
    verificationErrorDegrees:
      value.verificationErrorDegrees as number | null,
    captureAspectRatio: value.captureAspectRatio,
    source: "horizon-reference",
    calibratedAt: value.calibratedAt,
  };
}
