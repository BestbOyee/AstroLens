"use client";

import { useCallback, useSyncExternalStore } from "react";

import {
  DEFAULT_OBSERVATORY_SETTINGS,
  OBSERVATORY_STORAGE_KEY,
  parseObservatorySettings,
  type ObservatorySettings,
} from "@/lib/observatorySettings";

/**
 * Observatory settings backed by localStorage.
 *
 * `useSyncExternalStore` replaces the old "mount, read storage, set six states"
 * effect: the server snapshot is the shipped default, hydration matches it, and
 * the client re-renders once with the stored record. Writes persist immediately
 * from the setters, so there is no second effect that has to wait for a load
 * flag before it may save.
 */

interface ObservatorySnapshot {
  settings: ObservatorySettings;
  /** True once this browser's stored record has been read. */
  loaded: boolean;
}

const listeners = new Set<() => void>();

let cached: ObservatorySnapshot | null = null;

const SERVER_SNAPSHOT: ObservatorySnapshot = {
  settings: DEFAULT_OBSERVATORY_SETTINGS,
  loaded: false,
};

function readStoredSettings(): ObservatorySettings {
  try {
    const stored = window.localStorage.getItem(OBSERVATORY_STORAGE_KEY);

    if (!stored) return DEFAULT_OBSERVATORY_SETTINGS;

    return parseObservatorySettings(JSON.parse(stored));
  } catch (error) {
    console.error(
      "Unable to load AstroLens observatory settings:",
      error,
    );
    return DEFAULT_OBSERVATORY_SETTINGS;
  }
}

function getSnapshot(): ObservatorySnapshot {
  if (cached === null) {
    cached = { settings: readStoredSettings(), loaded: true };
  }

  return cached;
}

function getServerSnapshot(): ObservatorySnapshot {
  return SERVER_SNAPSHOT;
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== OBSERVATORY_STORAGE_KEY) return;

    cached = null;
    emit();
  };

  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function persist(settings: ObservatorySettings) {
  try {
    window.localStorage.setItem(
      OBSERVATORY_STORAGE_KEY,
      JSON.stringify(settings),
    );
  } catch (error) {
    // Storage can be unavailable or full; the in-memory settings still apply.
    console.error(
      "Unable to save AstroLens observatory settings:",
      error,
    );
  }
}

/**
 * `update` merges a partial record, so a setter cannot drop a field that was
 * loaded from storage but is not in its own slice.
 */
export function useObservatorySettings(): {
  settings: ObservatorySettings;
  loaded: boolean;
  update: (partial: Partial<ObservatorySettings>) => void;
} {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const update = useCallback(
    (partial: Partial<ObservatorySettings>) => {
      const next: ObservatorySettings = {
        ...getSnapshot().settings,
        ...partial,
      };

      cached = { settings: next, loaded: true };
      persist(next);
      emit();
    },
    [],
  );

  return {
    settings: snapshot.settings,
    loaded: snapshot.loaded,
    update,
  };
}
