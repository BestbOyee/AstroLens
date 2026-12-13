import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  completeOnboarding,
  reopenOnboarding,
} from "@/hooks/useOnboarding";

const STORAGE_KEY = "astrolens-onboarding-v1";

describe("onboarding skip state", () => {
  const store = new Map<string, string>();
  const dispatchEvent = vi.fn();

  beforeEach(() => {
    store.clear();
    dispatchEvent.mockClear();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => store.set(key, value),
        removeItem: (key: string) => store.delete(key),
      },
      dispatchEvent,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records a skip so the walkthrough does not reopen", () => {
    completeOnboarding();

    expect(store.has(STORAGE_KEY)).toBe(true);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it("removes the skip when the walkthrough is replayed", () => {
    completeOnboarding();
    reopenOnboarding();

    expect(store.has(STORAGE_KEY)).toBe(false);
    expect(dispatchEvent).toHaveBeenCalledTimes(2);
  });
});
