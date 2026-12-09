/**
 * Star-name label selection for the 3D dome.
 *
 * The catalog now spans V <= 3.37, so naming every visible star would crowd
 * the dome. A fixed cut at 1.5 matches the 2D chart and keeps labels on the
 * brightest naked-eye stars. Only stars already visible in the shared scene
 * reach the renderer.
 */

import type { CatalogStar } from "@/data/stars";

/** Magnitude is inverted: smaller values are brighter. */
export const LABELED_STAR_MAGNITUDE_LIMIT = 1.5;

export function selectLabeledStars<T extends CatalogStar>(
  stars: readonly T[],
): T[] {
  return stars.filter(
    (star) => star.magnitude <= LABELED_STAR_MAGNITUDE_LIMIT,
  );
}
