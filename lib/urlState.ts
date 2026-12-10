"use client";

import { useSyncExternalStore } from "react";

/**
 * View state (Sky's mode and planet, Plan's tab) lives in the URL.
 *
 * They are read through an external store rather than state initialised from
 * `window`, so the server and the first client render agree (both see an empty
 * query) and the browser applies `?view=3d&target=…` right after hydration
 * without a mismatch or a setState-in-effect.
 */

type Listener = () => void;

const listeners = new Set<Listener>();

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

function emit() {
  for (const listener of listeners) listener();
}

function getSnapshot(): string {
  return window.location.search;
}

function getServerSnapshot(): string {
  return "";
}

export function useUrlSearch(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * The fragment, without the leading `#`. Hash navigation fires `hashchange`
 * rather than `popstate`, so this store listens to both. Settings uses it to
 * open the section a `#location`-style link points at.
 */

function subscribeHash(listener: Listener): () => void {
  window.addEventListener("hashchange", listener);
  window.addEventListener("popstate", listener);

  return () => {
    window.removeEventListener("hashchange", listener);
    window.removeEventListener("popstate", listener);
  };
}

function getHashSnapshot(): string {
  return window.location.hash.replace(/^#/, "");
}

function getHashServerSnapshot(): string {
  return "";
}

export function useUrlHash(): string {
  return useSyncExternalStore(
    subscribeHash,
    getHashSnapshot,
    getHashServerSnapshot,
  );
}

/**
 * Merge the given keys into the current URL without a navigation. `null`
 * removes a key. Notifies subscribers so the store re-reads immediately.
 */
export function updateUrl(updates: Record<string, string | null>): void {
  const url = new URL(window.location.href);

  for (const [key, value] of Object.entries(updates)) {
    if (value === null) {
      url.searchParams.delete(key);
    } else {
      url.searchParams.set(key, value);
    }
  }

  window.history.replaceState(null, "", url);
  emit();
}
