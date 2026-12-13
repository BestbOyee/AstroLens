/**
 * Versioned, centralized AstroLens settings.
 *
 * The old observatory record and the separate saved-locations list are read
 * once and migrated into this shape. The old keys are never rewritten, so a
 * migration cannot destroy a working profile; the new key is the only one
 * written afterwards.
 *
 * Scientific inputs (location, horizon, Bortle class, equipment) and
 * presentation preferences live in the same record but never share setters:
 * changing a star colour cannot move a coordinate.
 */

import type { HorizonProfile, ObserverLocation } from "@/types/astronomy";

import {
  DEFAULT_EYEPIECE_ID,
  DEFAULT_TELESCOPE_ID,
  isKnownEyepieceId,
  isKnownTelescopeId,
} from "@/data/telescopes";
import { parseHorizonProfile } from "@/lib/horizonMeasurements";
import { parseObservatorySettings } from "@/lib/observatorySettings";
import { parseSavedLocations } from "@/lib/savedLocations";

export const APP_SETTINGS_STORAGE_KEY = "astrolens-settings-v2";
export const APP_SETTINGS_VERSION = 2;
export const PROFILES_LIMIT = 50;

export const DEFAULT_LOCATION: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const DEFAULT_HORIZON: HorizonProfile = { points: [] };
const DEFAULT_BORTLE_CLASS = 6;

export interface ObservatoryProfile {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  elevation: number;
  bortleClass: number;
  horizon: HorizonProfile;
  notes: string;
  timeZone?: string;
}

export type VisualPreset =
  | "beginner"
  | "observer"
  | "scientific"
  | "minimal"
  | "custom";

export type DistanceUnit = "ly" | "pc";
export type ApertureUnit = "mm" | "in";
export type AngularSizeUnit = "auto" | "deg" | "arcmin" | "arcsec";
export type TemperatureUnit = "c" | "f";
export type WindSpeedUnit = "kmh" | "mph" | "ms";
export type ElevationUnit = "m" | "ft";
export type TextSize = "normal" | "large" | "xlarge";
export type LabelContrast = "normal" | "high";
export type NavigationMode = "manual" | "motion";
export type InitialDirection = "north" | "east" | "south" | "west" | "zenith";

export type ObjectCategory = "planets" | "galaxies" | "nebulae" | "clusters";

export interface PlanetariumPreferences {
  preset: VisualPreset;
  limitingMagnitude: number;
  starBrightness: number;
  starSize: number;
  starColor: boolean;
  showStars: boolean;
  showStarNames: boolean;
  showObjectLabels: boolean;
  showConstellationLines: boolean;
  showConstellationNames: boolean;
  showGrid: boolean;
  showEquatorialGrid: boolean;
  showCardinalDirections: boolean;
  showZenith: boolean;
  showHorizon: boolean;
  showGround: boolean;
  objectVisibility: Record<ObjectCategory, boolean>;
}

export interface NavigationPreferences {
  defaultMode: NavigationMode;
  lookSensitivity: number;
  /** Exponential time constant for sensor smoothing, in seconds. */
  smoothing: number;
  defaultFov: number;
  initialDirection: InitialDirection;
  autoRecenter: boolean;
}

export interface UnitPreferences {
  distance: DistanceUnit;
  aperture: ApertureUnit;
  angularSize: AngularSizeUnit;
  temperature: TemperatureUnit;
  windSpeed: WindSpeedUnit;
  elevation: ElevationUnit;
}

export interface AccessibilityPreferences {
  textSize: TextSize;
  highContrast: boolean;
  reducedMotion: boolean;
  largeTouchTargets: boolean;
  labelContrast: LabelContrast;
}

export interface AppPreferences {
  planetarium: PlanetariumPreferences;
  navigation: NavigationPreferences;
  units: UnitPreferences;
  accessibility: AccessibilityPreferences;
}

export interface AppSettings {
  version: typeof APP_SETTINGS_VERSION;
  profiles: ObservatoryProfile[];
  activeProfileId: string | null;
  defaultProfileId: string | null;
  location: ObserverLocation;
  horizon: HorizonProfile;
  bortleClass: number;
  locationConfirmed: boolean;
  telescopeId: string | null;
  eyepieceId: string;
  preferences: AppPreferences;
}

export const DEFAULT_PLANETARIUM_PREFERENCES: PlanetariumPreferences = {
  preset: "observer",
  limitingMagnitude: 6,
  starBrightness: 1,
  starSize: 1,
  starColor: true,
  showStars: true,
  showStarNames: false,
  showObjectLabels: true,
  showConstellationLines: true,
  showConstellationNames: false,
  showGrid: false,
  showEquatorialGrid: false,
  showCardinalDirections: true,
  showZenith: true,
  showHorizon: true,
  showGround: true,
  objectVisibility: {
    planets: true,
    galaxies: true,
    nebulae: true,
    clusters: true,
  },
};

export const DEFAULT_NAVIGATION_PREFERENCES: NavigationPreferences = {
  defaultMode: "manual",
  lookSensitivity: 1,
  smoothing: 0.12,
  defaultFov: 75,
  initialDirection: "north",
  autoRecenter: true,
};

export const DEFAULT_UNIT_PREFERENCES: UnitPreferences = {
  distance: "ly",
  aperture: "mm",
  angularSize: "auto",
  temperature: "c",
  windSpeed: "kmh",
  elevation: "m",
};

export const DEFAULT_ACCESSIBILITY_PREFERENCES: AccessibilityPreferences = {
  textSize: "normal",
  highContrast: false,
  reducedMotion: false,
  largeTouchTargets: false,
  labelContrast: "normal",
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  planetarium: DEFAULT_PLANETARIUM_PREFERENCES,
  navigation: DEFAULT_NAVIGATION_PREFERENCES,
  units: DEFAULT_UNIT_PREFERENCES,
  accessibility: DEFAULT_ACCESSIBILITY_PREFERENCES,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  version: APP_SETTINGS_VERSION,
  profiles: [],
  activeProfileId: null,
  defaultProfileId: null,
  location: DEFAULT_LOCATION,
  horizon: DEFAULT_HORIZON,
  bortleClass: DEFAULT_BORTLE_CLASS,
  locationConfirmed: false,
  telescopeId: DEFAULT_TELESCOPE_ID,
  eyepieceId: DEFAULT_EYEPIECE_ID,
  preferences: DEFAULT_PREFERENCES,
};

export const VISUAL_PRESETS: Record<
  Exclude<VisualPreset, "custom">,
  PlanetariumPreferences
> = {
  beginner: {
    ...DEFAULT_PLANETARIUM_PREFERENCES,
    preset: "beginner",
    limitingMagnitude: 5,
    starBrightness: 1.1,
    starSize: 1.15,
    showStarNames: true,
    showConstellationLines: true,
    showConstellationNames: true,
    showGrid: false,
    showEquatorialGrid: false,
    showCardinalDirections: true,
    showZenith: true,
  },
  observer: {
    ...DEFAULT_PLANETARIUM_PREFERENCES,
    preset: "observer",
    limitingMagnitude: 6,
    showStarNames: false,
    showConstellationLines: true,
    showConstellationNames: true,
    showGrid: false,
  },
  scientific: {
    ...DEFAULT_PLANETARIUM_PREFERENCES,
    preset: "scientific",
    limitingMagnitude: 6.5,
    starBrightness: 0.9,
    starSize: 0.9,
    showStarNames: true,
    showConstellationLines: true,
    showConstellationNames: true,
    showGrid: true,
    showEquatorialGrid: true,
    showCardinalDirections: true,
    showZenith: true,
  },
  minimal: {
    ...DEFAULT_PLANETARIUM_PREFERENCES,
    preset: "minimal",
    limitingMagnitude: 4.5,
    starBrightness: 0.85,
    starSize: 0.9,
    showStarNames: false,
    showConstellationLines: false,
    showConstellationNames: false,
    showGrid: false,
    showEquatorialGrid: false,
    showCardinalDirections: false,
    showZenith: false,
    showGround: true,
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : fallback;
}

function boolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function oneOf<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
): T {
  return typeof value === "string" && options.includes(value as T)
    ? (value as T)
    : fallback;
}

function loadLocation(value: unknown): ObserverLocation {
  if (!isRecord(value)) return DEFAULT_LOCATION;

  const latitude = value.latitude;
  const longitude = value.longitude;

  if (
    typeof latitude !== "number" ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    typeof longitude !== "number" ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return DEFAULT_LOCATION;
  }

  return {
    latitude,
    longitude,
    elevation:
      typeof value.elevation === "number" && Number.isFinite(value.elevation)
        ? value.elevation
        : DEFAULT_LOCATION.elevation,
  };
}

function loadBortleClass(value: unknown): number {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 9
    ? value
    : DEFAULT_BORTLE_CLASS;
}

function loadProfile(value: unknown): ObservatoryProfile | null {
  if (!isRecord(value)) return null;

  const id = value.id;
  const name = value.name;

  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    typeof name !== "string" ||
    name.trim().length === 0
  ) {
    return null;
  }

  if (
    typeof value.latitude !== "number" ||
    !Number.isFinite(value.latitude) ||
    value.latitude < -90 ||
    value.latitude > 90 ||
    typeof value.longitude !== "number" ||
    !Number.isFinite(value.longitude) ||
    value.longitude < -180 ||
    value.longitude > 180
  ) {
    return null;
  }

  return {
    id: id.trim(),
    name: name.trim().slice(0, 60),
    latitude: value.latitude,
    longitude: value.longitude,
    elevation:
      typeof value.elevation === "number" && Number.isFinite(value.elevation)
        ? value.elevation
        : 0,
    bortleClass: loadBortleClass(value.bortleClass),
    horizon: parseHorizonProfile(value.horizon),
    notes: typeof value.notes === "string" ? value.notes.slice(0, 500) : "",
    ...(typeof value.timeZone === "string" && value.timeZone.length <= 64
      ? { timeZone: value.timeZone }
      : {}),
  };
}

export function parseProfiles(value: unknown): ObservatoryProfile[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const profiles: ObservatoryProfile[] = [];

  for (const entry of value) {
    if (profiles.length >= PROFILES_LIMIT) break;

    const profile = loadProfile(entry);

    if (!profile || seen.has(profile.id)) continue;

    seen.add(profile.id);
    profiles.push(profile);
  }

  return profiles;
}

function loadPlanetariumPreferences(value: unknown): PlanetariumPreferences {
  const raw = isRecord(value) ? value : {};
  const visibility = isRecord(raw.objectVisibility)
    ? raw.objectVisibility
    : {};

  return {
    preset: oneOf(
      raw.preset,
      ["beginner", "observer", "scientific", "minimal", "custom"] as const,
      DEFAULT_PLANETARIUM_PREFERENCES.preset,
    ),
    limitingMagnitude: finiteNumber(
      raw.limitingMagnitude,
      DEFAULT_PLANETARIUM_PREFERENCES.limitingMagnitude,
      3,
      6.5,
    ),
    starBrightness: finiteNumber(
      raw.starBrightness,
      DEFAULT_PLANETARIUM_PREFERENCES.starBrightness,
      0.5,
      1.5,
    ),
    starSize: finiteNumber(
      raw.starSize,
      DEFAULT_PLANETARIUM_PREFERENCES.starSize,
      0.6,
      1.6,
    ),
    starColor: boolean(
      raw.starColor,
      DEFAULT_PLANETARIUM_PREFERENCES.starColor,
    ),
    showStars: boolean(
      raw.showStars,
      DEFAULT_PLANETARIUM_PREFERENCES.showStars,
    ),
    showStarNames: boolean(
      raw.showStarNames,
      DEFAULT_PLANETARIUM_PREFERENCES.showStarNames,
    ),
    showObjectLabels: boolean(
      raw.showObjectLabels,
      DEFAULT_PLANETARIUM_PREFERENCES.showObjectLabels,
    ),
    showConstellationLines: boolean(
      raw.showConstellationLines,
      DEFAULT_PLANETARIUM_PREFERENCES.showConstellationLines,
    ),
    showConstellationNames: boolean(
      raw.showConstellationNames,
      DEFAULT_PLANETARIUM_PREFERENCES.showConstellationNames,
    ),
    showGrid: boolean(raw.showGrid, DEFAULT_PLANETARIUM_PREFERENCES.showGrid),
    showEquatorialGrid: boolean(
      raw.showEquatorialGrid,
      DEFAULT_PLANETARIUM_PREFERENCES.showEquatorialGrid,
    ),
    showCardinalDirections: boolean(
      raw.showCardinalDirections,
      DEFAULT_PLANETARIUM_PREFERENCES.showCardinalDirections,
    ),
    showZenith: boolean(
      raw.showZenith,
      DEFAULT_PLANETARIUM_PREFERENCES.showZenith,
    ),
    showHorizon: boolean(
      raw.showHorizon,
      DEFAULT_PLANETARIUM_PREFERENCES.showHorizon,
    ),
    showGround: boolean(
      raw.showGround,
      DEFAULT_PLANETARIUM_PREFERENCES.showGround,
    ),
    objectVisibility: {
      planets: boolean(
        visibility.planets,
        DEFAULT_PLANETARIUM_PREFERENCES.objectVisibility.planets,
      ),
      galaxies: boolean(
        visibility.galaxies,
        DEFAULT_PLANETARIUM_PREFERENCES.objectVisibility.galaxies,
      ),
      nebulae: boolean(
        visibility.nebulae,
        DEFAULT_PLANETARIUM_PREFERENCES.objectVisibility.nebulae,
      ),
      clusters: boolean(
        visibility.clusters,
        DEFAULT_PLANETARIUM_PREFERENCES.objectVisibility.clusters,
      ),
    },
  };
}

function loadNavigationPreferences(value: unknown): NavigationPreferences {
  const raw = isRecord(value) ? value : {};

  return {
    defaultMode: oneOf(
      raw.defaultMode,
      ["manual", "motion"] as const,
      DEFAULT_NAVIGATION_PREFERENCES.defaultMode,
    ),
    lookSensitivity: finiteNumber(
      raw.lookSensitivity,
      DEFAULT_NAVIGATION_PREFERENCES.lookSensitivity,
      0.4,
      2.5,
    ),
    smoothing: finiteNumber(
      raw.smoothing,
      DEFAULT_NAVIGATION_PREFERENCES.smoothing,
      0.02,
      0.5,
    ),
    defaultFov: finiteNumber(
      raw.defaultFov,
      DEFAULT_NAVIGATION_PREFERENCES.defaultFov,
      35,
      95,
    ),
    initialDirection: oneOf(
      raw.initialDirection,
      ["north", "east", "south", "west", "zenith"] as const,
      DEFAULT_NAVIGATION_PREFERENCES.initialDirection,
    ),
    autoRecenter: boolean(
      raw.autoRecenter,
      DEFAULT_NAVIGATION_PREFERENCES.autoRecenter,
    ),
  };
}

function loadUnitPreferences(value: unknown): UnitPreferences {
  const raw = isRecord(value) ? value : {};

  return {
    distance: oneOf(
      raw.distance,
      ["ly", "pc"] as const,
      DEFAULT_UNIT_PREFERENCES.distance,
    ),
    aperture: oneOf(
      raw.aperture,
      ["mm", "in"] as const,
      DEFAULT_UNIT_PREFERENCES.aperture,
    ),
    angularSize: oneOf(
      raw.angularSize,
      ["auto", "deg", "arcmin", "arcsec"] as const,
      DEFAULT_UNIT_PREFERENCES.angularSize,
    ),
    temperature: oneOf(
      raw.temperature,
      ["c", "f"] as const,
      DEFAULT_UNIT_PREFERENCES.temperature,
    ),
    windSpeed: oneOf(
      raw.windSpeed,
      ["kmh", "mph", "ms"] as const,
      DEFAULT_UNIT_PREFERENCES.windSpeed,
    ),
    elevation: oneOf(
      raw.elevation,
      ["m", "ft"] as const,
      DEFAULT_UNIT_PREFERENCES.elevation,
    ),
  };
}

function loadAccessibilityPreferences(
  value: unknown,
): AccessibilityPreferences {
  const raw = isRecord(value) ? value : {};

  return {
    textSize: oneOf(
      raw.textSize,
      ["normal", "large", "xlarge"] as const,
      DEFAULT_ACCESSIBILITY_PREFERENCES.textSize,
    ),
    highContrast: boolean(
      raw.highContrast,
      DEFAULT_ACCESSIBILITY_PREFERENCES.highContrast,
    ),
    reducedMotion: boolean(
      raw.reducedMotion,
      DEFAULT_ACCESSIBILITY_PREFERENCES.reducedMotion,
    ),
    largeTouchTargets: boolean(
      raw.largeTouchTargets,
      DEFAULT_ACCESSIBILITY_PREFERENCES.largeTouchTargets,
    ),
    labelContrast: oneOf(
      raw.labelContrast,
      ["normal", "high"] as const,
      DEFAULT_ACCESSIBILITY_PREFERENCES.labelContrast,
    ),
  };
}

export function parsePreferences(value: unknown): AppPreferences {
  const raw = isRecord(value) ? value : {};

  return {
    planetarium: loadPlanetariumPreferences(raw.planetarium),
    navigation: loadNavigationPreferences(raw.navigation),
    units: loadUnitPreferences(raw.units),
    accessibility: loadAccessibilityPreferences(raw.accessibility),
  };
}

/**
 * Validate a stored v2 record. Every field falls back independently, so one
 * corrupt preference does not wipe the observer's sites or equipment.
 */
export function parseAppSettings(value: unknown): AppSettings {
  if (!isRecord(value)) return DEFAULT_APP_SETTINGS;

  const profiles = parseProfiles(value.profiles);
  const activeProfileId =
    typeof value.activeProfileId === "string" &&
    profiles.some((profile) => profile.id === value.activeProfileId)
      ? value.activeProfileId
      : null;
  const defaultProfileId =
    typeof value.defaultProfileId === "string" &&
    profiles.some((profile) => profile.id === value.defaultProfileId)
      ? value.defaultProfileId
      : null;

  const active = profiles.find((profile) => profile.id === activeProfileId);

  return {
    version: APP_SETTINGS_VERSION,
    profiles,
    activeProfileId,
    defaultProfileId,
    // The active profile owns its scientific inputs. The working copy exists
    // for unsaved coordinates; it must not disagree with the selected site.
    location: active
      ? {
          latitude: active.latitude,
          longitude: active.longitude,
          elevation: active.elevation,
        }
      : loadLocation(value.location),
    horizon: active ? active.horizon : parseHorizonProfile(value.horizon),
    bortleClass: active
      ? active.bortleClass
      : loadBortleClass(value.bortleClass),
    locationConfirmed: active ? true : value.locationConfirmed === true,
    telescopeId: isKnownTelescopeId(value.telescopeId)
      ? value.telescopeId
      : DEFAULT_TELESCOPE_ID,
    eyepieceId: isKnownEyepieceId(value.eyepieceId)
      ? value.eyepieceId
      : DEFAULT_EYEPIECE_ID,
    preferences: parsePreferences(value.preferences),
  };
}

function sameSite(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): boolean {
  return (
    Math.abs(a.latitude - b.latitude) < 1e-4 &&
    Math.abs(a.longitude - b.longitude) < 1e-4
  );
}

/**
 * Convert the pre-v2 observatory record and saved-locations list into one
 * settings record. The old horizon belongs to the old active site, so it is
 * attached only to the profile that matches that site; other saved sites start
 * with an open horizon rather than inheriting an obstruction they never had.
 */
export function migrateLegacySettings({
  observatory,
  savedLocations,
}: {
  observatory: unknown;
  savedLocations: unknown;
}): AppSettings {
  const legacy = parseObservatorySettings(observatory);
  const saved = parseSavedLocations(savedLocations);

  const profiles: ObservatoryProfile[] = saved.map((location) => ({
    id: location.id,
    name: location.name,
    latitude: location.latitude,
    longitude: location.longitude,
    elevation: location.elevation,
    bortleClass: legacy.bortleClass,
    horizon: { points: [] },
    notes: "",
  }));

  let activeProfileId: string | null = null;

  if (legacy.locationConfirmed) {
    const match = profiles.find((profile) =>
      sameSite(profile, legacy.location),
    );

    if (match) {
      match.horizon = legacy.horizon;
      match.bortleClass = legacy.bortleClass;
      activeProfileId = match.id;
    } else {
      const id = "migrated-current-site";

      profiles.unshift({
        id,
        name: "Current site",
        latitude: legacy.location.latitude,
        longitude: legacy.location.longitude,
        elevation: legacy.location.elevation ?? 0,
        bortleClass: legacy.bortleClass,
        horizon: legacy.horizon,
        notes: "Migrated from the previous observatory settings.",
      });
      activeProfileId = id;
    }
  }

  return {
    version: APP_SETTINGS_VERSION,
    profiles,
    activeProfileId,
    defaultProfileId: activeProfileId,
    location: legacy.location,
    horizon: legacy.horizon,
    bortleClass: legacy.bortleClass,
    locationConfirmed: legacy.locationConfirmed,
    telescopeId: legacy.telescopeId,
    eyepieceId: legacy.eyepieceId,
    preferences: DEFAULT_PREFERENCES,
  };
}

/** The active profile, or null when the observer is using unsaved coordinates. */
export function getActiveProfile(
  settings: AppSettings,
): ObservatoryProfile | null {
  return (
    settings.profiles.find(
      (profile) => profile.id === settings.activeProfileId,
    ) ?? null
  );
}

export function applyPreset(
  current: PlanetariumPreferences,
  preset: Exclude<VisualPreset, "custom">,
): PlanetariumPreferences {
  return { ...VISUAL_PRESETS[preset], preset };
}

/** Any individual change leaves the preset, so the UI can say "Custom". */
export function withCustomPreset(
  preferences: PlanetariumPreferences,
): PlanetariumPreferences {
  return preferences.preset === "custom"
    ? preferences
    : { ...preferences, preset: "custom" };
}

export function createProfileId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `site-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function profileFromCurrent(
  settings: AppSettings,
  name: string,
  notes = "",
): ObservatoryProfile {
  return {
    id: createProfileId(),
    name: name.trim().slice(0, 60) || "Observing site",
    latitude: settings.location.latitude,
    longitude: settings.location.longitude,
    elevation: settings.location.elevation ?? 0,
    bortleClass: settings.bortleClass,
    horizon: settings.horizon,
    notes: notes.trim().slice(0, 500),
  };
}

/** Apply a profile's scientific inputs to the working record. */
export function activateProfile(
  settings: AppSettings,
  profile: ObservatoryProfile,
): AppSettings {
  return {
    ...settings,
    activeProfileId: profile.id,
    location: {
      latitude: profile.latitude,
      longitude: profile.longitude,
      elevation: profile.elevation,
    },
    horizon: profile.horizon,
    bortleClass: profile.bortleClass,
    locationConfirmed: true,
  };
}

export function updateProfileInSettings(
  settings: AppSettings,
  id: string,
  partial: Partial<Omit<ObservatoryProfile, "id">>,
): AppSettings {
  const profiles = settings.profiles.map((profile) =>
    profile.id === id ? { ...profile, ...partial } : profile,
  );
  const updated = profiles.find((profile) => profile.id === id);

  if (!updated) return settings;

  return updated.id === settings.activeProfileId
    ? activateProfile({ ...settings, profiles }, updated)
    : { ...settings, profiles };
}

export function removeProfileFromSettings(
  settings: AppSettings,
  id: string,
): AppSettings {
  return {
    ...settings,
    profiles: settings.profiles.filter((profile) => profile.id !== id),
    activeProfileId:
      settings.activeProfileId === id ? null : settings.activeProfileId,
    defaultProfileId:
      settings.defaultProfileId === id ? null : settings.defaultProfileId,
  };
}

/** Reset only presentation preferences; scientific inputs stay untouched. */
export function resetPreferences(settings: AppSettings): AppSettings {
  return { ...settings, preferences: DEFAULT_PREFERENCES };
}

export function resetAllSettings(): AppSettings {
  return DEFAULT_APP_SETTINGS;
}
