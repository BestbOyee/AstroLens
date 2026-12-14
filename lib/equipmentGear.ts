/**
 * Active observing gear (Phase E).
 *
 * Turns the saved equipment configuration into validated specifications plus
 * the optical train results, so the Sky route, the object details card, and the
 * equipment dashboard all read one resolved object. No component calculates a
 * value itself, and this module never reads storage: the caller passes the
 * collection it already subscribes to.
 */

import {
  assessCompatibility,
  type CompatibilityResult,
  type EquipmentSpecs,
} from "@/lib/equipmentCatalog";
import {
  getActiveConfiguration,
  resolveConfiguration,
  type EquipmentCollection,
  type PersonalEquipment,
} from "@/lib/equipmentCollection";
import {
  buildImagingPerformance,
  buildVisualPerformance,
  opticalFactorsFromSpecs,
  type ImagingPerformance,
  type OpticalFactor,
  type VisualPerformance,
} from "@/lib/optics";

export interface GearItem {
  id: string;
  name: string;
  specs: EquipmentSpecs;
}

export interface ObservingGear {
  configurationId: string;
  configurationName: string;
  telescope: GearItem | null;
  eyepiece: GearItem | null;
  barlow: GearItem | null;
  reducer: GearItem | null;
  mount: GearItem | null;
  camera: GearItem | null;
  filters: GearItem[];
  accessories: GearItem[];
  factors: OpticalFactor[];
  visual: VisualPerformance | null;
  imaging: ImagingPerformance | null;
  compatibility: CompatibilityResult | null;
  /** True when the setup has a telescope and at least one usable optical result. */
  usable: boolean;
}

function gearItem(item: PersonalEquipment | null): GearItem | null {
  return item ? { id: item.id, name: item.displayName, specs: item.specs } : null;
}

export interface GearOptions {
  /** Typical naked-eye limit for the sky; only used for the magnitude estimate. */
  nakedEyeLimitingMagnitude?: number | null;
  /** Observer's dark-adapted pupil, millimetres. */
  eyePupilMm?: number | null;
}

/**
 * Build gear from one configuration and the items it references.
 *
 * Missing parts stay null. A telescope without an eyepiece still produces an
 * aperture-based assessment but no magnification, which is the honest result.
 */
export function buildObservingGear({
  configuration,
  resolved,
  nakedEyeLimitingMagnitude,
  eyePupilMm,
}: {
  configuration: { id: string; name: string };
  resolved: ReturnType<typeof resolveConfiguration>;
} & GearOptions): ObservingGear {
  const telescope = gearItem(resolved.telescope);
  const eyepiece = gearItem(resolved.eyepiece);
  const barlow = gearItem(resolved.barlow);
  const reducer = gearItem(resolved.reducer);
  const mount = gearItem(resolved.mount);
  const camera = gearItem(resolved.cameras[0] ?? null);
  const filters = resolved.filters.map((item) => gearItem(item)!);
  const accessories = resolved.accessories.map((item) => gearItem(item)!);

  const factors = opticalFactorsFromSpecs({
    barlow: barlow?.specs ?? null,
    reducer: reducer?.specs ?? null,
    accessory: accessories.find((item) => item.specs.opticalFactor !== undefined)
      ?.specs ?? null,
  });

  const visual = buildVisualPerformance({
    telescope: telescope?.specs ?? null,
    eyepiece: eyepiece?.specs ?? null,
    factors,
    observerEyePupilMm: eyePupilMm ?? null,
    nakedEyeLimitingMagnitude: nakedEyeLimitingMagnitude ?? null,
  });

  const imaging = buildImagingPerformance({
    telescope: telescope?.specs ?? null,
    camera: camera?.specs ?? null,
    factors,
  });

  const compatibility =
    telescope || eyepiece || camera || mount
      ? assessCompatibility({
          telescope: telescope?.specs ?? null,
          eyepiece: eyepiece?.specs ?? null,
          barlow: barlow?.specs ?? null,
          reducer: reducer?.specs ?? null,
          filters: filters.map((item) => item.specs),
          camera: camera?.specs ?? null,
          mount: mount?.specs ?? null,
        })
      : null;

  return {
    configurationId: configuration.id,
    configurationName: configuration.name,
    telescope,
    eyepiece,
    barlow,
    reducer,
    mount,
    camera,
    filters,
    accessories,
    factors,
    visual,
    imaging,
    compatibility,
    usable:
      visual?.available === true ||
      (telescope !== null && visual?.apertureMm !== null),
  };
}

/**
 * Gear for the active configuration, or null when nothing is active.
 *
 * There is no fallback to a representative telescope here: the Sky route still
 * scales the representative profiles through settings, and the two selections
 * stay separate so a saved setup is never silently replaced.
 */
export function selectObservingGear(
  collection: EquipmentCollection | null,
  options: GearOptions = {},
): ObservingGear | null {
  if (!collection) return null;

  const configuration = getActiveConfiguration(collection);
  if (!configuration) return null;

  return buildObservingGear({
    configuration,
    resolved: resolveConfiguration(collection, configuration),
    ...options,
    // The stored pupil is the default comparison unless the caller overrides.
    eyePupilMm: options.eyePupilMm ?? collection.eyePupilMm ?? null,
  });
}

/** Short label for the dome HUD: eyepiece and magnification. */
export function describeGearField(gear: ObservingGear | null): string | null {
  if (!gear?.visual?.trueFieldDegrees) return null;

  const parts: string[] = [];
  if (gear.eyepiece) parts.push(gear.eyepiece.name);
  if (gear.visual.magnification) {
    parts.push(`${gear.visual.magnification.toFixed(0)}×`);
  }
  parts.push(`${gear.visual.trueFieldDegrees.toFixed(2)}°`);

  return parts.join(" · ");
}
