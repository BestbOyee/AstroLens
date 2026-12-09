"use client";

import { useCallback, useSyncExternalStore } from "react";

import { astronomicalObjects } from "@/data/objects";
import {
  buildObservation,
  parseObservations,
  type Observation,
  type ObservationDraft,
} from "@/lib/observationJournal";

/**
 * Observation journal persisted in localStorage.
 *
 * Records are self-contained, so the journal keeps working without an account.
 * A failed write (for example, storage full after several sketches) leaves the
 * previous records in place and surfaces an error instead of silently losing
 * the new entry.
 */

const STORAGE_KEY = "astrolens-observation-journal";
const KNOWN_IDS = new Set(astronomicalObjects.map((object) => object.id));
const OBJECTS_BY_ID = new Map(
  astronomicalObjects.map((object) => [object.id, object]),
);

interface JournalSnapshot {
  observations: Observation[];
  error: string | null;
}

const EMPTY: JournalSnapshot = { observations: [], error: null };

let snapshot: JournalSnapshot | null = null;
const listeners = new Set<() => void>();

function readStored(): Observation[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? parseObservations(JSON.parse(raw), KNOWN_IDS) : [];
  } catch (error) {
    console.error("Unable to read the observation journal:", error);
    return [];
  }
}

function getSnapshot(): JournalSnapshot {
  if (snapshot === null) {
    snapshot = { observations: readStored(), error: null };
  }

  return snapshot;
}

function getServerSnapshot(): JournalSnapshot {
  return EMPTY;
}

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    snapshot = null;
    emit();
  };

  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `obs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function commit(next: Observation[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    snapshot = { observations: next, error: null };
  } catch (error) {
    console.error("Unable to save the observation journal:", error);
    snapshot = {
      observations: snapshot?.observations ?? [],
      error:
        "The journal could not be saved. Browser storage may be full; remove a sketch or an old observation and try again.",
    };
  }

  emit();
}

export function useObservationJournal() {
  const { observations, error } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const add = useCallback((draft: ObservationDraft) => {
    const object = OBJECTS_BY_ID.get(draft.objectId);
    if (!object) return;

    const observation = buildObservation(draft, object, createId());
    commit([observation, ...getSnapshot().observations]);
  }, []);

  const update = useCallback((id: string, draft: ObservationDraft) => {
    const object = OBJECTS_BY_ID.get(draft.objectId);
    if (!object) return;

    const updatedAt = new Date().toISOString();
    commit(
      getSnapshot().observations.map((observation) =>
        observation.id === id
          ? {
              ...observation,
              ...draft,
              objectId: object.id,
              objectName: object.name,
              objectType: object.type,
              observedAt: new Date(draft.observedAt).toISOString(),
              updatedAt,
            }
          : observation,
      ),
    );
  }, []);

  const remove = useCallback((id: string) => {
    commit(
      getSnapshot().observations.filter((observation) => observation.id !== id),
    );
  }, []);

  const clear = useCallback(() => commit([]), []);

  /** Replace the whole list, used after a cloud merge. */
  const replaceAll = useCallback(
    (next: Observation[]) => commit(next),
    [],
  );

  return { observations, error, add, update, remove, clear, replaceAll };
}
