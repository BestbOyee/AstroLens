/**
 * Constellation-name positions for the 3D dome.
 *
 * A label belongs to the visible part of a constellation, not to a fixed
 * catalog point. Deduplicate repeated star names first (some chains close a
 * loop by repeating an endpoint), then average the visible stars in the EUS
 * frame so the label stays near the pattern as the sky rotates.
 */

import type { Constellation } from "@/data/stars";
import {
  horizonToVector,
  vectorToHorizon,
} from "@/lib/skyCoordinates";

export interface VisibleConstellationStar {
  name: string;
  altitude: number;
  azimuth: number;
}

export interface ConstellationLabel {
  name: string;
  altitude: number;
  azimuth: number;
  visibleStars: number;
}

export const MINIMUM_CONSTELLATION_LABEL_STARS = 2;

export function buildConstellationLabels(
  constellations: readonly Constellation[],
  stars: readonly VisibleConstellationStar[],
  minimumVisibleStars: number = MINIMUM_CONSTELLATION_LABEL_STARS,
): ConstellationLabel[] {
  if (
    !Number.isFinite(minimumVisibleStars) ||
    minimumVisibleStars < 1
  ) {
    throw new Error("Minimum visible stars must be a positive number.");
  }

  const byName = new Map(stars.map((star) => [star.name, star]));
  const labels: ConstellationLabel[] = [];

  for (const constellation of constellations) {
    const members = [
      ...new Set(constellation.stars),
    ]
      .map((name) => byName.get(name))
      .filter(
        (star): star is VisibleConstellationStar => star !== undefined,
      );

    if (members.length < minimumVisibleStars) continue;

    let x = 0;
    let y = 0;
    let z = 0;

    for (const star of members) {
      const point = horizonToVector(star.altitude, star.azimuth, 1);
      x += point.x;
      y += point.y;
      z += point.z;
    }

    if (Math.hypot(x, y, z) === 0) continue;

    const position = vectorToHorizon({ x, y, z });
    labels.push({
      name: constellation.name,
      altitude: position.altitude,
      azimuth: position.azimuth,
      visibleStars: members.length,
    });
  }

  return labels;
}
