"use client";

import { useCallback, useSyncExternalStore } from "react";

import { astronomicalObjects } from "@/data/objects";
import {
  parseSessionStore,
  serializeSessionStore,
  sortSessions,
  upsertSession,
  type ObservingSession,
} from "@/lib/observingSession";

/**
 * Saved observing sessions in localStorage.
 *
 * The store is read through `useSyncExternalStore`, so the server render and
 * the first client render agree. A failed write keeps the previous sessions
 * and surfaces an error instead of dropping the new one.
 */

const STORAGE_KEY = "astrolens-observing-sessions-v1";
const KNOWN_IDS = new Set(astronomicalObjects.map((object) => object.id));

interface SessionSnapshot {
  sessions: ObservingSession[];
  error: string | null;
}

const EMPTY: SessionSnapshot = { sessions: [], error: null };

let snapshot: SessionSnapshot | null = null;
const listeners = new Set<() => void>();

function readStored(): ObservingSession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw
      ? sortSessions(parseSessionStore(JSON.parse(raw), KNOWN_IDS))
      : [];
  } catch (error) {
    console.error("Unable to read observing sessions:", error);
    return [];
  }
}

function getSnapshot(): SessionSnapshot {
  if (snapshot === null) {
    snapshot = { sessions: readStored(), error: null };
  }

  return snapshot;
}

function getServerSnapshot(): SessionSnapshot {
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

function commit(next: ObservingSession[]) {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      serializeSessionStore(next),
    );
    snapshot = { sessions: sortSessions(next), error: null };
  } catch (error) {
    console.error("Unable to save observing sessions:", error);
    snapshot = {
      sessions: snapshot?.sessions ?? [],
      error:
        "The session could not be saved. Browser storage may be full; remove an old session and try again.",
    };
  }

  emit();
}

export function useObservingSessions() {
  const { sessions, error } = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const save = useCallback((session: ObservingSession) => {
    const stamped: ObservingSession = {
      ...session,
      updatedAt: new Date().toISOString(),
    };

    commit(upsertSession(getSnapshot().sessions, stamped));
  }, []);

  const remove = useCallback((id: string) => {
    commit(getSnapshot().sessions.filter((session) => session.id !== id));
  }, []);

  const clear = useCallback(() => commit([]), []);

  const getById = useCallback(
    (id: string | null) =>
      id
        ? (getSnapshot().sessions.find((session) => session.id === id) ?? null)
        : null,
    [],
  );

  return { sessions, error, save, remove, clear, getById };
}
