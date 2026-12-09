"use client";

import { useSyncExternalStore } from "react";

/**
 * A clock that re-renders subscribers every 30 seconds.
 *
 * `useSyncExternalStore` avoids setting state from an effect, and the server
 * snapshot (0) keeps the first render deterministic; callers treat 0 as "not
 * mounted yet".
 */

const TICK_MS = 30_000;

let current = Date.now();
let timer: number | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);

  if (timer === null) {
    timer = window.setInterval(() => {
      current = Date.now();
      for (const subscriber of listeners) subscriber();
    }, TICK_MS);
  }

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot(): number {
  return current;
}

function getServerSnapshot(): number {
  return 0;
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
