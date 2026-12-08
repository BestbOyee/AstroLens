/**
 * Star-name label selection for the 3D dome.
 *
 * The catalog is deliberately small, so a fixed magnitude cut is clearer than
 * inventing a density rule per viewport. Only stars already visible in the
 * shared scene reach the renderer; this helper just keeps the labels on the
 * brighter half of the catalog.
 */

import type { CatalogStar } from "@/data/stars";

/** Magnitude is inverted: smaller values are brighter. */
export const LABELED_STAR_MAGNITUDE_LIMIT = 2;

export function selectLabeledStars<T extends CatalogStar>(
  stars: readonly T[],
): T[] {
  return stars.filter(
    (star) => star.magnitude <= LABELED_STAR_MAGNITUDE_LIMIT,
  );
}
