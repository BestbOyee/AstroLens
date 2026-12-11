/**
 * Conversion between AstroLens's horizontal astronomy coordinates and the
 * 3D sky scene's local East–Up–South frame.
 *
 * - +X points east.
 * - +Y points to the zenith.
 * - −Z points north (+Z points south).
 *
 * Using south as +Z keeps the frame right-handed, so Three's camera and
 * projection place east on the right when looking north. A Y-up frame with
 * north as +Z is left-handed and renders the sky mirrored east–west.
 *
 * Azimuth is clockwise from north (0° = N, 90° = E, 180° = S, 270° = W) and
 * altitude is degrees above the mathematical horizon. The rendering radius is
 * a visual coordinate, not a physical distance.
 *
 * This module is pure and shared by the 3D scene and its tests; the renderer
 * must not implement its own astronomy.
 */

export interface SkyVector {
  x: number;
  y: number;
  z: number;
}

export interface HorizontalPosition {
  altitude: number;
  azimuth: number;
}

export const COMPASS_LABELS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
] as const;

/**
 * Maximum absolute pitch for the look camera. ±90° is allowed because the
 * camera quaternion is built from yaw and pitch directly (Ry·Rx), which has a
 * well-defined up vector at the poles; a lookAt with a fixed up vector does
 * not.
 */
export const MAX_VIEW_PITCH_DEGREES = 90;

export function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

export function compassLabel(azimuth: number): string {
  if (!Number.isFinite(azimuth)) {
    throw new Error("Azimuth must be a finite number.");
  }

  return COMPASS_LABELS[
    Math.round(normalizeAzimuth(azimuth) / 22.5) % COMPASS_LABELS.length
  ];
}

/**
 * Converts a horizontal position into a point in the East–Up–South frame.
 *
 * x = r·cos(alt)·sin(az)
 * y = r·sin(alt)
 * z = −r·cos(alt)·cos(az)
 */
export function horizonToVector(
  altitude: number,
  azimuth: number,
  radius: number = 1,
): SkyVector {
  if (!Number.isFinite(altitude) || !Number.isFinite(azimuth)) {
    throw new Error("Altitude and azimuth must be finite numbers.");
  }

  if (altitude < -90 || altitude > 90) {
    throw new Error("Altitude must be between -90° and 90°.");
  }

  if (!Number.isFinite(radius) || radius <= 0) {
    throw new Error("Radius must be a positive finite number.");
  }

  const alt = (altitude * Math.PI) / 180;
  const az = (normalizeAzimuth(azimuth) * Math.PI) / 180;
  const horizontal = Math.cos(alt) * radius;

  return {
    x: horizontal * Math.sin(az),
    y: radius * Math.sin(alt),
    z: -horizontal * Math.cos(az),
  };
}

/**
 * Converts a vector in the scene frame back to altitude and azimuth. The
 * vector does not need to be normalized; only its direction is used.
 */
export function vectorToHorizon(vector: SkyVector): HorizontalPosition {
  if (
    !Number.isFinite(vector.x) ||
    !Number.isFinite(vector.y) ||
    !Number.isFinite(vector.z)
  ) {
    throw new Error("Vector components must be finite numbers.");
  }

  const horizontal = Math.hypot(vector.x, vector.z);

  if (horizontal === 0 && vector.y === 0) {
    throw new Error("Cannot convert a zero-length vector.");
  }

  return {
    altitude: (Math.atan2(vector.y, horizontal) * 180) / Math.PI,
    azimuth: normalizeAzimuth(
      (Math.atan2(vector.x, -vector.z) * 180) / Math.PI,
    ),
  };
}

/**
 * Unit direction the observer is looking toward, given a yaw measured
 * clockwise from north and a pitch above the horizon.
 */
export function viewDirection(
  yawDegrees: number,
  pitchDegrees: number,
  radius: number = 1,
): SkyVector {
  return horizonToVector(pitchDegrees, yawDegrees, radius);
}

/**
 * Signed shortest turn from one azimuth to another, in [−180°, 180°).
 * Interpolating with this avoids a full spin when a centring move crosses
 * north (350° → 10° is a 20° turn, not 340°).
 */
export function shortestAzimuthDelta(from: number, to: number): number {
  return (
    (((normalizeAzimuth(to) - normalizeAzimuth(from)) % 360) + 540) % 360 - 180
  );
}

/**
 * A point along the shortest look transition between two views. `t` is
 * clamped to [0, 1]; the pitch is linear, and the caller applies its own
 * pole limit and easing.
 */
export function interpolateViewAngles(
  from: { yaw: number; pitch: number },
  to: { yaw: number; pitch: number },
  t: number,
): { yaw: number; pitch: number } {
  const progress = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;

  return {
    yaw: normalizeAzimuth(
      normalizeAzimuth(from.yaw) +
        shortestAzimuthDelta(from.yaw, to.yaw) * progress,
    ),
    pitch: from.pitch + (to.pitch - from.pitch) * progress,
  };
}

export function clampViewPitch(
  value: number,
  limit: number = MAX_VIEW_PITCH_DEGREES,
): number {
  const safeLimit = Math.min(
    MAX_VIEW_PITCH_DEGREES,
    Math.abs(limit) || MAX_VIEW_PITCH_DEGREES,
  );

  if (!Number.isFinite(value)) return 0;

  return Math.max(-safeLimit, Math.min(safeLimit, value));
}
