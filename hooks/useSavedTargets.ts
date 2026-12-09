"use client";

import { useCallback, useSyncExternalStore } from "react";

import { astronomicalObjects } from "@/data/objects";
import {
  parseSavedTargets,
  removeSavedTarget,
  toggleSavedTarget,
  type SavedTarget,
} from "@/lib/observingList";

/**
 * Saved observing list persisted in localStorage.
 *
 * `useSyncExternalStore` keeps the server render (empty list) and the hydrated
 * client render consistent, and lets other tabs pick up changes through the
 * `storage` event. Only ids are stored; scores are always recomputed.
 */

const STORAGE_KEY = "astrolens-saved-targets";
const KNOWN_IDS = new Set(astronomicalObjects.map((object) => object.id));
const EMPTY: SavedTarget[] = [];

let cached: SavedTarget[] | null = null;
const listeners = new Set<() => void>();

function readStored(): SavedTarget[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? parseSavedTargets(JSON.parse(raw), KNOWN_IDS) : [];
  } catch (error) {
    console.error("Unable to read the saved observing list:", error);
    return [];
  }
}

function getSnapshot(): SavedTarget[] {
  if (cached === null) cached = readStored();
  return cached;
}

function getServerSnapshot(): SavedTarget[] {
  return EMPTY;
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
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

function commit(next: SavedTarget[]) {
  cached = next;

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.error("Unable to save the observing list:", error);
  }

  emit();
}

export function useSavedTargets() {
  const targets = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const toggle = useCallback((id: string) => {
    commit(toggleSavedTarget(getSnapshot(), id));
  }, []);

  const remove = useCallback((id: string) => {
    commit(removeSavedTarget(getSnapshot(), id));
  }, []);

  const clear = useCallback(() => commit([]), []);

  const isSaved = useCallback(
    (id: string) => getSnapshot().some((target) => target.id === id),
    [],
  );

  return { targets, toggle, remove, clear, isSaved };
}
