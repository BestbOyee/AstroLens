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
 * Named catalog stars as selectable entries for the finder and details card.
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
    }));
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

      return {
        id: object.id,
        name: object.name,
        type: object.type,
        altitude: object.position.altitude,
        azimuth: object.position.azimuth,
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
