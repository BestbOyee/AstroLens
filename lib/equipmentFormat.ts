/**
 * Display formatting for equipment records (Phase D).
 *
 * Pure helpers: the catalog page, the personal collection, and the setup editor
 * all format a specification the same way, so a value cannot read differently in
 * two places. Missing values are omitted, never replaced with a default.
 */

import type { ApertureUnit } from "@/lib/appSettings";
import type {
  AccessoryKind,
  CatalogRecord,
  CompatibilityStatus,
  EquipmentCategory,
  EquipmentSpecs,
  FilterKind,
  MountType,
  TelescopeDesign,
  VerificationStatus,
} from "@/lib/equipmentCatalog";
import {
  ACCESSORY_KINDS,
  EYEPIECE_DESIGN_LABELS,
  FILTER_KINDS,
  TELESCOPE_DESIGN_LABELS,
  VERIFICATION_LABELS,
} from "@/lib/equipmentCatalog";
import { formatAperture } from "@/lib/units";

export interface SpecRow {
  label: string;
  value: string;
}

export const MOUNT_TYPE_LABELS: Record<MountType, string> = {
  "alt-azimuth": "Alt-azimuth",
  dobsonian: "Dobsonian",
  equatorial: "Equatorial",
  "german-equatorial": "German equatorial",
  fork: "Fork",
  goto: "GoTo",
  "star-tracker": "Star tracker",
  other: "Other",
};

export const FILTER_KIND_LABELS: Record<FilterKind, string> = {
  uhc: "UHC",
  oiii: "Oxygen-III",
  "h-beta": "Hydrogen-beta",
  "light-pollution": "Light pollution",
  "neutral-density": "Neutral density",
  lunar: "Lunar",
  colour: "Colour",
  luminance: "Luminance",
  red: "Red",
  green: "Green",
  blue: "Blue",
  "hydrogen-alpha": "Hydrogen-alpha",
  "sulfur-ii": "Sulfur-II",
  other: "Other",
};

export const ACCESSORY_KIND_LABELS: Record<AccessoryKind, string> = {
  finderscope: "Finderscope",
  "red-dot-finder": "Red-dot or reflex finder",
  tripod: "Tripod",
  "power-supply": "Power supply",
  "dew-heater": "Dew heater",
  "dew-shield": "Dew shield",
  "collimation-tool": "Collimation tool",
  "observing-chair": "Observing chair",
  adapter: "Adapter",
  diagonal: "Diagonal",
  extender: "Extender",
  other: "Other",
};

const FILTER_KIND_SET = new Set<string>(FILTER_KINDS);
const ACCESSORY_KIND_SET = new Set<string>(ACCESSORY_KINDS);

export function formatMillimetres(value: number, digits = 0): string {
  return `${value.toFixed(digits)} mm`;
}

export function formatDegrees(value: number, digits = 1): string {
  return `${value.toFixed(digits)}°`;
}

export function formatKilograms(value: number): string {
  return `${value} kg`;
}

export function formatBarrel(value: number): string {
  return `${value} in`;
}

/** Ordered specification rows for one record, with any missing value omitted. */
export function describeSpecs(
  category: EquipmentCategory,
  specs: EquipmentSpecs,
  units: { aperture: ApertureUnit } = { aperture: "mm" },
): SpecRow[] {
  const rows: SpecRow[] = [];
  const push = (label: string, value: string | null | undefined) => {
    if (value) rows.push({ label, value });
  };

  const ratio =
    specs.apertureMm && specs.focalLengthMm
      ? specs.focalLengthMm / specs.apertureMm
      : null;

  if (specs.apertureMm !== undefined) {
    push("Aperture", formatAperture(specs.apertureMm, units.aperture));
  }
  if (specs.focalLengthMm !== undefined && category !== "eyepiece") {
    push("Focal length", formatMillimetres(specs.focalLengthMm));
  }
  if (ratio !== null) {
    push("Focal ratio", `f/${ratio.toFixed(1)} (derived)`);
  }
  if (specs.telescopeDesign) {
    push("Optical design", TELESCOPE_DESIGN_LABELS[specs.telescopeDesign]);
  }
  if (specs.centralObstructionPercent !== undefined) {
    push(
      "Central obstruction",
      `${specs.centralObstructionPercent}% of aperture`,
    );
  }
  if (specs.opticalCoating) push("Coating", specs.opticalCoating);
  if (specs.focuserBarrelInches !== undefined) {
    push("Focuser barrel", formatBarrel(specs.focuserBarrelInches));
  }
  if (specs.focuserType) push("Focuser", specs.focuserType);
  if (specs.tubeLengthMm !== undefined) {
    push("Tube length", formatMillimetres(specs.tubeLengthMm));
  }
  if (specs.tubeWeightKg !== undefined) {
    push("Tube weight", formatKilograms(specs.tubeWeightKg));
  }
  if (specs.limitingMagnitudeStated !== undefined) {
    push("Limiting magnitude", `${specs.limitingMagnitudeStated} (manufacturer)`);
  }
  if (specs.resolutionArcsecStated !== undefined) {
    push(
      "Resolution",
      `${specs.resolutionArcsecStated}″ (manufacturer figure)`,
    );
  }
  if (specs.mountCompatibility?.length) {
    push("Mounting", specs.mountCompatibility.join(", "));
  }

  if (specs.zoomRangeMm) {
    push(
      "Zoom range",
      `${specs.zoomRangeMm[0]}–${specs.zoomRangeMm[1]} mm`,
    );
  } else if (specs.focalLengthMm !== undefined && category === "eyepiece") {
    push("Focal length", formatMillimetres(specs.focalLengthMm));
  }
  if (specs.eyepieceDesign) {
    push("Design", EYEPIECE_DESIGN_LABELS[specs.eyepieceDesign]);
  }
  if (specs.apparentFieldDegrees !== undefined) {
    push("Apparent field", formatDegrees(specs.apparentFieldDegrees, 0));
  }
  if (specs.eyeReliefMm !== undefined) {
    push("Eye relief", formatMillimetres(specs.eyeReliefMm, 0));
  }
  if (specs.barrelInches !== undefined) {
    push("Barrel", formatBarrel(specs.barrelInches));
  }

  if (specs.barlowFactor !== undefined) {
    push("Magnification", `${specs.barlowFactor}×`);
  }
  if (specs.reducerFactor !== undefined) {
    push("Reduction", `${specs.reducerFactor}×`);
  }
  if (specs.compatibleDesigns?.length) {
    push(
      "Listed for",
      specs.compatibleDesigns
        .map((design) => TELESCOPE_DESIGN_LABELS[design])
        .join(", "),
    );
  }

  if (specs.filterKind && FILTER_KIND_SET.has(specs.filterKind)) {
    push("Filter type", FILTER_KIND_LABELS[specs.filterKind]);
  }
  if (specs.filterUse) {
    push(
      "Intended use",
      specs.filterUse === "both"
        ? "Visual and imaging"
        : specs.filterUse === "visual"
          ? "Visual"
          : "Imaging",
    );
  }
  if (specs.bandpassNm !== undefined) {
    push("Bandpass", `${specs.bandpassNm} nm`);
  }
  if (specs.filterMount) push("Mount size", specs.filterMount);

  if (specs.sensorModel) push("Sensor", specs.sensorModel);
  if (specs.sensorType) push("Sensor type", specs.sensorType);
  if (specs.sensorWidthMm !== undefined && specs.sensorHeightMm !== undefined) {
    push(
      "Sensor size",
      `${specs.sensorWidthMm} × ${specs.sensorHeightMm} mm`,
    );
  }
  if (specs.resolutionX !== undefined && specs.resolutionY !== undefined) {
    push("Resolution", `${specs.resolutionX} × ${specs.resolutionY} px`);
  }
  if (specs.pixelSizeUm !== undefined) {
    push("Pixel size", `${specs.pixelSizeUm} µm`);
  }
  if (specs.bitDepth !== undefined) push("Bit depth", `${specs.bitDepth} bit`);
  if (specs.cooled !== undefined) {
    push("Cooling", specs.cooled ? "Yes" : "No");
  }
  if (specs.interface) push("Interface", specs.interface);

  if (specs.mountType) push("Mount type", MOUNT_TYPE_LABELS[specs.mountType]);
  if (specs.payloadKg !== undefined) {
    push("Payload", `${specs.payloadKg} kg (manufacturer)`);
  }
  if (specs.goto !== undefined) push("GoTo", specs.goto ? "Yes" : "No");
  if (specs.tracking !== undefined) {
    push("Tracking", specs.tracking ? "Yes" : "No");
  }
  if (specs.controlInterfaces?.length) {
    push("Control", specs.controlInterfaces.join(", "));
  }
  if (specs.powerRequirement) push("Power", specs.powerRequirement);
  if (specs.weightKg !== undefined) push("Weight", formatKilograms(specs.weightKg));

  if (specs.magnification !== undefined) {
    push("Magnification", `${specs.magnification}×`);
  }
  if (specs.prismType) {
    push("Prisms", specs.prismType === "porro" ? "Porro" : "Roof");
  }
  if (specs.fieldOfViewDegrees !== undefined) {
    push("Field of view", formatDegrees(specs.fieldOfViewDegrees, 1));
  }
  if (specs.tripodCompatible !== undefined) {
    push("Tripod socket", specs.tripodCompatible ? "Yes" : "No");
  }
  if (specs.accessoryKind && ACCESSORY_KIND_SET.has(specs.accessoryKind)) {
    push("Accessory type", ACCESSORY_KIND_LABELS[specs.accessoryKind]);
  }
  if (specs.weightGrams !== undefined) {
    push("Weight", `${specs.weightGrams} g`);
  }

  return rows;
}

export function verificationLabel(status: VerificationStatus): string {
  return VERIFICATION_LABELS[status];
}

export const COMPATIBILITY_LABELS: Record<CompatibilityStatus, string> = {
  confirmed: "Confirmed fit",
  potential: "Possible, with unknowns",
  unknown: "Compatibility unknown",
  incompatible: "Not compatible",
};

export const COMPATIBILITY_TONE: Record<CompatibilityStatus, string> = {
  confirmed:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  potential: "border-observatory-gold/40 bg-observatory-gold/10 text-observatory-gold",
  unknown: "border-observatory-line bg-observatory-800 text-observatory-muted",
  incompatible:
    "border-observatory-blocked/40 bg-observatory-blocked/10 text-observatory-blocked",
};

/** Compact one-line summary of a record's provenance for a list row. */
export function provenanceLine(record: CatalogRecord): string {
  return `${record.source.name} · ${verificationLabel(record.verification)}`;
}

export function designLabel(design: TelescopeDesign): string {
  return TELESCOPE_DESIGN_LABELS[design];
}
