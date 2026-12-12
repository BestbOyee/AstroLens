/**
 * Persisted observatory settings.
 *
 * Every read is defensive and falls back per field: a stored record with one
 * bad value keeps the observer's other choices instead of being wiped. The
 * provider reads this shape through an external store, so the parsing lives
 * here rather than inside a hydration effect.
 */

import type { HorizonProfile, ObserverLocation } from "@/types/astronomy";

import {
  DEFAULT_EYEPIECE_ID,
  DEFAULT_TELESCOPE_ID,
  isKnownEyepieceId,
  isKnownTelescopeId,
} from "@/data/telescopes";
import { parseHorizonProfile } from "@/lib/horizonMeasurements";

export const OBSERVATORY_STORAGE_KEY = "astrolens-observatory-settings";

export interface ObservatorySettings {
  location: ObserverLocation;
  horizon: HorizonProfile;
  bortleClass: number;
  telescopeId: string | null;
  eyepieceId: string;
  /** False for the shipped New York default; true once a site is chosen. */
  locationConfirmed: boolean;
}

export const DEFAULT_LOCATION: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const DEFAULT_HORIZON: HorizonProfile = {
  points: [],
};

const DEFAULT_BORTLE_CLASS = 6;

export const DEFAULT_OBSERVATORY_SETTINGS: ObservatorySettings = {
  location: DEFAULT_LOCATION,
  horizon: DEFAULT_HORIZON,
  bortleClass: DEFAULT_BORTLE_CLASS,
  telescopeId: DEFAULT_TELESCOPE_ID,
  eyepieceId: DEFAULT_EYEPIECE_ID,
  locationConfirmed: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function loadLocation(value: unknown): ObserverLocation {
  if (!isRecord(value)) {
    return DEFAULT_LOCATION;
  }

  const latitude = value.latitude;
  const longitude = value.longitude;
  const elevation = value.elevation;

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
      typeof elevation === "number" && Number.isFinite(elevation)
        ? elevation
        : DEFAULT_LOCATION.elevation,
  };
}

function loadBortleClass(value: unknown): number {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 9
  ) {
    return value;
  }

  return DEFAULT_BORTLE_CLASS;
}

function loadTelescopeId(value: unknown): string | null {
  return isKnownTelescopeId(value) ? value : DEFAULT_TELESCOPE_ID;
}

function loadEyepieceId(value: unknown): string {
  return isKnownEyepieceId(value) ? value : DEFAULT_EYEPIECE_ID;
}

/**
 * Validate a parsed storage record. Missing fields take the shipped default,
 * and only an explicit `true` confirms the location, so a record written
 * before the flag existed cannot promote New York to the observer's site.
 */
export function parseObservatorySettings(value: unknown): ObservatorySettings {
  if (!isRecord(value)) {
    return DEFAULT_OBSERVATORY_SETTINGS;
  }

  return {
    location: loadLocation(value.location),
    horizon: parseHorizonProfile(value.horizon),
    bortleClass: loadBortleClass(value.bortleClass),
    telescopeId: loadTelescopeId(value.telescopeId),
    eyepieceId: loadEyepieceId(value.eyepieceId),
    locationConfirmed: value.locationConfirmed === true,
  };
}
