/**
 * Star-name label selection for the 3D dome.
 *
 * The catalog now spans V <= 3.37, so naming every star would crowd the wide
 * view. The widest field labels only the brightest naked-eye stars; zooming
 * in reveals fainter ones, because fewer of them share the screen. Only stars
 * above the horizon in the shared scene reach the renderer.
 */

import type { CatalogStar } from "@/data/stars";

/** Magnitude is inverted: smaller values are brighter. */
export const LABELED_STAR_MAGNITUDE_LIMIT = 1.5;
/** Mid-zoom limit between the wide and narrow fields. */
export const MID_ZOOM_STAR_MAGNITUDE_LIMIT = 2;
/** Labels at the narrowest supported field of view. */
export const NARROW_ZOOM_STAR_MAGNITUDE_LIMIT = 2.5;

const WIDE_FOV_DEGREES = 70;
const NARROW_FOV_DEGREES = 45;

/**
 * Magnitude limit for the current field of view. Zooming in narrows the sky
 * on screen, so a fainter star can be labelled without adding clutter; the
 * thresholds are deliberately coarse to avoid labels flickering on every
 * wheel step.
 */
export function labelMagnitudeLimitForFov(fovDegrees: number): number {
  if (!Number.isFinite(fovDegrees)) return LABELED_STAR_MAGNITUDE_LIMIT;
  if (fovDegrees <= NARROW_FOV_DEGREES) return NARROW_ZOOM_STAR_MAGNITUDE_LIMIT;
  if (fovDegrees <= WIDE_FOV_DEGREES) return MID_ZOOM_STAR_MAGNITUDE_LIMIT;
  return LABELED_STAR_MAGNITUDE_LIMIT;
}

export function selectLabeledStars<T extends CatalogStar>(
  stars: readonly T[],
  magnitudeLimit: number = LABELED_STAR_MAGNITUDE_LIMIT,
): T[] {
  return stars.filter((star) => star.magnitude <= magnitudeLimit);
}
