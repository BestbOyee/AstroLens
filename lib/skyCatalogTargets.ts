/**
 * Catalog targets for the 3D planetarium.
 *
 * The dome is a complete sphere, so every catalog object is positioned,
 * including objects below the mathematical horizon and below the observer's
 * measured horizon. `blocked` records the geometric condition; the renderer
 * dims sub-horizon objects instead of deleting them.
 */

import { getCatalogPositions } from "@/lib/catalogPositions";
import { getHorizonAltitude } from "@/lib/horizon";
import { horizonToVector, vectorToHorizon } from "@/lib/skyCoordinates";
import { normalizeCatalogSearchText } from "@/lib/starCatalog";
import type { Constellation } from "@/data/stars";
import {
  getMoonDiscSummary,
  getPlanetDiscSummary,
} from "@/lib/planetaryObservation";
import type { SkyStar, SkyTarget } from "@/lib/skyScene";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

export const STAR_TARGET_ID_PREFIX = "star:";

/** Stable id for a named catalog star; star targets never collide with object ids. */
export function starTargetId(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${STAR_TARGET_ID_PREFIX}${slug}`;
}

export interface BuildStarTargetsOptions {
  /** Stars already positioned above the mathematical horizon by `buildSkyScene`. */
  stars: readonly SkyStar[];
  horizon: HorizonProfile;
}

/**
 * Catalog stars as selectable entries for the finder and details card.
 * Positions are reused from the shared scene; no star is repositioned or added.
 * They are kept out of `scene.targets` so the dome does not draw a second
 * marker on top of every star.
 */
export function buildStarTargets({
  stars,
  horizon,
}: BuildStarTargetsOptions): SkyTarget[] {
  return stars
    .filter(
      (star) =>
        Number.isFinite(star.altitude) && Number.isFinite(star.azimuth),
    )
    .map((star) => ({
      id: starTargetId(star.name),
      name: star.name,
      type: "star",
      altitude: star.altitude,
      azimuth: star.azimuth,
      magnitude: star.magnitude,
      blocked: star.altitude <= getHorizonAltitude(star.azimuth, horizon),
      subtitle:
        star.bayer ??
        star.flamsteed ??
        (star.constellationName
          ? `${star.constellationName}${star.hip ? ` · HIP ${star.hip}` : ""}`
          : undefined),
      star,
      searchName: star.searchName,
      searchText: star.searchText,
    }));
}

export const CONSTELLATION_TARGET_ID_PREFIX = "constellation:";

/** Stable id for a constellation result; never collides with object or star ids. */
export function constellationTargetId(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${CONSTELLATION_TARGET_ID_PREFIX}${slug}`;
}

export interface BuildConstellationTargetsOptions {
  constellations: readonly Constellation[];
  stars: readonly SkyStar[];
  horizon: HorizonProfile;
}

/**
 * A constellation is a search and centring aid, not a catalog object: its
 * position is the mean direction of its visible member stars, and it is only
 * offered when at least two members are above the mathematical horizon. It
 * never gets a marker of its own.
 */
export function buildConstellationTargets({
  constellations,
  stars,
  horizon,
}: BuildConstellationTargetsOptions): SkyTarget[] {
  const byName = new Map(stars.map((star) => [star.name, star]));
  const targets: SkyTarget[] = [];

  for (const constellation of constellations) {
    const members = [...new Set(constellation.stars)]
      .map((name) => byName.get(name))
      .filter(
        (star): star is SkyStar =>
          star !== undefined && star.altitude > 0,
      );

    if (members.length < 2) continue;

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

    targets.push({
      id: constellationTargetId(constellation.name),
      name: constellation.name,
      type: "constellation",
      altitude: position.altitude,
      azimuth: position.azimuth,
      subtitle: `${members.length} visible stars`,
      searchName: normalizeCatalogSearchText(constellation.name),
      searchText: `${normalizeCatalogSearchText(constellation.name)} constellation`,
      blocked:
        position.altitude <= getHorizonAltitude(position.azimuth, horizon),
    });
  }

  return targets;
}

export interface BuildCatalogTargetsOptions {
  objects: readonly AstronomicalObject[];
  location: ObserverLocation;
  date: Date;
  horizon: HorizonProfile;
}

export function buildCatalogTargets({
  objects,
  location,
  date,
  horizon,
}: BuildCatalogTargetsOptions): SkyTarget[] {
  return getCatalogPositions([...objects], location, date)
    .filter(
      (object) =>
        Number.isFinite(object.position.altitude) &&
        Number.isFinite(object.position.azimuth) &&
        object.position.altitude >= -90 &&
        object.position.altitude <= 90,
    )
    .map((object) => {
      /** Planets and the Moon both show a real illuminated fraction. */
      const disc =
        object.type === "planet"
          ? getPlanetDiscSummary(object.id, date)
          : object.type === "moon"
            ? getMoonDiscSummary(location, date)
            : null;

      const searchText = [
        object.name,
        ...(object.aliases ?? []),
        ...(object.catalogIds ?? []),
        object.constellation,
      ]
        .filter((value): value is string => Boolean(value))
        .map(normalizeCatalogSearchText)
        .join(" ");

      return {
        id: object.id,
        name: object.name,
        type: object.type,
        altitude: object.position.altitude,
        azimuth: object.position.azimuth,
        subtitle: [object.catalogIds?.join(" · "), object.constellation]
          .filter(Boolean)
          .join(" · "),
        searchName: normalizeCatalogSearchText(object.name),
        searchText,
        blocked:
          object.position.altitude <=
          getHorizonAltitude(object.position.azimuth, horizon),
        ...(disc
          ? {
              angularDiameterArcsec: disc.angularDiameterArcsec,
              phaseFraction: disc.phaseFraction,
              phaseName: disc.phaseName,
              phaseLitSide: disc.litSide,
            }
          : {}),
      };
    });
}
