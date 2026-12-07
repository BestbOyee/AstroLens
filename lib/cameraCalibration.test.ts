import { describe, expect, it } from "vitest";

import {
  CALIBRATION_CENTER_ROW_PERCENT,
  CALIBRATION_LOWER_ROW_PERCENT,
  CALIBRATION_UPPER_ROW_PERCENT,
  CAMERA_CALIBRATION_VERSION,
  CAPTURE_ASPECT_RATIO,
  MAX_PITCH_OFFSET_DEGREES,
  MAX_VERIFICATION_ERROR_DEGREES,
  calibratedSkylineAltitude,
  cameraPitchFromDeviceOrientation,
  computeCameraCalibration,
  parseCameraCalibration,
  skylineAltitudeDegrees,
  type CameraCalibration,
} from "@/lib/cameraCalibration";

const DEGREES_TO_RADIANS = Math.PI / 180;
const RADIANS_TO_DEGREES = 180 / Math.PI;

function radians(degrees: number): number {
  return degrees * DEGREES_TO_RADIANS;
}

function calibration(
  overrides: Partial<CameraCalibration> = {},
): CameraCalibration {
  return {
    version: CAMERA_CALIBRATION_VERSION,
    verticalFovDegrees: 50,
    pitchOffsetDegrees: 0,
    verificationErrorDegrees: 0.5,
    captureAspectRatio: CAPTURE_ASPECT_RATIO,
    source: "horizon-reference",
    calibratedAt: "2026-12-07T12:00:00.000Z",
    ...overrides,
  };
}

/**
 * Simulates the three horizon references for a camera whose true vertical FOV
 * is `fov` and whose pitch sensor reads `bias` degrees too high.
 */
function readingsFor(fovDegrees: number, biasDegrees: number) {
  const tangent = Math.tan(radians(fovDegrees) / 2);

  return {
    center: -biasDegrees,
    upper:
      Math.atan(-0.6 * tangent) * RADIANS_TO_DEGREES - biasDegrees,
    lower:
      Math.atan(0.6 * tangent) * RADIANS_TO_DEGREES - biasDegrees,
  };
}

describe("cameraPitchFromDeviceOrientation", () => {
  it("reads a horizontal camera when the phone is upright", () => {
    expect(
      cameraPitchFromDeviceOrientation(90, 0),
    ).toBeCloseTo(0, 6);
  });

  it("reads downward tilt as negative elevation", () => {
    expect(
      cameraPitchFromDeviceOrientation(60, 0),
    ).toBeCloseTo(-30, 6);
    expect(
      cameraPitchFromDeviceOrientation(0, 0),
    ).toBeCloseTo(-90, 6);
  });

  it("reads upward tilt and landscape orientation", () => {
    expect(
      cameraPitchFromDeviceOrientation(120, 0),
    ).toBeCloseTo(30, 6);
    expect(
      cameraPitchFromDeviceOrientation(0, 90),
    ).toBeCloseTo(0, 6);
    expect(
      cameraPitchFromDeviceOrientation(180, 0),
    ).toBeCloseTo(90, 6);
  });

  it("rejects missing or out-of-range readings", () => {
    expect(cameraPitchFromDeviceOrientation(null, 0)).toBeNull();
    expect(cameraPitchFromDeviceOrientation(90, null)).toBeNull();
    expect(cameraPitchFromDeviceOrientation(200, 0)).toBeNull();
    expect(cameraPitchFromDeviceOrientation(90, 100)).toBeNull();
  });
});

describe("skylineAltitudeDegrees", () => {
  it("treats the centre row as the optical-axis elevation", () => {
    expect(skylineAltitudeDegrees(50, 60, 0)).toBeCloseTo(0, 6);
    expect(skylineAltitudeDegrees(50, 60, 12)).toBeCloseTo(12, 6);
  });

  it("uses a tangent projection rather than equal degrees per row", () => {
    expect(skylineAltitudeDegrees(100, 60, 0)).toBeCloseTo(-30, 6);
    expect(skylineAltitudeDegrees(0, 60, 0)).toBeCloseTo(30, 6);

    // A linear model would give -15° at three quarters down; the pinhole
    // projection gives atan(0.5 * tan(30°)).
    expect(skylineAltitudeDegrees(75, 60, 0)).toBeCloseTo(
      -Math.atan(0.5 * Math.tan(radians(30))) * RADIANS_TO_DEGREES,
      6,
    );
  });

  it("returns null for invalid input", () => {
    expect(skylineAltitudeDegrees(Number.NaN, 60, 0)).toBeNull();
    expect(skylineAltitudeDegrees(-1, 60, 0)).toBeNull();
    expect(skylineAltitudeDegrees(50, 5, 0)).toBeNull();
    expect(skylineAltitudeDegrees(50, 60, 100)).toBeNull();
  });
});

describe("computeCameraCalibration", () => {
  it("recovers the vertical FOV and pitch offset from horizon references", () => {
    const readings = readingsFor(50, 2);
    const result = computeCameraCalibration({
      centerPitchDegrees: readings.center,
      upperPitchDegrees: readings.upper,
      lowerPitchDegrees: readings.lower,
      now: new Date("2026-12-07T12:00:00.000Z"),
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.calibration.verticalFovDegrees).toBeCloseTo(50, 1);
    expect(result.calibration.pitchOffsetDegrees).toBeCloseTo(2, 1);
    expect(result.calibration.verificationErrorDegrees).not.toBeNull();
    expect(
      result.calibration.verificationErrorDegrees ?? 99,
    ).toBeLessThanOrEqual(0.2);
    expect(result.calibration.calibratedAt).toBe(
      "2026-12-07T12:00:00.000Z",
    );
    expect(CALIBRATION_CENTER_ROW_PERCENT).toBe(50);
    expect(CALIBRATION_UPPER_ROW_PERCENT).toBe(20);
    expect(CALIBRATION_LOWER_ROW_PERCENT).toBe(80);
  });

  it("rejects a calibration without enough tilt", () => {
    const result = computeCameraCalibration({
      centerPitchDegrees: 0,
      upperPitchDegrees: -1,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("not-enough-tilt");
  });

  it("rejects an implausible field of view", () => {
    const tooWide = computeCameraCalibration({
      centerPitchDegrees: 0,
      upperPitchDegrees: -50,
    });
    const tooNarrow = computeCameraCalibration({
      centerPitchDegrees: 0,
      upperPitchDegrees: -2.5,
    });

    expect(tooWide.ok).toBe(false);
    expect(tooNarrow.ok).toBe(false);
    if (tooWide.ok || tooNarrow.ok) return;
    expect(tooWide.code).toBe("fov-out-of-range");
    expect(tooNarrow.code).toBe("fov-out-of-range");
  });

  it("rejects an implausible sensor pitch offset", () => {
    const result = computeCameraCalibration({
      centerPitchDegrees: -(MAX_PITCH_OFFSET_DEGREES + 5),
      upperPitchDegrees: -(MAX_PITCH_OFFSET_DEGREES + 5) - 15.64,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("pitch-offset-out-of-range");
  });

  it("rejects a verification reference that misses the fit", () => {
    const readings = readingsFor(50, 0);
    const result = computeCameraCalibration({
      centerPitchDegrees: readings.center,
      upperPitchDegrees: readings.upper,
      lowerPitchDegrees:
        readings.lower + MAX_VERIFICATION_ERROR_DEGREES + 1,
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("verification-failed");
  });
});

describe("calibratedSkylineAltitude", () => {
  it("applies the calibration offset and pinhole projection", () => {
    const result = calibratedSkylineAltitude({
      outcome: "detected",
      skylineYPercent: 55,
      cameraPitchReadingDegrees: 8,
      rollDegrees: 0,
      calibration: calibration({ verticalFovDegrees: 50, pitchOffsetDegrees: 2 }),
      boundaryProfile: [],
    });

    expect(result).not.toBeNull();
    if (!result) return;

    expect(result.cameraPitchDegrees).toBeCloseTo(10, 1);
    expect(result.verticalFovDegrees).toBe(50);
    expect(result.altitudeDegrees).toBeCloseTo(
      10 - Math.atan(0.1 * Math.tan(radians(25))) * RADIANS_TO_DEGREES,
      1,
    );
    expect(result.uncertaintyDegrees).toBeGreaterThan(0);
  });

  it("clamps the horizon-profile value to 0–90°", () => {
    const result = calibratedSkylineAltitude({
      outcome: "detected",
      skylineYPercent: 100,
      cameraPitchReadingDegrees: -20,
      calibration: calibration({ verticalFovDegrees: 60, pitchOffsetDegrees: 2 }),
    });

    expect(result).not.toBeNull();
    expect(result?.altitudeDegrees ?? 0).toBeLessThan(0);
    expect(result?.obstructionAltitudeDegrees).toBe(0);
  });

  it("returns null for unusable outcomes and missing inputs", () => {
    const base = {
      skylineYPercent: 60,
      cameraPitchReadingDegrees: 0,
      calibration: calibration(),
    };

    expect(
      calibratedSkylineAltitude({ ...base, outcome: "open-sky" }),
    ).toBeNull();
    expect(
      calibratedSkylineAltitude({ ...base, outcome: "failed" }),
    ).toBeNull();
    expect(
      calibratedSkylineAltitude({
        ...base,
        outcome: "detected",
        calibration: null,
      }),
    ).toBeNull();
    expect(
      calibratedSkylineAltitude({
        ...base,
        outcome: "detected",
        cameraPitchReadingDegrees: null,
      }),
    ).toBeNull();
    expect(
      calibratedSkylineAltitude({
        ...base,
        outcome: "detected",
        calibration: calibration({ verticalFovDegrees: 5 }),
      }),
    ).toBeNull();
  });

  it("widens uncertainty for uncertain detections and boundary spread", () => {
    const input = {
      skylineYPercent: 55,
      cameraPitchReadingDegrees: 8,
      rollDegrees: 0,
      calibration: calibration({ verticalFovDegrees: 50, pitchOffsetDegrees: 2 }),
    };

    const detected = calibratedSkylineAltitude({
      ...input,
      outcome: "detected",
    });
    const uncertain = calibratedSkylineAltitude({
      ...input,
      outcome: "uncertain",
    });
    const spread = calibratedSkylineAltitude({
      ...input,
      outcome: "detected",
      boundaryProfile: [
        { xPercent: 10, yPercent: 20 },
        { xPercent: 20, yPercent: 35 },
        { xPercent: 30, yPercent: 40 },
        { xPercent: 40, yPercent: 45 },
        { xPercent: 50, yPercent: 55 },
        { xPercent: 60, yPercent: 65 },
        { xPercent: 70, yPercent: 70 },
        { xPercent: 80, yPercent: 80 },
      ],
    });

    expect(uncertain?.uncertaintyDegrees ?? 0).toBeGreaterThan(
      detected?.uncertaintyDegrees ?? 0,
    );
    expect(spread?.uncertaintyDegrees ?? 0).toBeGreaterThan(
      detected?.uncertaintyDegrees ?? 0,
    );
  });
});

describe("parseCameraCalibration", () => {
  it("accepts a valid saved calibration", () => {
    const raw = JSON.stringify(calibration());

    expect(parseCameraCalibration(raw)).toEqual(calibration());
    expect(parseCameraCalibration(null)).toBeNull();
  });

  it("rejects malformed or implausible calibrations", () => {
    expect(parseCameraCalibration("not json")).toBeNull();
    expect(
      parseCameraCalibration(
        JSON.stringify({ ...calibration(), version: 99 }),
      ),
    ).toBeNull();
    expect(
      parseCameraCalibration(
        JSON.stringify({ ...calibration(), verticalFovDegrees: 500 }),
      ),
    ).toBeNull();
    expect(
      parseCameraCalibration(
        JSON.stringify({ ...calibration(), captureAspectRatio: 4 / 3 }),
      ),
    ).toBeNull();
    expect(
      parseCameraCalibration(
        JSON.stringify({ ...calibration(), calibratedAt: "not a date" }),
      ),
    ).toBeNull();
    expect(
      parseCameraCalibration(
        JSON.stringify({
          ...calibration(),
          verificationErrorDegrees:
            MAX_VERIFICATION_ERROR_DEGREES + 1,
        }),
      ),
    ).toBeNull();
    expect(
      parseCameraCalibration(
        JSON.stringify({ ...calibration(), pitchOffsetDegrees: 90 }),
      ),
    ).toBeNull();
  });
});
