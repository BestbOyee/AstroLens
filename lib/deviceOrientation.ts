/**
 * Device orientation → dome camera orientation.
 *
 * The W3C `deviceorientation` event reports three Euler angles:
 *
 *   R = Rz(alpha) · Rx(beta) · Ry(gamma)
 *
 * mapping the device frame (x right, y toward the top of the screen, z out of
 * the screen toward the user) into the earth frame (X east, Y north, Z up).
 * The rear camera looks along the device's −z axis, and the top of the screen
 * is the camera's up vector.
 *
 * This module reproduces that rotation, converts the earth frame into the
 * dome's East–Up–South frame, and accounts for the screen rotation angle, so a
 * phone held upright facing east really looks east. It is pure: the browser
 * event plumbing lives in `hooks/useSkyMotion.ts`.
 *
 * Compass references are not interchangeable across platforms. iOS reports
 * `webkitCompassHeading` (a heading, not an alpha), Android can deliver an
 * absolute alpha, and either may follow magnetic north. Nothing here upgrades
 * a relative or magnetic reference into a true-north measurement; callers
 * must label the source and offer alignment.
 */

import { normalizeAzimuth, type SkyVector } from "@/lib/skyCoordinates";
import {
  multiplyQuaternions,
  normalizeQuaternion,
  quaternionFromBasis,
  quaternionToView,
  rotateVector,
  type SkyQuaternion,
} from "@/lib/skyOrientation";

const DEG = Math.PI / 180;

export interface DeviceOrientationReading {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  /** Clockwise screen rotation from `screen.orientation.angle`. */
  screenAngle?: number;
}

export interface OrientationView {
  quaternion: SkyQuaternion;
  yaw: number;
  pitch: number;
}

function isAngle(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Screen rotation mapped to (−180°, 180°]; legacy iOS reports -90. */
export function normalizeScreenAngle(angle: number | null | undefined): number {
  if (!isAngle(angle)) return 0;

  const wrapped = ((angle + 180) % 360 + 360) % 360 - 180;

  return wrapped === -180 ? 180 : wrapped;
}

function rotateX(v: SkyVector, radians: number): SkyVector {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    x: v.x,
    y: v.y * cos - v.z * sin,
    z: v.y * sin + v.z * cos,
  };
}

function rotateY(v: SkyVector, radians: number): SkyVector {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    x: v.x * cos + v.z * sin,
    y: v.y,
    z: -v.x * sin + v.z * cos,
  };
}

function rotateZ(v: SkyVector, radians: number): SkyVector {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  return {
    x: v.x * cos - v.y * sin,
    y: v.x * sin + v.y * cos,
    z: v.z,
  };
}

/** Earth (east, north, up) → scene (east, up, south). */
function earthToScene(v: SkyVector): SkyVector {
  return { x: v.x, y: v.z, z: -v.y };
}

/**
 * Camera basis vectors in the scene frame. The screen frame is rotated into
 * the device frame first; then the device rotation is applied and the result
 * is expressed in the dome frame.
 */
function cameraBasis(reading: DeviceOrientationReading): {
  right: SkyVector;
  up: SkyVector;
  back: SkyVector;
} {
  const screen = normalizeScreenAngle(reading.screenAngle) * DEG;
  const alpha = (reading.alpha ?? 0) * DEG;
  const beta = (reading.beta ?? 0) * DEG;
  const gamma = (reading.gamma ?? 0) * DEG;

  // A screen rotated clockwise by `screen` sees its local +x/+y axes rotated
  // the other way in the device frame.
  const rightDevice = rotateZ({ x: 1, y: 0, z: 0 }, -screen);
  const upDevice = rotateZ({ x: 0, y: 1, z: 0 }, -screen);
  const backDevice = { x: 0, y: 0, z: 1 };

  const toEarth = (v: SkyVector) =>
    earthToScene(rotateZ(rotateX(rotateY(v, gamma), beta), alpha));

  return {
    right: toEarth(rightDevice),
    up: toEarth(upDevice),
    back: toEarth(backDevice),
  };
}

/**
 * Camera quaternion for one sensor reading. Alpha and beta are required;
 * gamma is the device's roll about its screen normal and is unobservable at
 * the W3C gimbal singularity (beta = ±90°), where browsers may report null.
 * Treating it as 0 there only drops roll the sensor could not report.
 */
export function orientationQuaternion(
  reading: DeviceOrientationReading,
): SkyQuaternion | null {
  if (!isAngle(reading.alpha) || !isAngle(reading.beta)) {
    return null;
  }

  const { right, up, back } = cameraBasis(reading);

  return quaternionFromBasis(right, up, back);
}

/** Camera quaternion plus the yaw/pitch shown in the dome HUD. */
export function orientationView(
  reading: DeviceOrientationReading,
): OrientationView | null {
  const quaternion = orientationQuaternion(reading);

  if (!quaternion) return null;

  return { quaternion, ...quaternionToView(quaternion) };
}

/**
 * Horizontal heading of the device in the world, from whichever of the camera
 * axis and the screen's up axis is more horizontal. One of them is always
 * meaningful: the camera points down when the phone lies flat, and the screen
 * up axis points at the sky when the phone stands upright.
 */
export function deviceHeading(
  reading: DeviceOrientationReading,
): number | null {
  if (!isAngle(reading.alpha) || !isAngle(reading.beta)) {
    return null;
  }

  const { up, back } = cameraBasis(reading);
  const forward = { x: -back.x, y: -back.y, z: -back.z };
  const forwardHorizontal = Math.hypot(forward.x, forward.z);
  const upHorizontal = Math.hypot(up.x, up.z);
  const headingVector =
    forwardHorizontal >= upHorizontal ? forward : up;

  if (Math.hypot(headingVector.x, headingVector.z) < 1e-9) return null;

  return normalizeAzimuth(
    (Math.atan2(headingVector.x, -headingVector.z) * 180) / Math.PI,
  );
}

/**
 * Degrees to add to the sensor heading to match a compass. The result is in
 * (−180°, 180°] so a 359° reading next to a 1° reading produces a small step
 * instead of a near-full turn.
 */
export function headingCorrectionDegrees(
  sensorHeading: number,
  compassHeading: number,
): number {
  const delta = ((compassHeading - sensorHeading + 180) % 360 + 360) % 360 - 180;

  return delta;
}

/**
 * Rotates a camera orientation by `deltaDegrees` clockwise around the world
 * vertical. This is the only acceptable way to apply a heading correction:
 * altering alpha would also change the device's tilt convention.
 */
export function rotateAboutVertical(
  quaternion: SkyQuaternion,
  deltaDegrees: number,
): SkyQuaternion {
  if (!Number.isFinite(deltaDegrees)) return normalizeQuaternion(quaternion);

  const axis = { x: 0, y: 0, z: 0, w: 0 };
  const half = (-deltaDegrees * DEG) / 2;

  axis.y = Math.sin(half);
  axis.w = Math.cos(half);

  return multiplyQuaternions(axis, normalizeQuaternion(quaternion));
}

/** Device "up" vector in the scene frame, for roll readout and tests. */
export function orientationUpVector(
  quaternion: SkyQuaternion,
): SkyVector {
  return rotateVector(normalizeQuaternion(quaternion), { x: 0, y: 1, z: 0 });
}
