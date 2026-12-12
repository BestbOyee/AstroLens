"use client";

import { useCallback, useSyncExternalStore } from "react";

import {
  addSavedLocation,
  parseSavedLocations,
  removeSavedLocation,
  type SavedLocation,
} from "@/lib/savedLocations";

/**
 * Saved observing sites backed by localStorage.
 *
 * Loading happens in the store snapshot instead of an effect, so the server
 * render (empty) and the hydrated client render agree. Storage failures are
 * reported through the snapshot because they happen outside a React event:
 * a failed write still updates the in-memory list, exactly as the previous
 * component-local state did, and surfaces the message instead of dropping it.
 */

const STORAGE_KEY = "astrolens-saved-locations";

const LOAD_ERROR = "Could not load saved locations from this browser.";
const SAVE_ERROR =
  "Could not save locations. Browser storage may be unavailable or full.";

interface SavedLocationsSnapshot {
  locations: SavedLocation[];
  error: string;
}

const EMPTY_LOCATIONS: SavedLocation[] = [];
const SERVER_SNAPSHOT: SavedLocationsSnapshot = {
  locations: EMPTY_LOCATIONS,
  error: "",
};

const listeners = new Set<() => void>();

let cached: SavedLocationsSnapshot | null = null;

function readStoredLocations(): SavedLocationsSnapshot {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);

    return {
      locations: stored ? parseSavedLocations(JSON.parse(stored)) : [],
      error: "",
    };
  } catch {
    return { locations: EMPTY_LOCATIONS, error: LOAD_ERROR };
  }
}

function getSnapshot(): SavedLocationsSnapshot {
  if (cached === null) cached = readStoredLocations();

  return cached;
}

function getServerSnapshot(): SavedLocationsSnapshot {
  return SERVER_SNAPSHOT;
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;

    cached = null;
    emit();
  };

  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Persist the list; on failure keep it in memory and report the write error. */
function commit(locations: SavedLocation[]): SavedLocationsSnapshot {
  let error = "";

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(locations));
  } catch {
    error = SAVE_ERROR;
  }

  cached = { locations, error };
  emit();

  return cached;
}

export function useSavedLocations(): {
  locations: SavedLocation[];
  error: string;
  add: (location: SavedLocation) => void;
  remove: (id: string) => void;
} {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const add = useCallback(
    (location: SavedLocation) =>
      commit(addSavedLocation(getSnapshot().locations, location)),
    [],
  );

  const remove = useCallback(
    (id: string) => commit(removeSavedLocation(getSnapshot().locations, id)),
    [],
  );

  return {
    locations: snapshot.locations,
    error: snapshot.error,
    add,
    remove,
  };
}
