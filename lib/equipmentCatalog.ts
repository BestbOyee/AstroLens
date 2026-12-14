/**
 * Unified equipment catalog model (Phase D).
 *
 * One record type covers every category. Category-specific specifications are
 * optional fields on `EquipmentSpecs` rather than a per-category class, because
 * the catalog, the personal collection, and the configuration editor all need to
 * read and validate the same record.
 *
 * Rules that matter:
 * - Canonical units are millimetres, degrees, grams, kilograms, and US dollars
 *   are deliberately absent (no reliable price source).
 * - A derived value (focal ratio, magnification, true field, exit pupil, image
 *   scale) is never stored. It is computed from the primary values, so it cannot
 *   contradict them.
 * - A missing specification stays missing. Nothing here fills a gap with a
 *   default, and no field is guessed.
 */

import { getFocalRatio } from "@/lib/optics";

export const EQUIPMENT_CATEGORIES = [
  "telescope",
  "eyepiece",
  "barlow",
  "reducer",
  "filter",
  "camera",
  "mount",
  "binocular",
  "accessory",
] as const;

export type EquipmentCategory = (typeof EQUIPMENT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  telescope: "Telescopes",
  eyepiece: "Eyepieces",
  barlow: "Barlow lenses",
  reducer: "Reducers & flatteners",
  filter: "Filters",
  camera: "Cameras",
  mount: "Mounts",
  binocular: "Binoculars",
  accessory: "Accessories",
};

export const TELESCOPE_DESIGNS = [
  "achromatic-refractor",
  "apochromatic-refractor",
  "refractor",
  "newtonian",
  "dobsonian",
  "schmidt-cassegrain",
  "maksutov-cassegrain",
  "ritchey-chretien",
  "other",
] as const;

export type TelescopeDesign = (typeof TELESCOPE_DESIGNS)[number];

export const TELESCOPE_DESIGN_LABELS: Record<TelescopeDesign, string> = {
  "achromatic-refractor": "Achromatic refractor",
  "apochromatic-refractor": "Apochromatic refractor",
  refractor: "Refractor",
  newtonian: "Newtonian reflector",
  dobsonian: "Dobsonian reflector",
  "schmidt-cassegrain": "Schmidt-Cassegrain",
  "maksutov-cassegrain": "Maksutov-Cassegrain",
  "ritchey-chretien": "Ritchey-Chrétien",
  other: "Other optical design",
};

export const EYEPIECE_DESIGNS = [
  "plossl",
  "orthoscopic",
  "kellner",
  "erfle",
  "wide-angle",
  "ultra-wide-angle",
  "long-eye-relief",
  "zoom",
  "other",
] as const;

export type EyepieceDesign = (typeof EYEPIECE_DESIGNS)[number];

export const EYEPIECE_DESIGN_LABELS: Record<EyepieceDesign, string> = {
  plossl: "Plössl",
  orthoscopic: "Orthoscopic",
  kellner: "Kellner",
  erfle: "Erfle",
  "wide-angle": "Wide-angle",
  "ultra-wide-angle": "Ultra-wide-angle",
  "long-eye-relief": "Long eye relief",
  zoom: "Zoom",
  other: "Other design",
};

/** Barrel sizes in inches. 0.965, 1.25 and 2 are the common amateur sizes. */
export const BARREL_SIZES = [0.965, 1.25, 2] as const;

export type BarrelSize = (typeof BARREL_SIZES)[number];

export const FILTER_KINDS = [
  "uhc",
  "oiii",
  "h-beta",
  "light-pollution",
  "neutral-density",
  "lunar",
  "colour",
  "luminance",
  "red",
  "green",
  "blue",
  "hydrogen-alpha",
  "sulfur-ii",
  "other",
] as const;

export type FilterKind = (typeof FILTER_KINDS)[number];

export const MOUNT_TYPES = [
  "alt-azimuth",
  "dobsonian",
  "equatorial",
  "german-equatorial",
  "fork",
  "goto",
  "star-tracker",
  "other",
] as const;

export type MountType = (typeof MOUNT_TYPES)[number];

export const ACCESSORY_KINDS = [
  "finderscope",
  "red-dot-finder",
  "tripod",
  "power-supply",
  "dew-heater",
  "dew-shield",
  "collimation-tool",
  "observing-chair",
  "adapter",
  "diagonal",
  "extender",
  "other",
] as const;

export type AccessoryKind = (typeof ACCESSORY_KINDS)[number];

/**
 * How much checking a record has had. `manufacturer-listed` means the values
 * were transcribed from a manufacturer specification, which is the strongest
 * claim this build makes; nothing was re-verified against a live page.
 */
export const VERIFICATION_STATUSES = [
  "manufacturer-listed",
  "third-party",
  "unverified",
  "user-entered",
] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  "manufacturer-listed": "Manufacturer listing (not re-verified)",
  "third-party": "Third-party source",
  unverified: "Unverified",
  "user-entered": "Your entry",
};

export interface EquipmentSource {
  /** Where the values came from, in words. */
  name: string;
  url?: string;
  /** ISO date the values were transcribed, when known. */
  retrieved?: string;
  /** Unresolved conflicts or caveats for this record. */
  note?: string;
}

export interface EquipmentSpecs {
  /** Aperture of a telescope, binocular, or other optical instrument. */
  apertureMm?: number;
  focalLengthMm?: number;

  telescopeDesign?: TelescopeDesign;
  centralObstructionPercent?: number;
  opticalCoating?: string;
  tubeLengthMm?: number;
  tubeWeightKg?: number;
  /** The manufacturer's own quoted figure; never derived here. */
  limitingMagnitudeStated?: number;
  /** Dawes limit as quoted by the source, in arcseconds. */
  resolutionArcsecStated?: number;
  /**
   * Largest barrel the focuser accepts, in inches. Kept for focuser checks;
   * it is not the diagonal size.
   */
  focuserBarrelInches?: BarrelSize;
  focuserType?: string;
  mountCompatibility?: string[];

  eyepieceDesign?: EyepieceDesign;
  apparentFieldDegrees?: number;
  eyeReliefMm?: number;
  barrelInches?: BarrelSize;
  /** Physical field stop, in millimetres, when the maker publishes one. */
  fieldStopMm?: number;
  /** [min, max] focal length for a zoom eyepiece. */
  zoomRangeMm?: [number, number];

  /** Barlow magnification, e.g. 2 for 2×. */
  barlowFactor?: number;
  /** Reducer factor below 1, e.g. 0.8. */
  reducerFactor?: number;
  /**
   * Focal-length factor of an extender or other accessory, above 1 to lengthen
   * and below 1 to shorten. Separate from Barlow and reducer fields so a
   * combined train can be read honestly.
   */
  opticalFactor?: number;
  compatibleDesigns?: TelescopeDesign[];

  filterKind?: FilterKind;
  filterUse?: "visual" | "imaging" | "both";
  bandpassNm?: number;
  filterMount?: string;

  sensorModel?: string;
  sensorType?: "CMOS" | "CCD" | "DSLR" | "Mirrorless";
  sensorWidthMm?: number;
  sensorHeightMm?: number;
  resolutionX?: number;
  resolutionY?: number;
  pixelSizeUm?: number;
  bitDepth?: number;
  cooled?: boolean;
  interface?: string;

  mountType?: MountType;
  payloadKg?: number;
  goto?: boolean;
  tracking?: boolean;
  controlInterfaces?: string[];
  weightKg?: number;
  powerRequirement?: string;

  prismType?: "porro" | "roof";
  /** Fixed magnification, used by binoculars. */
  magnification?: number;
  fieldOfViewDegrees?: number;
  tripodCompatible?: boolean;

  accessoryKind?: AccessoryKind;
  weightGrams?: number;
}

export interface CatalogRecord {
  /** Stable slug, `manufacturer-model`. Never reused for another product. */
  id: string;
  category: EquipmentCategory;
  /** Product type in the manufacturer's words, e.g. "Dobsonian". */
  productType: string;
  manufacturer: string;
  name: string;
  model?: string;
  description: string;
  specs: EquipmentSpecs;
  source: EquipmentSource;
  verification: VerificationStatus;
  imageUrl?: string;
}

const LIMITS = {
  apertureMm: [20, 1200],
  /** Telescope tube focal length. */
  focalLengthMm: [80, 12_000],
  /** Eyepiece focal length. */
  eyepieceFocalLengthMm: [1, 100],
  barrel: [0.9, 2.1],
  apparentField: [20, 130],
  eyeRelief: [3, 45],
  fieldStopMm: [0.1, 60],
  opticalFactor: [0.2, 8],
  barlow: [1.1, 6],
  reducer: [0.4, 0.99],
  sensorMm: [1, 70],
  pixelSizeUm: [1, 30],
  resolution: [64, 20_000],
  payloadKg: [0.5, 500],
  tubeWeightKg: [0.1, 300],
} as const;

function within(value: number, [min, max]: readonly [number, number]): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

function isPositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/**
 * Category-specific consistency checks. Returns human-readable problems; an
 * empty array means the record is internally consistent.
 *
 * A specification that is absent is not a problem: missing data stays missing.
 */
export function validateSpecs(
  category: EquipmentCategory,
  specs: EquipmentSpecs,
): string[] {
  const problems: string[] = [];

  if (specs.apertureMm !== undefined && !within(specs.apertureMm, LIMITS.apertureMm)) {
    problems.push("Aperture must be between 20 mm and 1200 mm.");
  }
  if (specs.focalLengthMm !== undefined) {
    if (category === "eyepiece") {
      if (!within(specs.focalLengthMm, LIMITS.eyepieceFocalLengthMm)) {
        problems.push("An eyepiece focal length must be between 1 mm and 100 mm.");
      }
    } else if (
      (category === "telescope" || category === "binocular") &&
      !within(specs.focalLengthMm, LIMITS.focalLengthMm)
    ) {
      problems.push("Focal length must be between 80 mm and 12 000 mm.");
    }
  }
  if (
    specs.apparentFieldDegrees !== undefined &&
    !within(specs.apparentFieldDegrees, LIMITS.apparentField)
  ) {
    problems.push("Apparent field must be between 20° and 130°.");
  }
  if (
    specs.eyeReliefMm !== undefined &&
    !within(specs.eyeReliefMm, LIMITS.eyeRelief)
  ) {
    problems.push("Eye relief must be between 3 mm and 45 mm.");
  }
  if (
    specs.fieldStopMm !== undefined &&
    !within(specs.fieldStopMm, LIMITS.fieldStopMm)
  ) {
    problems.push("An eyepiece field stop must be between 0.1 mm and 60 mm.");
  }
  if (
    specs.opticalFactor !== undefined &&
    !within(specs.opticalFactor, LIMITS.opticalFactor)
  ) {
    problems.push("An optical factor must be between 0.2× and 8×.");
  }
  if (
    specs.barrelInches !== undefined &&
    !within(specs.barrelInches, LIMITS.barrel)
  ) {
    problems.push("Barrel size must be 0.965, 1.25, or 2 inches.");
  }
  if (
    specs.focuserBarrelInches !== undefined &&
    !within(specs.focuserBarrelInches, LIMITS.barrel)
  ) {
    problems.push("Focuser barrel must be 0.965, 1.25, or 2 inches.");
  }
  if (specs.barlowFactor !== undefined && !within(specs.barlowFactor, LIMITS.barlow)) {
    problems.push("A Barlow factor must be between 1.1× and 6×.");
  }
  if (specs.reducerFactor !== undefined && !within(specs.reducerFactor, LIMITS.reducer)) {
    problems.push("A reducer factor must be between 0.4× and 0.99×.");
  }
  if (specs.pixelSizeUm !== undefined && !within(specs.pixelSizeUm, LIMITS.pixelSizeUm)) {
    problems.push("Pixel size must be between 1 µm and 30 µm.");
  }
  if (specs.payloadKg !== undefined && !within(specs.payloadKg, LIMITS.payloadKg)) {
    problems.push("Payload capacity must be between 0.5 kg and 500 kg.");
  }
  if (
    specs.tubeWeightKg !== undefined &&
    !within(specs.tubeWeightKg, LIMITS.tubeWeightKg)
  ) {
    problems.push("Tube weight must be between 0.1 kg and 300 kg.");
  }

  if (specs.zoomRangeMm !== undefined) {
    const [min, max] = specs.zoomRangeMm;

    if (!isPositive(min) || !isPositive(max) || min >= max) {
      problems.push("A zoom range needs a lower focal length below the upper one.");
    }
  }

  if (category === "telescope" || category === "binocular") {
    if (specs.apertureMm === undefined && category === "telescope") {
      problems.push("A telescope needs an aperture.");
    }
    if (specs.focalLengthMm === undefined && category === "telescope") {
      problems.push("A telescope needs a focal length.");
    }
  }

  if (category === "eyepiece") {
    const zoom = specs.zoomRangeMm;

    if (specs.focalLengthMm === undefined && zoom === undefined) {
      problems.push("An eyepiece needs a focal length or a zoom range.");
    }
    if (specs.apparentFieldDegrees === undefined) {
      problems.push("An eyepiece needs an apparent field of view.");
    }
    if (specs.barrelInches === undefined) {
      problems.push("An eyepiece needs a barrel size.");
    }
  }

  if (category === "barlow" && specs.barlowFactor === undefined) {
    problems.push("A Barlow lens needs a magnification factor.");
  }

  if (category === "reducer" && specs.reducerFactor === undefined) {
    problems.push("A reducer needs a reduction factor.");
  }

  if (category === "filter") {
    if (specs.filterKind === undefined) problems.push("A filter needs a kind.");
    if (specs.filterUse === undefined) problems.push("A filter needs an intended use.");
  }

  if (category === "camera") {
    const hasSensor =
      specs.sensorWidthMm !== undefined &&
      specs.sensorHeightMm !== undefined &&
      specs.resolutionX !== undefined &&
      specs.resolutionY !== undefined &&
      specs.pixelSizeUm !== undefined;

    if (
      specs.sensorWidthMm !== undefined &&
      !within(specs.sensorWidthMm, LIMITS.sensorMm)
    ) {
      problems.push("Sensor width must be between 1 mm and 70 mm.");
    }
    if (
      specs.sensorHeightMm !== undefined &&
      !within(specs.sensorHeightMm, LIMITS.sensorMm)
    ) {
      problems.push("Sensor height must be between 1 mm and 70 mm.");
    }
    if (
      specs.resolutionX !== undefined &&
      !within(specs.resolutionX, LIMITS.resolution)
    ) {
      problems.push("Horizontal resolution must be between 64 and 20 000 pixels.");
    }
    if (
      specs.resolutionY !== undefined &&
      !within(specs.resolutionY, LIMITS.resolution)
    ) {
      problems.push("Vertical resolution must be between 64 and 20 000 pixels.");
    }

    // When all five values are present they must describe the same sensor. A
    // 5% tolerance absorbs rounded published figures; a larger gap is a real
    // conflict, so the record is rejected instead of picking one value.
    if (hasSensor) {
      const widthFromPixels = (specs.resolutionX! * specs.pixelSizeUm!) / 1000;
      const heightFromPixels = (specs.resolutionY! * specs.pixelSizeUm!) / 1000;
      const widthError = Math.abs(widthFromPixels - specs.sensorWidthMm!) / specs.sensorWidthMm!;
      const heightError = Math.abs(heightFromPixels - specs.sensorHeightMm!) / specs.sensorHeightMm!;

      if (widthError > 0.05 || heightError > 0.05) {
        problems.push(
          "Sensor size disagrees with the pixel count and pixel size.",
        );
      }
    }
  }

  if (category === "mount" && specs.mountType === undefined) {
    problems.push("A mount needs a mount type.");
  }

  return problems;
}

/**
 * Derived optical values live in `lib/optics.ts` (Phase E). They are re-exported
 * here so the Phase D catalog API keeps one implementation behind one name.
 */
export {
  getDawesLimitArcsec,
  getEffectiveFocalLength,
  getExitPupilMm,
  getFieldStopTrueFieldOfViewDegrees,
  getFocalRatio,
  getImageScaleArcsecPerPixel,
  getImagingFieldOfViewDegrees,
  getLightGatheringAreaCm2,
  getLightGatheringRatio,
  getLimitingMagnitudeEstimate,
  getMagnification,
  getRayleighLimitArcsec,
  getTrueFieldOfViewDegrees,
} from "@/lib/optics";

// --- compatibility --------------------------------------------------------

export type CompatibilityStatus =
  | "confirmed"
  | "potential"
  | "unknown"
  | "incompatible";

export interface CompatibilityResult {
  status: CompatibilityStatus;
  /** One line per check that ran, with its outcome. */
  checks: Array<{
    label: string;
    status: CompatibilityStatus;
    detail: string;
  }>;
}

function barrelLabel(inches: number): string {
  return `${inches} in`;
}

/**
 * Check the parts of a configuration that can be checked from present data.
 *
 * The four statuses are deliberate: `confirmed` needs every rule to have data
 * and pass; `potential` means some rules passed while others had no data;
 * `unknown` means nothing could be checked; `incompatible` means one rule
 * actually fails. A shared barrel size alone never earns `confirmed`.
 */
export function assessCompatibility({
  telescope,
  eyepiece,
  barlow,
  reducer,
  filters,
  camera,
  mount,
}: {
  telescope?: EquipmentSpecs | null;
  eyepiece?: EquipmentSpecs | null;
  barlow?: EquipmentSpecs | null;
  reducer?: EquipmentSpecs | null;
  filters?: EquipmentSpecs[];
  camera?: EquipmentSpecs | null;
  mount?: EquipmentSpecs | null;
}): CompatibilityResult {
  const checks: CompatibilityResult["checks"] = [];

  const focuser = telescope?.focuserBarrelInches;

  if (telescope && eyepiece) {
    if (focuser !== undefined && eyepiece.barrelInches !== undefined) {
      const fits = eyepiece.barrelInches <= focuser;
      checks.push({
        label: "Eyepiece barrel",
        status: fits ? "confirmed" : "incompatible",
        detail: fits
          ? `A ${barrelLabel(eyepiece.barrelInches)} eyepiece fits a ${barrelLabel(focuser)} focuser.`
          : `A ${barrelLabel(eyepiece.barrelInches)} eyepiece does not fit a ${barrelLabel(focuser)} focuser.`,
      });
    } else {
      checks.push({
        label: "Eyepiece barrel",
        status: "unknown",
        detail: "The focuser or eyepiece barrel size is not recorded.",
      });
    }
  }

  if (barlow && eyepiece) {
    if (
      barlow.barrelInches !== undefined &&
      eyepiece.barrelInches !== undefined
    ) {
      const fits = barlow.barrelInches <= eyepiece.barrelInches;
      checks.push({
        label: "Barlow barrel",
        status: fits ? "confirmed" : "incompatible",
        detail: fits
          ? `The Barlow takes eyepieces up to ${barrelLabel(barlow.barrelInches)}.`
          : `The Barlow is ${barrelLabel(barlow.barrelInches)} and the eyepiece is ${barrelLabel(eyepiece.barrelInches)}.`,
      });
    } else {
      checks.push({
        label: "Barlow barrel",
        status: "unknown",
        detail: "The Barlow or eyepiece barrel size is not recorded.",
      });
    }

    if (focuser !== undefined && barlow.barrelInches !== undefined) {
      const fits = barlow.barrelInches <= focuser;
      checks.push({
        label: "Barlow in focuser",
        status: fits ? "confirmed" : "incompatible",
        detail: fits
          ? `A ${barrelLabel(barlow.barrelInches)} Barlow fits the focuser.`
          : `A ${barrelLabel(barlow.barrelInches)} Barlow does not fit the focuser.`,
      });
    }
  }

  for (const filter of filters ?? []) {
    const mountSize = filter.filterMount;

    if (mountSize === undefined || eyepiece?.barrelInches === undefined) {
      checks.push({
        label: "Filter mount",
        status: "unknown",
        detail: "The filter mount or the eyepiece barrel size is not recorded.",
      });
      continue;
    }

    const numeric = Number.parseFloat(mountSize);

    if (!Number.isFinite(numeric)) {
      checks.push({
        label: "Filter mount",
        status: "unknown",
        detail: `Filter mount "${mountSize}" is not a barrel size, so it cannot be checked against the eyepiece.`,
      });
      continue;
    }

    const fits = numeric <= eyepiece.barrelInches;
    checks.push({
      label: "Filter mount",
      status: fits ? "confirmed" : "incompatible",
      detail: fits
        ? `A ${mountSize} in filter fits a ${barrelLabel(eyepiece.barrelInches)} eyepiece.`
        : `A ${mountSize} in filter does not fit a ${barrelLabel(eyepiece.barrelInches)} eyepiece.`,
    });
  }

  if (reducer && telescope) {
    const listed = reducer.compatibleDesigns;

    if (!listed || listed.length === 0 || !telescope.telescopeDesign) {
      checks.push({
        label: "Reducer fit",
        status: "unknown",
        detail: "The reducer does not list compatible optical designs.",
      });
    } else {
      const fits = listed.includes(telescope.telescopeDesign);
      checks.push({
        label: "Reducer fit",
        status: fits ? "confirmed" : "incompatible",
        detail: fits
          ? "The reducer lists this optical design as compatible."
          : "The reducer does not list this optical design as compatible.",
      });
    }
  }

  if (camera && !telescope) {
    checks.push({
      label: "Camera fit",
      status: "unknown",
      detail: "A camera needs a telescope or lens before it can be checked.",
    });
  }

  if (mount) {
    const load = (telescope?.tubeWeightKg ?? 0) + (camera?.weightGrams ?? 0) / 1000;

    if (mount.payloadKg === undefined || load === 0) {
      checks.push({
        label: "Mount payload",
        status: "unknown",
        detail: "The payload capacity or the carried weight is not recorded.",
      });
    } else if (load > mount.payloadKg) {
      checks.push({
        label: "Mount payload",
        status: "incompatible",
        detail: `${load.toFixed(1)} kg is above the ${mount.payloadKg} kg payload.`,
      });
    } else {
      checks.push({
        label: "Mount payload",
        status: "potential",
        detail: `${load.toFixed(1)} kg is within the ${mount.payloadKg} kg payload. A stated capacity does not guarantee imaging performance.`,
      });
    }
  }

  if (checks.length === 0) {
    return {
      status: "unknown",
      checks,
    };
  }

  if (checks.some((check) => check.status === "incompatible")) {
    return { status: "incompatible", checks };
  }

  const allUnknown = checks.every((check) => check.status === "unknown");
  const allConfirmed = checks.every((check) => check.status === "confirmed");

  return {
    status: allUnknown ? "unknown" : allConfirmed ? "confirmed" : "potential",
    checks,
  };
}

// --- catalog lookup and search --------------------------------------------

export interface CatalogFilter {
  query?: string;
  category?: EquipmentCategory | null;
  design?: TelescopeDesign | null;
  minApertureMm?: number | null;
  maxApertureMm?: number | null;
  minFocalLengthMm?: number | null;
  maxFocalLengthMm?: number | null;
  sort?: "name" | "manufacturer" | "aperture-desc" | "focal-length-asc";
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Partial, case-insensitive match on manufacturer, name, model, and type. */
export function matchesEquipmentQuery(
  record: CatalogRecord,
  query: string,
): boolean {
  const needle = normalize(query);
  if (needle.length === 0) return true;

  const haystack = normalize(
    [record.manufacturer, record.name, record.model ?? "", record.productType]
      .join(" "),
  );

  return needle.split(" ").every((word) => haystack.includes(word));
}

export function filterCatalog(
  records: CatalogRecord[],
  filter: CatalogFilter,
): CatalogRecord[] {
  const result = records.filter((record) => {
    if (filter.category && record.category !== filter.category) return false;
    if (filter.design && record.specs.telescopeDesign !== filter.design) {
      return false;
    }

    const aperture = record.specs.apertureMm;
    if (filter.minApertureMm != null) {
      if (aperture === undefined || aperture < filter.minApertureMm) return false;
    }
    if (filter.maxApertureMm != null) {
      if (aperture === undefined || aperture > filter.maxApertureMm) return false;
    }

    const focalLength = record.specs.focalLengthMm;
    if (filter.minFocalLengthMm != null) {
      if (focalLength === undefined || focalLength < filter.minFocalLengthMm) {
        return false;
      }
    }
    if (filter.maxFocalLengthMm != null) {
      if (focalLength === undefined || focalLength > filter.maxFocalLengthMm) {
        return false;
      }
    }

    return matchesEquipmentQuery(record, filter.query ?? "");
  });

  const sort = filter.sort ?? "name";

  return [...result].sort((a, b) => {
    if (sort === "manufacturer") {
      return (
        a.manufacturer.localeCompare(b.manufacturer) ||
        a.name.localeCompare(b.name)
      );
    }
    if (sort === "aperture-desc") {
      return (b.specs.apertureMm ?? 0) - (a.specs.apertureMm ?? 0);
    }
    if (sort === "focal-length-asc") {
      return (a.specs.focalLengthMm ?? 0) - (b.specs.focalLengthMm ?? 0);
    }

    return a.name.localeCompare(b.name);
  });
}

/** One-line specification summary for a list row. */
export function summarizeSpecs(record: CatalogRecord): string {
  const { specs } = record;

  switch (record.category) {
    case "telescope": {
      const ratio = getFocalRatio(specs);
      return [
        specs.apertureMm ? `${specs.apertureMm} mm` : null,
        specs.focalLengthMm ? `${specs.focalLengthMm} mm` : null,
        ratio ? `f/${ratio.toFixed(1)}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "eyepiece":
      return [
        specs.zoomRangeMm
          ? `${specs.zoomRangeMm[0]}–${specs.zoomRangeMm[1]} mm`
          : specs.focalLengthMm
            ? `${specs.focalLengthMm} mm`
            : null,
        specs.apparentFieldDegrees ? `${specs.apparentFieldDegrees}°` : null,
        specs.barrelInches ? `${specs.barrelInches} in` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "barlow":
      return specs.barlowFactor ? `${specs.barlowFactor}×` : "Factor unknown";
    case "reducer":
      return specs.reducerFactor
        ? `${specs.reducerFactor}× reducer`
        : "Factor unknown";
    case "filter":
      return [specs.filterKind, specs.filterUse].filter(Boolean).join(" · ");
    case "camera":
      return [
        specs.sensorModel,
        specs.resolutionX && specs.resolutionY
          ? `${specs.resolutionX}×${specs.resolutionY}`
          : null,
        specs.pixelSizeUm ? `${specs.pixelSizeUm} µm` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "mount":
      return [
        specs.mountType,
        specs.payloadKg ? `${specs.payloadKg} kg payload` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    case "binocular":
      return [
        specs.apertureMm && specs.magnification
          ? `${specs.magnification}×${specs.apertureMm}`
          : specs.apertureMm
            ? `${specs.apertureMm} mm`
            : null,
        specs.fieldOfViewDegrees ? `${specs.fieldOfViewDegrees}° field` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    default:
      return specs.accessoryKind ?? "Accessory";
  }
}

