/**
 * Personal equipment and saved configurations (Phase D).
 *
 * Two separate things live here:
 *
 * - A **personal item** is something the observer added. It may point at a
 *   catalog record (`catalogId`) or be a custom entry. A catalog reference is
 *   not an ownership claim: `owned` is the user's own statement.
 * - A **configuration** is a reusable observing setup that references personal
 *   items. References are by personal item id, so renaming an item does not
 *   break a setup, and deleting an item clears only the slots that used it.
 *
 * The record is versioned and validated field by field; one bad item is dropped
 * without discarding the collection.
 */

import type { EquipmentCategory, EquipmentSpecs } from "@/lib/equipmentCatalog";
import {
  EQUIPMENT_CATEGORIES,
  TELESCOPE_DESIGNS,
  validateSpecs,
} from "@/lib/equipmentCatalog";
import type { CatalogRecord } from "@/lib/equipmentCatalog";
import {
  isKnownEyepieceId,
  isKnownTelescopeId,
} from "@/data/telescopes";

export const EQUIPMENT_COLLECTION_STORAGE_KEY = "astrolens-equipment-v1";
export const EQUIPMENT_COLLECTION_VERSION = 1;
export const PERSONAL_ITEMS_LIMIT = 200;
export const CONFIGURATIONS_LIMIT = 20;
const IMAGE_DATA_URL_LIMIT = 200_000;

export const OWNERSHIP_STATUSES = ["owned", "wanted", "sold", "loaned"] as const;
export type OwnershipStatus = (typeof OWNERSHIP_STATUSES)[number];

export const OWNERSHIP_LABELS: Record<OwnershipStatus, string> = {
  owned: "Owned",
  wanted: "Wanted",
  sold: "Sold",
  loaned: "Loaned out",
};

export const EQUIPMENT_CONDITIONS = [
  "new",
  "good",
  "fair",
  "needs-repair",
] as const;
export type EquipmentCondition = (typeof EQUIPMENT_CONDITIONS)[number];

export const CONDITION_LABELS: Record<EquipmentCondition, string> = {
  new: "New",
  good: "Good",
  fair: "Fair",
  "needs-repair": "Needs repair",
};

export interface PersonalEquipment {
  id: string;
  /** Catalog record this item came from, or null for a custom entry. */
  catalogId: string | null;
  category: EquipmentCategory;
  displayName: string;
  manufacturer?: string;
  ownership: OwnershipStatus;
  purchaseDate?: string;
  condition?: EquipmentCondition;
  notes?: string;
  /** Effective specifications: catalog values plus any user overrides. */
  specs: EquipmentSpecs;
  /** True when any specification value was entered or changed by the user. */
  specsAreCustom: boolean;
  /** Small downscaled image, stored as a data URL. */
  imageDataUrl?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EquipmentConfiguration {
  id: string;
  name: string;
  telescopeItemId: string | null;
  eyepieceItemId: string | null;
  barlowItemId: string | null;
  reducerItemId: string | null;
  filterItemIds: string[];
  mountItemId: string | null;
  cameraItemIds: string[];
  accessoryItemIds: string[];
  notes?: string;
  isDefault: boolean;
}

export interface EquipmentCollection {
  version: typeof EQUIPMENT_COLLECTION_VERSION;
  items: PersonalEquipment[];
  configurations: EquipmentConfiguration[];
  activeConfigurationId: string | null;
  /**
   * The observer's dark-adapted pupil diameter in millimetres, optional.
   * Without it, an exit-pupil comparison stays unknown instead of assuming one.
   */
  eyePupilMm?: number;
}

/** Plausible range for a dark-adapted human pupil, in millimetres. */
export const EYE_PUPIL_RANGE_MM: readonly [number, number] = [2, 8];

function parseEyePupilMm(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;

  return value >= EYE_PUPIL_RANGE_MM[0] && value <= EYE_PUPIL_RANGE_MM[1]
    ? Math.round(value * 10) / 10
    : undefined;
}

export const EMPTY_EQUIPMENT_COLLECTION: EquipmentCollection = {
  version: EQUIPMENT_COLLECTION_VERSION,
  items: [],
  configurations: [],
  activeConfigurationId: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | undefined {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim().slice(0, max)
    : undefined;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(parsed.getTime());
}

function oneOf<T extends string>(
  value: unknown,
  options: readonly T[],
): T | undefined {
  return typeof value === "string" && options.includes(value as T)
    ? (value as T)
    : undefined;
}

function sanitizeSpecs(
  category: EquipmentCategory,
  value: unknown,
): EquipmentSpecs {
  if (!isRecord(value)) return {};

  const numbers = (key: keyof EquipmentSpecs) => {
    const raw = value[key as string];
    return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
  };

  const specs: EquipmentSpecs = {};

  const assign = <K extends keyof EquipmentSpecs>(
    key: K,
    next: EquipmentSpecs[K] | undefined,
  ) => {
    if (next !== undefined) specs[key] = next;
  };

  assign("apertureMm", numbers("apertureMm"));
  assign("focalLengthMm", numbers("focalLengthMm"));
  assign("centralObstructionPercent", numbers("centralObstructionPercent"));
  assign("tubeLengthMm", numbers("tubeLengthMm"));
  assign("tubeWeightKg", numbers("tubeWeightKg"));
  assign("limitingMagnitudeStated", numbers("limitingMagnitudeStated"));
  assign("resolutionArcsecStated", numbers("resolutionArcsecStated"));
  assign("apparentFieldDegrees", numbers("apparentFieldDegrees"));
  assign("eyeReliefMm", numbers("eyeReliefMm"));
  assign("barlowFactor", numbers("barlowFactor"));
  assign("reducerFactor", numbers("reducerFactor"));
  assign("bandpassNm", numbers("bandpassNm"));
  assign("sensorWidthMm", numbers("sensorWidthMm"));
  assign("sensorHeightMm", numbers("sensorHeightMm"));
  assign("resolutionX", numbers("resolutionX"));
  assign("resolutionY", numbers("resolutionY"));
  assign("pixelSizeUm", numbers("pixelSizeUm"));
  assign("bitDepth", numbers("bitDepth"));
  assign("payloadKg", numbers("payloadKg"));
  assign("magnification", numbers("magnification"));
  assign("fieldOfViewDegrees", numbers("fieldOfViewDegrees"));
  assign("weightGrams", numbers("weightGrams"));
  assign("weightKg", numbers("weightKg"));

  assign("telescopeDesign", oneOf(value.telescopeDesign, [
    "achromatic-refractor",
    "apochromatic-refractor",
    "refractor",
    "newtonian",
    "dobsonian",
    "schmidt-cassegrain",
    "maksutov-cassegrain",
    "ritchey-chretien",
    "other",
  ] as const));
  assign("eyepieceDesign", oneOf(value.eyepieceDesign, [
    "plossl",
    "orthoscopic",
    "kellner",
    "erfle",
    "wide-angle",
    "ultra-wide-angle",
    "long-eye-relief",
    "zoom",
    "other",
  ] as const));
  assign("filterKind", oneOf(value.filterKind, [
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
  ] as const));
  assign("mountType", oneOf(value.mountType, [
    "alt-azimuth",
    "dobsonian",
    "equatorial",
    "german-equatorial",
    "fork",
    "goto",
    "star-tracker",
    "other",
  ] as const));
  assign("accessoryKind", oneOf(value.accessoryKind, [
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
  ] as const));
  assign("filterUse", oneOf(value.filterUse, [
    "visual",
    "imaging",
    "both",
  ] as const));
  assign("prismType", oneOf(value.prismType, ["porro", "roof"] as const));
  assign("sensorType", oneOf(value.sensorType, [
    "CMOS",
    "CCD",
    "DSLR",
    "Mirrorless",
  ] as const));

  assign(
    "barrelInches",
    typeof value.barrelInches === "number" &&
      [0.965, 1.25, 2].includes(value.barrelInches)
      ? (value.barrelInches as EquipmentSpecs["barrelInches"])
      : undefined,
  );
  assign(
    "focuserBarrelInches",
    typeof value.focuserBarrelInches === "number" &&
      [0.965, 1.25, 2].includes(value.focuserBarrelInches)
      ? (value.focuserBarrelInches as EquipmentSpecs["focuserBarrelInches"])
      : undefined,
  );

  if (Array.isArray(value.zoomRangeMm) && value.zoomRangeMm.length === 2) {
    const [min, max] = value.zoomRangeMm;

    if (
      typeof min === "number" &&
      Number.isFinite(min) &&
      typeof max === "number" &&
      Number.isFinite(max)
    ) {
      specs.zoomRangeMm = [min, max];
    }
  }

  if (typeof value.cooled === "boolean") specs.cooled = value.cooled;
  if (typeof value.goto === "boolean") specs.goto = value.goto;
  if (typeof value.tracking === "boolean") specs.tracking = value.tracking;
  if (typeof value.tripodCompatible === "boolean") {
    specs.tripodCompatible = value.tripodCompatible;
  }

  const sensorModel = text(value.sensorModel, 60);
  if (sensorModel) specs.sensorModel = sensorModel;

  const coating = text(value.opticalCoating, 80);
  if (coating) specs.opticalCoating = coating;
  const focuserType = text(value.focuserType, 80);
  if (focuserType) specs.focuserType = focuserType;
  const cameraInterface = text(value.interface, 80);
  if (cameraInterface) specs.interface = cameraInterface;
  const powerRequirement = text(value.powerRequirement, 80);
  if (powerRequirement) specs.powerRequirement = powerRequirement;

  const stringList = (raw: unknown): string[] | undefined => {
    if (!Array.isArray(raw)) return undefined;

    const entries = raw
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim().slice(0, 60))
      .filter((entry) => entry.length > 0)
      .slice(0, 10);

    return entries.length > 0 ? entries : undefined;
  };

  const mountCompatibility = stringList(value.mountCompatibility);
  if (mountCompatibility) specs.mountCompatibility = mountCompatibility;
  const controlInterfaces = stringList(value.controlInterfaces);
  if (controlInterfaces) specs.controlInterfaces = controlInterfaces;
  const compatibleDesigns = stringList(value.compatibleDesigns);
  if (compatibleDesigns) {
    const designs = compatibleDesigns.filter((entry) =>
      TELESCOPE_DESIGNS.includes(entry as never),
    );
    if (designs.length > 0) {
      specs.compatibleDesigns = designs as EquipmentSpecs["compatibleDesigns"];
    }
  }

  return specs;
}

function categoryOf(value: unknown): EquipmentCategory | undefined {
  return oneOf(value, EQUIPMENT_CATEGORIES);
}

function parseItem(value: unknown): PersonalEquipment | null {
  if (!isRecord(value)) return null;

  const id = text(value.id, 80);
  const category = categoryOf(value.category);
  const displayName = text(value.displayName, 80);
  const createdAt = text(value.createdAt, 40) ?? new Date(0).toISOString();
  const updatedAt = text(value.updatedAt, 40) ?? createdAt;

  if (!id || !category || !displayName) return null;

  const specs = sanitizeSpecs(category, value.specs);
  const imageDataUrl = text(value.imageDataUrl, IMAGE_DATA_URL_LIMIT);

  return {
    id,
    catalogId: text(value.catalogId, 80) ?? null,
    category,
    displayName,
    ...(text(value.manufacturer, 60)
      ? { manufacturer: text(value.manufacturer, 60) }
      : {}),
    ownership: oneOf(value.ownership, OWNERSHIP_STATUSES) ?? "owned",
    ...(isIsoDate(value.purchaseDate)
      ? { purchaseDate: value.purchaseDate }
      : {}),
    ...(oneOf(value.condition, EQUIPMENT_CONDITIONS)
      ? { condition: oneOf(value.condition, EQUIPMENT_CONDITIONS) }
      : {}),
    ...(text(value.notes, 500) ? { notes: text(value.notes, 500) } : {}),
    specs,
    specsAreCustom: value.specsAreCustom === true,
    ...(imageDataUrl && imageDataUrl.startsWith("data:image/")
      ? { imageDataUrl }
      : {}),
    active: value.active === true,
    createdAt,
    updatedAt,
  };
}

function idList(value: unknown, known: Set<string>): string[] {
  if (!Array.isArray(value)) return [];

  const result: string[] = [];

  for (const entry of value) {
    if (typeof entry !== "string") continue;
    if (!known.has(entry)) continue;
    if (result.includes(entry)) continue;
    result.push(entry);
  }

  return result;
}

function itemRef(value: unknown, known: Set<string>): string | null {
  return typeof value === "string" && known.has(value) ? value : null;
}

function parseConfiguration(
  value: unknown,
  itemIds: Set<string>,
): EquipmentConfiguration | null {
  if (!isRecord(value)) return null;

  const id = text(value.id, 80);
  const name = text(value.name, 80);

  if (!id || !name) return null;

  const filterItemIds = idList(value.filterItemIds, itemIds);
  const cameraItemIds = idList(value.cameraItemIds, itemIds);
  const accessoryItemIds = idList(value.accessoryItemIds, itemIds);

  return {
    id,
    name,
    telescopeItemId: itemRef(value.telescopeItemId, itemIds),
    eyepieceItemId: itemRef(value.eyepieceItemId, itemIds),
    barlowItemId: itemRef(value.barlowItemId, itemIds),
    reducerItemId: itemRef(value.reducerItemId, itemIds),
    filterItemIds,
    mountItemId: itemRef(value.mountItemId, itemIds),
    cameraItemIds,
    accessoryItemIds,
    ...(text(value.notes, 500) ? { notes: text(value.notes, 500) } : {}),
    isDefault: value.isDefault === true,
  };
}

/**
 * Validate a stored collection. Invalid items are dropped, references to
 * dropped items are cleared, and the active configuration must still exist.
 */
export function parseEquipmentCollection(value: unknown): EquipmentCollection {
  if (!isRecord(value)) return EMPTY_EQUIPMENT_COLLECTION;
  if (value.version !== EQUIPMENT_COLLECTION_VERSION) {
    return EMPTY_EQUIPMENT_COLLECTION;
  }

  const items: PersonalEquipment[] = [];
  const seen = new Set<string>();

  if (Array.isArray(value.items)) {
    for (const entry of value.items) {
      if (items.length >= PERSONAL_ITEMS_LIMIT) break;

      const item = parseItem(entry);
      if (!item || seen.has(item.id)) continue;

      seen.add(item.id);
      items.push(item);
    }
  }

  const itemIds = new Set(items.map((item) => item.id));
  const configurations: EquipmentConfiguration[] = [];
  const seenConfigurations = new Set<string>();

  if (Array.isArray(value.configurations)) {
    for (const entry of value.configurations) {
      if (configurations.length >= CONFIGURATIONS_LIMIT) break;

      const configuration = parseConfiguration(entry, itemIds);
      if (!configuration || seenConfigurations.has(configuration.id)) continue;

      seenConfigurations.add(configuration.id);
      configurations.push(configuration);
    }
  }

  // Only one setup can be the default.
  const defaultConfiguration = configurations.find((entry) => entry.isDefault);
  if (defaultConfiguration) {
    configurations.forEach((entry) => {
      entry.isDefault = entry.id === defaultConfiguration.id;
    });
  }

  const activeConfigurationId =
    typeof value.activeConfigurationId === "string" &&
    configurations.some((entry) => entry.id === value.activeConfigurationId)
      ? value.activeConfigurationId
      : null;

  const eyePupilMm = parseEyePupilMm(value.eyePupilMm);

  return {
    version: EQUIPMENT_COLLECTION_VERSION,
    items,
    configurations,
    activeConfigurationId,
    ...(eyePupilMm !== undefined ? { eyePupilMm } : {}),
  };
}

export function serializeEquipmentCollection(
  collection: EquipmentCollection,
): string {
  return JSON.stringify(collection);
}

export function createEquipmentId(prefix = "item"): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Copy the catalog values so later catalog edits do not rewrite history. */
export function personalSpecsFromCatalog(record: CatalogRecord): EquipmentSpecs {
  return { ...record.specs };
}

export interface AddItemInput {
  category: EquipmentCategory;
  displayName: string;
  manufacturer?: string;
  ownership?: OwnershipStatus;
  purchaseDate?: string;
  condition?: EquipmentCondition;
  notes?: string;
  specs: EquipmentSpecs;
  specsAreCustom?: boolean;
  imageDataUrl?: string;
  active?: boolean;
  catalogId?: string | null;
}

/**
 * Add a personal item. A catalog record the user already added is returned
 * instead of duplicated, so the same product cannot appear twice by accident.
 */
export function addPersonalItem(
  collection: EquipmentCollection,
  input: AddItemInput,
): {
  collection: EquipmentCollection;
  item: PersonalEquipment;
  duplicate: boolean;
  problems: string[];
} {
  const problems = validateSpecs(input.category, input.specs);

  const displayName = input.displayName.trim().slice(0, 80);
  if (displayName.length === 0) problems.push("A display name is required.");

  if (input.catalogId) {
    const existing = collection.items.find(
      (item) => item.catalogId === input.catalogId,
    );

    if (existing) {
      return {
        collection,
        item: existing,
        duplicate: true,
        problems: [],
      };
    }
  }

  if (problems.length > 0) {
    return {
      collection,
      item: {
        id: "",
        catalogId: input.catalogId ?? null,
        category: input.category,
        displayName,
        ownership: input.ownership ?? "owned",
        specs: input.specs,
        specsAreCustom: input.specsAreCustom ?? false,
        active: input.active ?? false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      duplicate: false,
      problems,
    };
  }

  if (collection.items.length >= PERSONAL_ITEMS_LIMIT) {
    return {
      collection,
      item: {
        id: "",
        catalogId: input.catalogId ?? null,
        category: input.category,
        displayName,
        ownership: input.ownership ?? "owned",
        specs: input.specs,
        specsAreCustom: input.specsAreCustom ?? false,
        active: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      duplicate: false,
      problems: [`A collection holds at most ${PERSONAL_ITEMS_LIMIT} items.`],
    };
  }

  const now = new Date().toISOString();
  const item: PersonalEquipment = {
    id: createEquipmentId(),
    catalogId: input.catalogId ?? null,
    category: input.category,
    displayName,
    ...(input.manufacturer ? { manufacturer: input.manufacturer } : {}),
    ownership: input.ownership ?? "owned",
    ...(input.purchaseDate ? { purchaseDate: input.purchaseDate } : {}),
    ...(input.condition ? { condition: input.condition } : {}),
    ...(input.notes ? { notes: input.notes.slice(0, 500) } : {}),
    specs: input.specs,
    specsAreCustom: input.specsAreCustom ?? false,
    ...(input.imageDataUrl ? { imageDataUrl: input.imageDataUrl } : {}),
    active: input.active ?? false,
    createdAt: now,
    updatedAt: now,
  };

  return {
    collection: { ...collection, items: [...collection.items, item] },
    item,
    duplicate: false,
    problems: [],
  };
}

export function updatePersonalItem(
  collection: EquipmentCollection,
  id: string,
  partial: Partial<Omit<PersonalEquipment, "id" | "createdAt">>,
): { collection: EquipmentCollection; problems: string[] } {
  const existing = collection.items.find((item) => item.id === id);

  if (!existing) {
    return { collection, problems: ["That item is not in the collection."] };
  }

  const category = partial.category ?? existing.category;
  const specs = partial.specs ?? existing.specs;
  const problems = validateSpecs(category, specs);

  if (
    partial.displayName !== undefined &&
    partial.displayName.trim().length === 0
  ) {
    problems.push("A display name is required.");
  }

  if (problems.length > 0) return { collection, problems };

  const items = collection.items.map((item) =>
    item.id === id
      ? {
          ...item,
          ...partial,
          displayName: (partial.displayName ?? item.displayName).trim().slice(0, 80),
          updatedAt: new Date().toISOString(),
        }
      : item,
  );

  return { collection: { ...collection, items }, problems: [] };
}

/** Remove an item and clear every configuration slot that referenced it. */
export function removePersonalItem(
  collection: EquipmentCollection,
  id: string,
): EquipmentCollection {
  const configurations = collection.configurations.map((configuration) => ({
    ...configuration,
    telescopeItemId:
      configuration.telescopeItemId === id ? null : configuration.telescopeItemId,
    eyepieceItemId:
      configuration.eyepieceItemId === id ? null : configuration.eyepieceItemId,
    barlowItemId:
      configuration.barlowItemId === id ? null : configuration.barlowItemId,
    reducerItemId:
      configuration.reducerItemId === id ? null : configuration.reducerItemId,
    mountItemId:
      configuration.mountItemId === id ? null : configuration.mountItemId,
    filterItemIds: configuration.filterItemIds.filter((entry) => entry !== id),
    cameraItemIds: configuration.cameraItemIds.filter((entry) => entry !== id),
    accessoryItemIds: configuration.accessoryItemIds.filter(
      (entry) => entry !== id,
    ),
  }));

  return {
    ...collection,
    items: collection.items.filter((item) => item.id !== id),
    configurations,
  };
}

/** Mark one item active and the others in its category inactive. */
export function setActiveItem(
  collection: EquipmentCollection,
  id: string | null,
): EquipmentCollection {
  if (id === null) {
    return {
      ...collection,
      items: collection.items.map((item) => ({ ...item, active: false })),
    };
  }

  const target = collection.items.find((item) => item.id === id);
  if (!target) return collection;

  return {
    ...collection,
    items: collection.items.map((item) => ({
      ...item,
      active: item.id === id,
    })),
  };
}

export type ConfigurationInput = Omit<EquipmentConfiguration, "id">;

export function addConfiguration(
  collection: EquipmentCollection,
  input: ConfigurationInput,
): {
  collection: EquipmentCollection;
  configuration: EquipmentConfiguration | null;
  problems: string[];
} {
  const name = input.name.trim().slice(0, 80);

  if (name.length === 0) {
    return {
      collection,
      configuration: null,
      problems: ["A setup needs a name."],
    };
  }

  if (collection.configurations.length >= CONFIGURATIONS_LIMIT) {
    return {
      collection,
      configuration: null,
      problems: [
        `You can save at most ${CONFIGURATIONS_LIMIT} setups. Remove one first.`,
      ],
    };
  }

  const configuration: EquipmentConfiguration = {
    ...input,
    id: createEquipmentId("setup"),
    name,
    isDefault: input.isDefault,
  };

  const configurations = input.isDefault
    ? collection.configurations.map((entry) => ({ ...entry, isDefault: false }))
    : collection.configurations;

  return {
    collection: {
      ...collection,
      configurations: [...configurations, configuration],
    },
    configuration,
    problems: [],
  };
}

export function updateConfiguration(
  collection: EquipmentCollection,
  id: string,
  partial: Partial<ConfigurationInput>,
): EquipmentCollection {
  const nextName = partial.name?.trim();

  if (nextName !== undefined && nextName.length === 0) return collection;

  const configurations = collection.configurations.map((entry) => {
    if (entry.id !== id) {
      return partial.isDefault ? { ...entry, isDefault: false } : entry;
    }

    return {
      ...entry,
      ...partial,
      ...(nextName !== undefined ? { name: nextName.slice(0, 80) } : {}),
      isDefault: partial.isDefault ?? entry.isDefault,
    };
  });

  return { ...collection, configurations };
}

export function removeConfiguration(
  collection: EquipmentCollection,
  id: string,
): EquipmentCollection {
  return {
    ...collection,
    configurations: collection.configurations.filter((entry) => entry.id !== id),
    activeConfigurationId:
      collection.activeConfigurationId === id
        ? null
        : collection.activeConfigurationId,
  };
}

/** Store, change, or clear the observer's pupil diameter. */
export function setEyePupilMm(
  collection: EquipmentCollection,
  value: number | null,
): EquipmentCollection {
  const parsed = parseEyePupilMm(value);

  if (parsed === undefined) {
    const rest = { ...collection };
    delete rest.eyePupilMm;

    return rest;
  }

  return { ...collection, eyePupilMm: parsed };
}

export function setActiveConfiguration(
  collection: EquipmentCollection,
  id: string | null,
): EquipmentCollection {
  if (id !== null && !collection.configurations.some((entry) => entry.id === id)) {
    return collection;
  }

  return { ...collection, activeConfigurationId: id };
}

export interface ResolvedConfiguration {
  telescope: PersonalEquipment | null;
  eyepiece: PersonalEquipment | null;
  barlow: PersonalEquipment | null;
  reducer: PersonalEquipment | null;
  mount: PersonalEquipment | null;
  filters: PersonalEquipment[];
  cameras: PersonalEquipment[];
  accessories: PersonalEquipment[];
}

/** Resolve a configuration's personal items, skipping anything deleted. */
export function resolveConfiguration(
  collection: EquipmentCollection,
  configuration: EquipmentConfiguration | null,
): ResolvedConfiguration {
  const byId = (id: string | null) =>
    (id ? collection.items.find((item) => item.id === id) : null) ?? null;

  const many = (ids: string[]) =>
    ids
      .map((id) => collection.items.find((item) => item.id === id))
      .filter((item): item is PersonalEquipment => item !== undefined);

  return {
    telescope: byId(configuration?.telescopeItemId ?? null),
    eyepiece: byId(configuration?.eyepieceItemId ?? null),
    barlow: byId(configuration?.barlowItemId ?? null),
    reducer: byId(configuration?.reducerItemId ?? null),
    mount: byId(configuration?.mountItemId ?? null),
    filters: many(configuration?.filterItemIds ?? []),
    cameras: many(configuration?.cameraItemIds ?? []),
    accessories: many(configuration?.accessoryItemIds ?? []),
  };
}

export function getActiveConfiguration(
  collection: EquipmentCollection,
): EquipmentConfiguration | null {
  return (
    collection.configurations.find(
      (entry) => entry.id === collection.activeConfigurationId,
    ) ?? null
  );
}

/**
 * Map a configuration onto the representative scoring ids.
 *
 * Phase D does not change the scoring model, so only a catalog telescope or
 * eyepiece that is also one of the shipped representative profiles can drive
 * `/sky`. Anything else returns null for that slot, and the caller must say so
 * instead of pretending the setup is being scored.
 */
export function representativeSelection(
  configuration: EquipmentConfiguration | null,
  items: PersonalEquipment[],
): { telescopeId: string | null; eyepieceId: string | null } {
  const find = (id: string | null) =>
    (id ? items.find((item) => item.id === id) : null) ?? null;

  const telescope = find(configuration?.telescopeItemId ?? null);
  const eyepiece = find(configuration?.eyepieceItemId ?? null);

  const telescopeId =
    telescope?.catalogId && isKnownTelescopeId(telescope.catalogId)
      ? telescope.catalogId
      : null;
  const eyepieceId =
    eyepiece?.catalogId && isKnownEyepieceId(eyepiece.catalogId)
      ? eyepiece.catalogId
      : null;

  return { telescopeId, eyepieceId };
}

/**
 * The previous settings record kept one telescope id and one eyepiece id. That
 * selection is preserved in settings and is not turned into a personal item,
 * because selecting a product is not the same as owning it.
 */
export function legacySelectionSummary({
  telescopeId,
  eyepieceId,
}: {
  telescopeId: string | null;
  eyepieceId: string | null;
}): string | null {
  if (!telescopeId) return null;

  return `Scoring still uses the earlier equipment selection (${telescopeId}${eyepieceId ? ` + ${eyepieceId}` : ""}). Add your equipment to manage setups.`;
}

// --- external store -------------------------------------------------------

const listeners = new Set<() => void>();

let cachedRaw: string | null | undefined;
let cachedValue: EquipmentCollection = EMPTY_EQUIPMENT_COLLECTION;

/** Parse failures must not escape the store read. */
function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function read(): EquipmentCollection {
  const raw =
    typeof window === "undefined"
      ? null
      : window.localStorage.getItem(EQUIPMENT_COLLECTION_STORAGE_KEY);

  if (raw === cachedRaw) return cachedValue;

  cachedRaw = raw;
  cachedValue = raw ? parseEquipmentCollection(parseJson(raw)) : EMPTY_EQUIPMENT_COLLECTION;

  return cachedValue;
}

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeToEquipment(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getEquipmentServerSnapshot(): EquipmentCollection {
  return EMPTY_EQUIPMENT_COLLECTION;
}

export function getEquipmentSnapshot(): EquipmentCollection {
  return read();
}

function write(collection: EquipmentCollection): void {
  if (typeof window === "undefined") return;

  try {
    if (collection.items.length === 0 && collection.configurations.length === 0) {
      window.localStorage.removeItem(EQUIPMENT_COLLECTION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        EQUIPMENT_COLLECTION_STORAGE_KEY,
        serializeEquipmentCollection(collection),
      );
    }
  } catch {
    // A full or blocked storage keeps the in-memory workflow usable.
  }

  cachedRaw = undefined;
  emit();
}

export function saveEquipmentCollection(collection: EquipmentCollection): void {
  write(collection);
}

export function clearEquipmentCollection(): void {
  write(EMPTY_EQUIPMENT_COLLECTION);
}
