/**
 * One horizontal-coordinate scene for the whole celestial sphere.
 *
 * The goal is a complete sphere, not the visible half: stars, segments, and
 * targets are kept across both hemispheres so the observer can look down as
 * well as up. Astronomy is calculated here with `getDeepSkyPosition`;
 * renderers only project the returned altitude/azimuth and decide how
 * sub-horizon content should be dimmed.
 */

import {
  CATALOG_STARS,
  CONSTELLATIONS,
  type CatalogStar,
  type Constellation,
} from "@/data/stars";
import { getDeepSkyPosition } from "@/lib/astronomy";
import type { ObserverLocation, SkyPosition } from "@/types/astronomy";

export interface SkyStar extends CatalogStar, SkyPosition {}

export interface SkyTarget {
  id: string;
  name: string;
  type: string;
  altitude: number;
  azimuth: number;
  /** Observing score when the target came from recommendations. */
  score?: number;
  /** V magnitude for catalog objects and named catalog stars. */
  magnitude?: number;
  /** True when the measured horizon reaches this object's altitude. */
  blocked?: boolean;
  /** Planets only: apparent diameter in arcseconds at this instant. */
  angularDiameterArcsec?: number;
  /** Planets only: illuminated fraction, 0–1. */
  phaseFraction?: number;
  /** Planets only: phase label such as "Waxing gibbous". */
  phaseName?: string;
  /** Planets only: which limb is lit in a non-mirrored view. */
  phaseLitSide?: "left" | "right";
}

export interface SkyConstellationSegment {
  constellation: string;
  from: SkyStar;
  to: SkyStar;
}

export interface SkyScene {
  stars: SkyStar[];
  constellationSegments: SkyConstellationSegment[];
  targets: SkyTarget[];
}

export interface BuildSkySceneOptions {
  location: ObserverLocation;
  date: Date;
  /** Already-positioned catalog targets; omitted when only stars are needed. */
  targets?: readonly SkyTarget[];
  /** Overrides for tests; production callers use the shared catalog. */
  stars?: readonly CatalogStar[];
  constellations?: readonly Constellation[];
}

/**
 * Builds the full-sphere scene. Refraction is the astronomy engine's normal
 * atmospheric model, the same one used for catalog-target positions. No star,
 * segment, or target is dropped for being below the mathematical horizon;
 * the camera can reach the nadir, so the data must reach it too.
 */
export function buildSkyScene({
  location,
  date,
  targets = [],
  stars = CATALOG_STARS,
  constellations = CONSTELLATIONS,
}: BuildSkySceneOptions): SkyScene {
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Scene date must be valid.");
  }

  if (
    !Number.isFinite(location.latitude) ||
    !Number.isFinite(location.longitude) ||
    Math.abs(location.latitude) > 90 ||
    Math.abs(location.longitude) > 360
  ) {
    throw new Error("Scene location must be a valid latitude and longitude.");
  }

  const visibleStars: SkyStar[] = [];

  for (const star of stars) {
    const position = getDeepSkyPosition(
      star.rightAscension,
      star.declination,
      location,
      date,
    );

    if (
      Number.isFinite(position.altitude) &&
      Number.isFinite(position.azimuth)
    ) {
      visibleStars.push({ ...star, ...position });
    }
  }

  const visibleByName = new Map(
    visibleStars.map((star) => [star.name, star]),
  );

  const constellationSegments: SkyConstellationSegment[] = [];

  for (const constellation of constellations) {
    for (let index = 0; index < constellation.stars.length - 1; index++) {
      const from = visibleByName.get(constellation.stars[index]);
      const to = visibleByName.get(constellation.stars[index + 1]);

      if (from && to) {
        constellationSegments.push({
          constellation: constellation.name,
          from,
          to,
        });
      }
    }
  }

  return {
    stars: visibleStars,
    constellationSegments,
    targets: targets.filter(
      (target) =>
        Number.isFinite(target.altitude) &&
        Number.isFinite(target.azimuth) &&
        target.altitude >= -90 &&
        target.altitude <= 90,
    ),
  };
}
