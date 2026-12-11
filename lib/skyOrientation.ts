/**
 * Camera orientation primitives for the 3D dome.
 *
 * The camera sits at the observer's position and looks outward. Manual view
 * angles are an azimuth (clockwise from north) and an altitude above the
 * mathematical horizon, in the same East–Up–South scene frame as every
 * astronomical object. This module turns those angles into a quaternion and
 * provides the smoothing used when a sensor drives the camera.
 *
 * The quaternion is built as Ry(−yaw)·Rx(pitch), so the camera's up vector
 * stays in the vertical plane and the horizon is level. Unlike a lookAt with
 * a fixed up vector, this stays defined at the zenith and nadir, so the
 * camera can look straight up without an ambiguous roll.
 *
 * Nothing here calculates astronomy; it only rotates a frame whose contents
 * were positioned by `lib/skyCoordinates.ts`.
 */

import {
  normalizeAzimuth,
  type SkyVector,
} from "@/lib/skyCoordinates";

export interface SkyQuaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}

export const IDENTITY_QUATERNION: Readonly<SkyQuaternion> = {
  x: 0,
  y: 0,
  z: 0,
  w: 1,
};

const DEG = Math.PI / 180;

export function normalizeQuaternion(q: SkyQuaternion): SkyQuaternion {
  const length = Math.hypot(q.x, q.y, q.z, q.w);

  if (length < 1e-12 || !Number.isFinite(length)) {
    return { ...IDENTITY_QUATERNION };
  }

  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length };
}

/** Rotation of `yaw` clockwise from north, then `pitch` above the horizon. */
export function yawPitchQuaternion(
  yawDegrees: number,
  pitchDegrees: number,
): SkyQuaternion {
  const halfYaw = (-normalizeAzimuth(yawDegrees) * DEG) / 2;
  const halfPitch = (pitchDegrees * DEG) / 2;

  const cosYaw = Math.cos(halfYaw);
  const sinYaw = Math.sin(halfYaw);
  const cosPitch = Math.cos(halfPitch);
  const sinPitch = Math.sin(halfPitch);

  return normalizeQuaternion({
    x: cosYaw * sinPitch,
    y: sinYaw * cosPitch,
    z: -sinYaw * sinPitch,
    w: cosYaw * cosPitch,
  });
}

/** Rotates a vector by a unit quaternion. */
export function rotateVector(
  q: SkyQuaternion,
  v: SkyVector,
): SkyVector {
  // v' = v + 2q_w (q × v) + 2 q × (q × v), the usual vector form.
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);

  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/** Direction the camera looks along in the scene frame. */
export function quaternionViewDirection(q: SkyQuaternion): SkyVector {
  return rotateVector(normalizeQuaternion(q), { x: 0, y: 0, z: -1 });
}

/** Direction that appears "up" on screen, in the scene frame. */
export function quaternionUpDirection(q: SkyQuaternion): SkyVector {
  return rotateVector(normalizeQuaternion(q), { x: 0, y: 1, z: 0 });
}

/**
 * Yaw and pitch of a camera quaternion. The azimuth is arbitrary when the
 * view is exactly vertical, so callers should present that case as zenith or
 * nadir rather than as a heading.
 */
export function quaternionToView(q: SkyQuaternion): {
  yaw: number;
  pitch: number;
} {
  const forward = quaternionViewDirection(q);
  const horizontal = Math.hypot(forward.x, forward.z);
  const pitch = (Math.asin(Math.max(-1, Math.min(1, forward.y))) * 180) / Math.PI;

  if (horizontal < 1e-9) {
    return { yaw: 0, pitch };
  }

  return {
    yaw: normalizeAzimuth(
      (Math.atan2(forward.x, -forward.z) * 180) / Math.PI,
    ),
    pitch,
  };
}

/**
 * Builds a camera quaternion from an orthonormal basis expressed in the scene
 * frame: camera local +X (right), +Y (up), and +Z (behind the camera).
 */
export function quaternionFromBasis(
  right: SkyVector,
  up: SkyVector,
  back: SkyVector,
): SkyQuaternion {
  // Rotation matrix with those vectors as columns.
  const m00 = right.x;
  const m01 = up.x;
  const m02 = back.x;
  const m10 = right.y;
  const m11 = up.y;
  const m12 = back.y;
  const m20 = right.z;
  const m21 = up.z;
  const m22 = back.z;

  const trace = m00 + m11 + m22;
  let q: SkyQuaternion;

  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;

    q = {
      w: s / 4,
      x: (m21 - m12) / s,
      y: (m02 - m20) / s,
      z: (m10 - m01) / s,
    };
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;

    q = {
      w: (m21 - m12) / s,
      x: s / 4,
      y: (m01 + m10) / s,
      z: (m02 + m20) / s,
    };
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;

    q = {
      w: (m02 - m20) / s,
      x: (m01 + m10) / s,
      y: s / 4,
      z: (m12 + m21) / s,
    };
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;

    q = {
      w: (m10 - m01) / s,
      x: (m02 + m20) / s,
      y: (m12 + m21) / s,
      z: s / 4,
    };
  }

  return normalizeQuaternion(q);
}

export function multiplyQuaternions(
  a: SkyQuaternion,
  b: SkyQuaternion,
): SkyQuaternion {
  return normalizeQuaternion({
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
  });
}

/** Shortest rotation between two orientations, in degrees. */
export function quaternionAngleDegrees(
  a: SkyQuaternion,
  b: SkyQuaternion,
): number {
  const left = normalizeQuaternion(a);
  const right = normalizeQuaternion(b);
  const dot = Math.abs(
    left.x * right.x +
      left.y * right.y +
      left.z * right.z +
      left.w * right.w,
  );

  return (2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI;
}

/** Spherical interpolation along the shortest path. */
export function slerpQuaternions(
  a: SkyQuaternion,
  b: SkyQuaternion,
  t: number,
): SkyQuaternion {
  const from = normalizeQuaternion(a);
  let to = normalizeQuaternion(b);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));

  if (clamped === 0) return from;
  if (clamped === 1) return to;

  let dot = from.x * to.x + from.y * to.y + from.z * to.z + from.w * to.w;

  // q and −q are the same rotation; flipping the sign takes the short arc so
  // a heading crossing 0°/360° does not spin the long way round.
  if (dot < 0) {
    to = { x: -to.x, y: -to.y, z: -to.z, w: -to.w };
    dot = -dot;
  }

  if (dot > 0.9995) {
    return normalizeQuaternion({
      x: from.x + (to.x - from.x) * clamped,
      y: from.y + (to.y - from.y) * clamped,
      z: from.z + (to.z - from.z) * clamped,
      w: from.w + (to.w - from.w) * clamped,
    });
  }

  const theta = Math.acos(Math.min(1, dot));
  const sinTheta = Math.sin(theta);
  const scaleFrom = Math.sin((1 - clamped) * theta) / sinTheta;
  const scaleTo = Math.sin(clamped * theta) / sinTheta;

  return normalizeQuaternion({
    x: from.x * scaleFrom + to.x * scaleTo,
    y: from.y * scaleFrom + to.y * scaleTo,
    z: from.z * scaleFrom + to.z * scaleTo,
    w: from.w * scaleFrom + to.w * scaleTo,
  });
}

export interface OrientationSmoothing {
  /** Exponential time constant: smaller follows faster. */
  timeConstantSeconds?: number;
  /** Hard cap so a long frame cannot teleport the camera. */
  maxDegreesPerSecond?: number;
}

/**
 * One smoothing step toward a sensor target. The frame rate decides the step
 * size, so the same time constant behaves the same at 30 and 120 fps. Angular
 * speed is capped only when the target jumps, which keeps a device rotation
 * responsive while a bad compass sample cannot swing the sky.
 */
export function smoothQuaternion(
  current: SkyQuaternion,
  target: SkyQuaternion,
  deltaSeconds: number,
  {
    timeConstantSeconds = 0.12,
    maxDegreesPerSecond = 720,
  }: OrientationSmoothing = {},
): SkyQuaternion {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return normalizeQuaternion(current);
  }

  const distance = quaternionAngleDegrees(current, target);

  if (distance < 1e-6) return normalizeQuaternion(target);

  const tau = Math.max(0.001, timeConstantSeconds);
  let progress = 1 - Math.exp(-deltaSeconds / tau);

  if (maxDegreesPerSecond > 0) {
    progress = Math.min(
      progress,
      (maxDegreesPerSecond * deltaSeconds) / distance,
    );
  }

  return slerpQuaternions(current, target, Math.max(0, Math.min(1, progress)));
}
