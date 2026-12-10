"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "astrolens-onboarding-v1";
const CHANGE_EVENT = "astrolens-onboarding-change";

export type OnboardingStatus = "open" | "done";

function getSnapshot(): OnboardingStatus {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ? "done" : "open";
  } catch {
    // Storage blocked (private mode): never nag, the app still works.
    return "done";
  }
}

/** The server cannot know; render no overlay until the client can check. */
function getServerSnapshot(): OnboardingStatus {
  return "done";
}

function subscribe(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);

  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

function notify(): void {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useOnboardingStatus(): OnboardingStatus {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function completeOnboarding(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, new Date().toISOString());
  } catch {
    // Nothing to persist; the overlay is dismissed for this session anyway.
  }
  notify();
}

/** Settings uses this so the intro can be replayed at any time. */
export function reopenOnboarding(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the overlay cannot be reopened; leave the UI unchanged.
  }
  notify();
}
