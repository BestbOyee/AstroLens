"use client";

import { useCallback, useSyncExternalStore } from "react";

import {
  APP_SETTINGS_STORAGE_KEY,
  APP_SETTINGS_VERSION,
  DEFAULT_APP_SETTINGS,
  activateProfile,
  applyPreset,
  createProfileId,
  getActiveProfile,
  migrateLegacySettings,
  parseAppSettings,
  profileFromCurrent,
  removeProfileFromSettings,
  resetAllSettings,
  resetPreferences,
  updateProfileInSettings,
  withCustomPreset,
  type AppPreferences,
  type AppSettings,
  type ObservatoryProfile,
  type VisualPreset,
} from "@/lib/appSettings";
import { OBSERVATORY_STORAGE_KEY } from "@/lib/observatorySettings";

const LEGACY_LOCATIONS_KEY = "astrolens-saved-locations";

interface AppSettingsSnapshot {
  settings: AppSettings;
  loaded: boolean;
}

const listeners = new Set<() => void>();
let cached: AppSettingsSnapshot | null = null;

const SERVER_SNAPSHOT: AppSettingsSnapshot = {
  settings: DEFAULT_APP_SETTINGS,
  loaded: false,
};

function readJson(key: string): unknown {
  const raw = window.localStorage.getItem(key);
  if (raw === null) return null;

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function persist(settings: AppSettings): void {
  try {
    window.localStorage.setItem(
      APP_SETTINGS_STORAGE_KEY,
      JSON.stringify(settings),
    );
  } catch (error) {
    // Storage can be unavailable or full; the in-memory settings still apply.
    console.error("Unable to save AstroLens settings:", error);
  }
}

function readLegacySettings(): AppSettings | null {
  const legacyObservatory = readJson(OBSERVATORY_STORAGE_KEY);
  const legacyLocations = readJson(LEGACY_LOCATIONS_KEY);

  if (legacyObservatory === null && legacyLocations === null) return null;

  const migrated = migrateLegacySettings({
    observatory: legacyObservatory,
    savedLocations: legacyLocations,
  });

  persist(migrated);

  return migrated;
}

function readStoredSettings(): AppSettings {
  try {
    const stored = window.localStorage.getItem(APP_SETTINGS_STORAGE_KEY);

    if (stored) {
      const value: unknown = JSON.parse(stored);

      // A record from a newer app version is not guessed at; keep the legacy
      // fallback path for a v1/corrupt record instead.
      if (
        typeof value === "object" &&
        value !== null &&
        (value as { version?: unknown }).version === APP_SETTINGS_VERSION
      ) {
        const parsed = parseAppSettings(value);

        // A default site is only a fallback for a record with no active site.
        if (!parsed.activeProfileId && parsed.defaultProfileId) {
          const fallback = parsed.profiles.find(
            (profile) => profile.id === parsed.defaultProfileId,
          );

          return fallback ? activateProfile(parsed, fallback) : parsed;
        }

        return parsed;
      }
    }

    return readLegacySettings() ?? DEFAULT_APP_SETTINGS;
  } catch (error) {
    console.error("Unable to load AstroLens settings:", error);
    return readLegacySettings() ?? DEFAULT_APP_SETTINGS;
  }
}

function getSnapshot(): AppSettingsSnapshot {
  if (cached === null) {
    cached = { settings: readStoredSettings(), loaded: true };
  }

  return cached;
}

function getServerSnapshot(): AppSettingsSnapshot {
  return SERVER_SNAPSHOT;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== APP_SETTINGS_STORAGE_KEY) return;

    cached = null;
    emit();
  };

  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function commit(next: AppSettings): void {
  cached = { settings: next, loaded: true };
  persist(next);
  emit();
}

function updateSettings(
  transform: (current: AppSettings) => AppSettings,
): void {
  commit(transform(getSnapshot().settings));
}

export interface AppSettingsActions {
  update: (partial: Partial<AppSettings>) => void;
  setLocation: (location: AppSettings["location"]) => void;
  setHorizon: (horizon: AppSettings["horizon"]) => void;
  setBortleClass: (level: number) => void;
  setTelescopeId: (id: string | null) => void;
  setEyepieceId: (id: string) => void;
  confirmLocation: () => void;
  updatePreferences: <K extends keyof AppPreferences>(
    section: K,
    partial: Partial<AppPreferences[K]>,
  ) => void;
  applyVisualPreset: (preset: Exclude<VisualPreset, "custom">) => void;
  resetPreferences: () => void;
  resetAll: () => void;
  addProfile: (name: string, notes?: string) => ObservatoryProfile | null;
  updateProfile: (
    id: string,
    partial: Partial<Omit<ObservatoryProfile, "id">>,
  ) => void;
  deleteProfile: (id: string) => void;
  setActiveProfile: (id: string) => void;
  setDefaultProfile: (id: string | null) => void;
}

export function useAppSettings(): {
  settings: AppSettings;
  loaded: boolean;
  actions: AppSettingsActions;
} {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const update = useCallback((partial: Partial<AppSettings>) => {
    updateSettings((current) => ({ ...current, ...partial }));
  }, []);

  const setLocation = useCallback((location: AppSettings["location"]) => {
    updateSettings((current) => {
      const profiles = current.activeProfileId
        ? current.profiles.map((profile) =>
            profile.id === current.activeProfileId
              ? {
                  ...profile,
                  latitude: location.latitude,
                  longitude: location.longitude,
                  elevation: location.elevation ?? 0,
                }
              : profile,
          )
        : current.profiles;

      return { ...current, location, profiles };
    });
  }, []);

  const setHorizon = useCallback((horizon: AppSettings["horizon"]) => {
    updateSettings((current) => {
      const profiles = current.activeProfileId
        ? current.profiles.map((profile) =>
            profile.id === current.activeProfileId
              ? { ...profile, horizon }
              : profile,
          )
        : current.profiles;

      return { ...current, horizon, profiles };
    });
  }, []);

  const setBortleClass = useCallback((level: number) => {
    updateSettings((current) => {
      const profiles = current.activeProfileId
        ? current.profiles.map((profile) =>
            profile.id === current.activeProfileId
              ? { ...profile, bortleClass: level }
              : profile,
          )
        : current.profiles;

      return { ...current, bortleClass: level, profiles };
    });
  }, []);

  const setTelescopeId = useCallback((id: string | null) => {
    updateSettings((current) => ({ ...current, telescopeId: id }));
  }, []);

  const setEyepieceId = useCallback((id: string) => {
    updateSettings((current) => ({ ...current, eyepieceId: id }));
  }, []);

  const confirmLocation = useCallback(() => {
    updateSettings((current) => ({ ...current, locationConfirmed: true }));
  }, []);

  const updatePreferences = useCallback(
    <K extends keyof AppPreferences>(
      section: K,
      partial: Partial<AppPreferences[K]>,
    ) => {
      updateSettings((current) => {
        const nextSection = {
          ...current.preferences[section],
          ...partial,
        } as AppPreferences[K];

        return {
          ...current,
          preferences: {
            ...current.preferences,
            [section]:
              section === "planetarium"
                ? withCustomPreset(
                    nextSection as AppPreferences["planetarium"],
                  )
                : nextSection,
          },
        };
      });
    },
    [],
  );

  const applyVisualPreset = useCallback(
    (preset: Exclude<VisualPreset, "custom">) => {
      updateSettings((current) => ({
        ...current,
        preferences: {
          ...current.preferences,
          planetarium: applyPreset(current.preferences.planetarium, preset),
        },
      }));
    },
    [],
  );

  const resetPreferencesAction = useCallback(() => {
    updateSettings(resetPreferences);
  }, []);

  const resetAll = useCallback(() => {
    commit(resetAllSettings());
  }, []);

  const addProfile = useCallback((name: string, notes = "") => {
    const current = getSnapshot().settings;

    if (current.profiles.length >= 50) return null;

    const profile = profileFromCurrent(current, name, notes);
    const profiles = [...current.profiles, profile];

    commit({
      ...activateProfile(current, profile),
      profiles,
      defaultProfileId: current.defaultProfileId ?? profile.id,
    });

    return profile;
  }, []);

  const updateProfile = useCallback(
    (id: string, partial: Partial<Omit<ObservatoryProfile, "id">>) => {
      updateSettings((current) =>
        updateProfileInSettings(current, id, partial),
      );
    },
    [],
  );

  const deleteProfile = useCallback((id: string) => {
    updateSettings((current) => removeProfileFromSettings(current, id));
  }, []);

  const setActiveProfile = useCallback((id: string) => {
    updateSettings((current) => {
      const profile = current.profiles.find((entry) => entry.id === id);

      return profile ? activateProfile(current, profile) : current;
    });
  }, []);

  const setDefaultProfile = useCallback((id: string | null) => {
    updateSettings((current) => ({ ...current, defaultProfileId: id }));
  }, []);

  return {
    settings: snapshot.settings,
    loaded: snapshot.loaded,
    actions: {
      update,
      setLocation,
      setHorizon,
      setBortleClass,
      setTelescopeId,
      setEyepieceId,
      confirmLocation,
      updatePreferences,
      applyVisualPreset,
      resetPreferences: resetPreferencesAction,
      resetAll,
      addProfile,
      updateProfile,
      deleteProfile,
      setActiveProfile,
      setDefaultProfile,
    },
  };
}

export { getActiveProfile, createProfileId };
