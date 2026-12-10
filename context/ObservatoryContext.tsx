
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import type {
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

import {
  DEFAULT_EYEPIECE_ID,
  DEFAULT_TELESCOPE_ID,
  isKnownEyepieceId,
  isKnownTelescopeId,
} from "@/data/telescopes";
import { parseHorizonProfile } from "@/lib/horizonMeasurements";

interface ObservatoryContextValue {
  location: ObserverLocation;
  setLocation: (location: ObserverLocation) => void;
  /**
   * False until the observer has actually chosen a location. The shipped
   * default is New York, so an unconfirmed location must be presented as a
   * placeholder rather than as the user's sky.
   */
  locationConfirmed: boolean;
  confirmLocation: () => void;
  /** True once stored settings have been read from this browser. */
  settingsLoaded: boolean;
  horizon: HorizonProfile;
  setHorizon: (horizon: HorizonProfile) => void;
  bortleClass: number;
  setBortleClass: (level: number) => void;
  telescopeId: string | null;
  setTelescopeId: (id: string | null) => void;
  eyepieceId: string;
  setEyepieceId: (id: string) => void;
}

interface StoredObservatorySettings {
  location?: unknown;
  horizon?: unknown;
  bortleClass?: unknown;
  telescopeId?: unknown;
  eyepieceId?: unknown;
  locationConfirmed?: unknown;
}

const STORAGE_KEY = "astrolens-observatory-settings";

const DEFAULT_LOCATION: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const DEFAULT_HORIZON: HorizonProfile = {
  points: [],
};

const DEFAULT_BORTLE_CLASS = 6;

const ObservatoryContext =
  createContext<ObservatoryContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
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

export function ObservatoryProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [location, setLocation] =
    useState<ObserverLocation>(DEFAULT_LOCATION);

  const [horizon, setHorizon] =
    useState<HorizonProfile>(DEFAULT_HORIZON);

  const [bortleClass, setBortleClass] =
    useState(DEFAULT_BORTLE_CLASS);

  const [telescopeId, setTelescopeId] = useState<string | null>(
    DEFAULT_TELESCOPE_ID,
  );

  const [eyepieceId, setEyepieceId] = useState(DEFAULT_EYEPIECE_ID);

  const [locationConfirmed, setLocationConfirmed] = useState(false);

  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const confirmLocation = useCallback(() => {
    setLocationConfirmed(true);
  }, []);

  // Load saved settings once when the provider mounts.
  useEffect(() => {
    try {
      const savedSettings = localStorage.getItem(STORAGE_KEY);

      if (savedSettings) {
        const parsed: unknown = JSON.parse(savedSettings);

        if (isRecord(parsed)) {
          setLocation(loadLocation(parsed.location));
          setHorizon(parseHorizonProfile(parsed.horizon));
          setBortleClass(loadBortleClass(parsed.bortleClass));
          setTelescopeId(loadTelescopeId(parsed.telescopeId));
          setEyepieceId(loadEyepieceId(parsed.eyepieceId));
          setLocationConfirmed(parsed.locationConfirmed === true);
        }
      }
    } catch (error) {
      console.error(
        "Unable to load AstroLens observatory settings:",
        error
      );
    } finally {
      setSettingsLoaded(true);
    }
  }, []);

  // Save settings whenever they change, but only after loading finishes.
  useEffect(() => {
    if (!settingsLoaded) {
      return;
    }

    const settings: StoredObservatorySettings = {
      location,
      horizon,
      bortleClass,
      telescopeId,
      eyepieceId,
      locationConfirmed,
    };

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(settings)
      );
    } catch (error) {
      console.error(
        "Unable to save AstroLens observatory settings:",
        error
      );
    }
  }, [
    location,
    horizon,
    bortleClass,
    telescopeId,
    eyepieceId,
    locationConfirmed,
    settingsLoaded,
  ]);

  return (
    <ObservatoryContext.Provider
      value={{
        location,
        setLocation,
        locationConfirmed,
        confirmLocation,
        settingsLoaded,
        horizon,
        setHorizon,
        bortleClass,
        setBortleClass,
        telescopeId,
        setTelescopeId,
        eyepieceId,
        setEyepieceId,
      }}
    >
      {children}
    </ObservatoryContext.Provider>
  );
}

export function useObservatory() {
  const context = useContext(ObservatoryContext);

  if (!context) {
    throw new Error(
      "useObservatory must be used inside ObservatoryProvider"
    );
  }

  return context;
}
