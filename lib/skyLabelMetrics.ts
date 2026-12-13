/**
 * Screen-space sizing for the 3D dome.
 *
 * Sprites and point stars are drawn in world units on a dome of fixed radius,
 * so their apparent size depends on the field of view and the viewport height.
 * These helpers invert that projection: given a target size in CSS pixels, they
 * return the world size that renders at that size for the current camera.
 *
 * Keeping the labels and stars constant in screen pixels is what makes them
 * readable at every zoom level and on every screen. Nothing here changes a star
 * or object position.
 */

/** Sprite height, in CSS pixels, used by each label layer. */
export const LABEL_SCREEN_PX = {
  star: 22,
  constellation: 24,
  target: 24,
  grid: 19,
} as const;

export const STAR_SIZE_MIN_PX = 1.8;
export const STAR_SIZE_MAX_PX = 7;

/**
 * Magnitudes outside this range are clamped. The faint end matches the merged
 * catalog's V ≤ 6.5 limit, so the thousands of faint stars keep a real
 * magnitude scale instead of collapsing onto one size.
 */
export const STAR_BRIGHT_MAGNITUDE = -1.5;
export const STAR_FAINT_MAGNITUDE = 6.5;

function brightnessFraction(magnitude: number): number {
  const span = STAR_FAINT_MAGNITUDE - STAR_BRIGHT_MAGNITUDE;
  const clamped = Math.min(
    STAR_FAINT_MAGNITUDE,
    Math.max(STAR_BRIGHT_MAGNITUDE, magnitude),
  );

  return (STAR_FAINT_MAGNITUDE - clamped) / span;
}

/**
 * Point diameter in CSS pixels. The exponent keeps the bright end distinct
 * while letting the many V 2–3 stars settle into small points, which is what
 * a magnitude-scaled chart should look like.
 */
export function starSizePx(magnitude: number): number {
  if (!Number.isFinite(magnitude)) return STAR_SIZE_MIN_PX;

  const fraction = brightnessFraction(magnitude);

  return (
    STAR_SIZE_MIN_PX +
    (STAR_SIZE_MAX_PX - STAR_SIZE_MIN_PX) * Math.pow(fraction, 1.5)
  );
}

/** Opacity multiplier for a star point, 0.38–1. */
export function starBrightness(magnitude: number): number {
  if (!Number.isFinite(magnitude)) return 0.38;

  const fraction = brightnessFraction(magnitude);

  return 0.38 + 0.62 * Math.pow(fraction, 1.1);
}

/**
 * World-space height that renders `screenPx` tall at the given dome radius,
 * field of view, and canvas height.
 *
 * Three's perspective camera maps a world height `h` at distance `r` to
 * `h * viewportHeight / (2 r tan(fov / 2))` pixels, so this is that relation
 * inverted. Returning world units keeps sprites inside the same scene graph as
 * the stars they label.
 */
export function spriteWorldHeight({
  screenPx,
  radius,
  fovDegrees,
  viewportHeight,
}: {
  screenPx: number;
  radius: number;
  fovDegrees: number;
  viewportHeight: number;
}): number {
  if (
    !Number.isFinite(screenPx) ||
    !Number.isFinite(radius) ||
    !Number.isFinite(fovDegrees) ||
    !Number.isFinite(viewportHeight) ||
    radius <= 0 ||
    viewportHeight <= 0 ||
    fovDegrees <= 0 ||
    fovDegrees >= 180
  ) {
    return 0;
  }

  return (
    (screenPx * 2 * radius * Math.tan((fovDegrees * Math.PI) / 360)) /
    viewportHeight
  );
}
