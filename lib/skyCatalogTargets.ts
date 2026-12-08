/**
 * Catalog targets for the 3D dome.
 *
 * The dome shows every catalog object above the mathematical horizon, not only
 * the recommended ones. Objects hidden by the observer's measured horizon are
 * kept and marked as blocked so the 3D view can style them instead of silently
 * dropping them.
 */

import { getCatalogPositions } from "@/lib/catalogPositions";
import { getHorizonAltitude } from "@/lib/horizon";
import type { SkyTarget } from "@/lib/skyScene";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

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
        object.position.altitude > 0 &&
        object.position.altitude <= 90,
    )
    .map((object) => ({
      id: object.id,
      name: object.name,
      type: object.type,
      altitude: object.position.altitude,
      azimuth: object.position.azimuth,
      blocked:
        object.position.altitude <=
        getHorizonAltitude(object.position.azimuth, horizon),
    }));
}
