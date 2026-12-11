import { describe, expect, it } from "vitest";

import {
  deviceHeading,
  headingCorrectionDegrees,
  normalizeScreenAngle,
  orientationQuaternion,
  orientationUpVector,
  orientationView,
  rotateAboutVertical,
  type DeviceOrientationReading,
} from "@/lib/deviceOrientation";
import {
  quaternionAngleDegrees,
  quaternionUpDirection,
  quaternionViewDirection,
} from "@/lib/skyOrientation";

const DEG = Math.PI / 180;

/**
 * W3C rotation matrix R = Rz(alpha)·Rx(beta)·Ry(gamma), written out from the
 * spec, as an independent reference for the transform under test.
 */
function w3cRotate(
  alpha: number,
  beta: number,
  gamma: number,
  v: { x: number; y: number; z: number },
) {
  const A = alpha * DEG;
  const B = beta * DEG;
  const C = gamma * DEG;
  const cA = Math.cos(A);
  const sA = Math.sin(A);
  const cB = Math.cos(B);
  const sB = Math.sin(B);
  const cC = Math.cos(C);
  const sC = Math.sin(C);
  const m = [
    [cA * cC - sA * sB * sC, -cB * sA, sC * cA + cC * sA * sB],
    [cC * sA + cA * sB * sC, cA * cB, -cA * cC * sB + sA * sC],
    [-cB * sC, sB, cB * cC],
  ];

  return {
    x: m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z,
    y: m[1][0] * v.x + m[1][1] * v.y + m[1][2] * v.z,
    z: m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z,
  };
}

/** Scene (east, up, south) → earth (east, north, up), for the reference check. */
function sceneToEarth(v: { x: number; y: number; z: number }) {
  return { x: v.x, y: -v.z, z: v.y };
}

function reading(
  alpha: number,
  beta: number,
  gamma: number,
  screenAngle = 0,
): DeviceOrientationReading {
  return { alpha, beta, gamma, screenAngle };
}

describe("orientationQuaternion", () => {
  it("matches the W3C rotation for the camera axis", () => {
    const cases = [
      [0, 0, 0],
      [0, 90, 0],
      [270, 90, 0],
      [180, 90, 0],
      [37, 64, -22],
      [123, 12, 48],
      [310, 145, 68],
    ];

    for (const [alpha, beta, gamma] of cases) {
      const quaternion = orientationQuaternion(reading(alpha, beta, gamma));
      expect(quaternion).not.toBeNull();

      const forward = sceneToEarth(
        quaternionViewDirection(quaternion!),
      );
      const expected = w3cRotate(alpha, beta, gamma, { x: 0, y: 0, z: -1 });

      expect(forward.x).toBeCloseTo(expected.x, 9);
      expect(forward.y).toBeCloseTo(expected.y, 9);
      expect(forward.z).toBeCloseTo(expected.z, 9);
    }
  });

  it("looks north when a phone is held upright and aimed north", () => {
    const view = orientationView(reading(0, 90, 0));

    expect(view?.yaw).toBeCloseTo(0, 8);
    expect(view?.pitch).toBeCloseTo(0, 8);
  });

  it("maps the four upright headings to the cardinal directions", () => {
    // alpha grows counter-clockwise about the vertical, so a clockwise turn
    // of the observer is a decreasing alpha.
    expect(orientationView(reading(0, 90, 0))?.yaw).toBeCloseTo(0, 8);
    expect(orientationView(reading(270, 90, 0))?.yaw).toBeCloseTo(90, 8);
    expect(orientationView(reading(180, 90, 0))?.yaw).toBeCloseTo(180, 8);
    expect(orientationView(reading(90, 90, 0))?.yaw).toBeCloseTo(270, 8);
  });

  it("looks at the nadir when the phone lies face up", () => {
    const view = orientationView(reading(0, 0, 0));

    expect(view?.pitch).toBeCloseTo(-90, 8);
  });

  it("looks at the zenith when the phone lies face down", () => {
    const view = orientationView(reading(0, 180, 0));

    expect(view?.pitch).toBeCloseTo(90, 8);
  });

  it("keeps the view direction but rolls the image with screen rotation", () => {
    const portrait = orientationQuaternion(reading(0, 90, 0));
    const landscape = orientationQuaternion(reading(0, 90, 0, 90));

    expect(
      quaternionAngleDegrees(portrait!, landscape!),
    ).toBeCloseTo(90, 6);

    const portraitUp = quaternionUpDirection(portrait!);
    const landscapeUp = quaternionUpDirection(landscape!);

    // In portrait the screen's up axis points at the zenith; rotating the
    // screen by 90° turns that axis east without moving the camera.
    expect(portraitUp.y).toBeCloseTo(1, 8);
    expect(landscapeUp.x).toBeCloseTo(1, 8);

    expect(orientationView(reading(0, 90, 0, 90))?.yaw).toBeCloseTo(0, 8);
    expect(orientationView(reading(0, 90, 0, 90))?.pitch).toBeCloseTo(0, 8);
  });

  it("treats a legacy −90 screen angle as 270", () => {
    const left = orientationQuaternion(reading(0, 90, 0, -90));
    const right = orientationQuaternion(reading(0, 90, 0, 270));

    expect(quaternionAngleDegrees(left!, right!)).toBeLessThan(1e-9);
  });

  it("returns null when an angle is missing or not finite", () => {
    expect(
      orientationQuaternion({ alpha: null, beta: 90, gamma: 0 }),
    ).toBeNull();
    expect(
      orientationQuaternion({ alpha: 0, beta: Number.NaN, gamma: 0 }),
    ).toBeNull();
    expect(orientationView(reading(0, 90, 0))).not.toBeNull();
  });

  it("falls back to zero roll when gamma is unavailable at gimbal lock", () => {
    const view = orientationView({ alpha: 0, beta: 90, gamma: null });

    expect(view?.yaw).toBeCloseTo(0, 8);
    expect(view?.pitch).toBeCloseTo(0, 8);
  });
});

describe("deviceHeading", () => {
  it("reads the aimed direction of an upright phone", () => {
    expect(deviceHeading(reading(0, 90, 0))).toBeCloseTo(0, 8);
    expect(deviceHeading(reading(270, 90, 0))).toBeCloseTo(90, 8);
    expect(deviceHeading(reading(180, 90, 0))).toBeCloseTo(180, 8);
    expect(deviceHeading(reading(90, 90, 0))).toBeCloseTo(270, 8);
  });

  it("uses the screen's up axis when the camera points straight down", () => {
    // Flat on a table, top edge north: the camera looks at the nadir but the
    // heading is still north.
    expect(deviceHeading(reading(0, 0, 0))).toBeCloseTo(0, 8);
  });

  it("falls back to the screen's up axis when the camera points at the zenith", () => {
    // Face down overhead with the top edge turned west: the camera axis is
    // vertical, so the screen up axis supplies the heading.
    expect(deviceHeading(reading(270, 180, 0))).toBeCloseTo(270, 8);
  });

  it("returns null for missing angles", () => {
    expect(
      deviceHeading({ alpha: 0, beta: null, gamma: 0 }),
    ).toBeNull();
  });
});

describe("headingCorrectionDegrees", () => {
  it("wraps around north instead of turning the long way", () => {
    expect(headingCorrectionDegrees(359, 1)).toBeCloseTo(2, 8);
    expect(headingCorrectionDegrees(1, 359)).toBeCloseTo(-2, 8);
    expect(headingCorrectionDegrees(350, 10)).toBeCloseTo(20, 8);
  });

  it("is zero when the sensor already agrees with the compass", () => {
    expect(headingCorrectionDegrees(87, 87)).toBeCloseTo(0, 8);
  });
});

describe("rotateAboutVertical", () => {
  it("moves the heading by the requested angle", () => {
    const north = orientationQuaternion(reading(0, 90, 0))!;
    const east = rotateAboutVertical(north, 90);

    expect(deviceHeading(reading(0, 90, 0))).toBeCloseTo(0, 8);
    expect(
      Math.atan2(
        quaternionViewDirection(east).x,
        -quaternionViewDirection(east).z,
      ) * (180 / Math.PI),
    ).toBeCloseTo(90, 8);
  });

  it("does not change pitch or the horizon's slope", () => {
    const original = orientationQuaternion(reading(42, 71, 12))!;
    const turned = rotateAboutVertical(original, 137);
    const up = orientationUpVector(original);
    const turnedUp = orientationUpVector(turned);

    expect(turnedUp.y).toBeCloseTo(up.y, 8);
    expect(
      Math.hypot(
        quaternionViewDirection(turned).x,
        quaternionViewDirection(turned).z,
      ),
    ).toBeCloseTo(
      Math.hypot(
        quaternionViewDirection(original).x,
        quaternionViewDirection(original).z,
      ),
      8,
    );
  });

  it("ignores a non-finite correction", () => {
    const original = orientationQuaternion(reading(10, 90, 0))!;

    expect(rotateAboutVertical(original, Number.NaN)).toEqual(original);
  });
});

describe("normalizeScreenAngle", () => {
  it("keeps the four supported rotations and wraps the rest", () => {
    expect(normalizeScreenAngle(0)).toBe(0);
    expect(normalizeScreenAngle(90)).toBe(90);
    expect(normalizeScreenAngle(-90)).toBe(-90);
    expect(normalizeScreenAngle(270)).toBe(-90);
    expect(normalizeScreenAngle(450)).toBe(90);
    expect(normalizeScreenAngle(null)).toBe(0);
    expect(normalizeScreenAngle(Number.NaN)).toBe(0);
  });
});
