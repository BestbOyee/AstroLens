import { describe, expect, it } from "vitest";

import {
  isSavedTarget,
  parseSavedTargets,
  removeSavedTarget,
  SAVED_TARGET_LIMIT,
  toggleSavedTarget,
  type SavedTarget,
} from "@/lib/observingList";

const knownIds = new Set(["m31", "jupiter", "moon"]);

describe("parseSavedTargets", () => {
  it("keeps known ids in order with their timestamps", () => {
    const parsed = parseSavedTargets(
      [
        { id: "m31", savedAt: 1_700_000_000_000 },
        { id: "jupiter", savedAt: 1_700_000_100_000 },
      ],
      knownIds,
    );

    expect(parsed).toEqual([
      { id: "m31", savedAt: 1_700_000_000_000 },
      { id: "jupiter", savedAt: 1_700_000_100_000 },
    ]);
  });

  it("drops unknown ids, duplicates, and malformed entries", () => {
    const parsed = parseSavedTargets(
      [
        { id: "m31", savedAt: 5 },
        { id: "m31", savedAt: 6 },
        { id: "not-in-catalog", savedAt: 7 },
        { savedAt: 8 },
        "moon",
        null,
        { id: "moon", savedAt: "yesterday" },
      ],
      knownIds,
    );

    expect(parsed).toEqual([
      { id: "m31", savedAt: 5 },
      { id: "moon", savedAt: 0 },
    ]);
  });

  it("returns an empty list for non-array values", () => {
    expect(parseSavedTargets(null, knownIds)).toEqual([]);
    expect(parseSavedTargets({ id: "m31" }, knownIds)).toEqual([]);
    expect(parseSavedTargets("m31", knownIds)).toEqual([]);
  });

  it("caps the stored list at the limit", () => {
    const entries = Array.from({ length: SAVED_TARGET_LIMIT + 10 }, (_, index) => ({
      id: `object-${index}`,
      savedAt: index,
    }));
    const ids = new Set(entries.map((entry) => entry.id));

    expect(parseSavedTargets(entries, ids)).toHaveLength(SAVED_TARGET_LIMIT);
  });
});

describe("toggleSavedTarget", () => {
  it("adds a new target to the front with the current time", () => {
    const targets: SavedTarget[] = [{ id: "m31", savedAt: 1 }];

    expect(toggleSavedTarget(targets, "jupiter", 42)).toEqual([
      { id: "jupiter", savedAt: 42 },
      { id: "m31", savedAt: 1 },
    ]);
  });

  it("removes a target that is already saved", () => {
    const targets: SavedTarget[] = [
      { id: "jupiter", savedAt: 2 },
      { id: "m31", savedAt: 1 },
    ];

    expect(toggleSavedTarget(targets, "jupiter", 3)).toEqual([
      { id: "m31", savedAt: 1 },
    ]);
  });

  it("drops the oldest entry when the list is full", () => {
    const targets: SavedTarget[] = Array.from(
      { length: SAVED_TARGET_LIMIT },
      (_, index) => ({ id: `object-${index}`, savedAt: index }),
    );

    const next = toggleSavedTarget(targets, "new-target", 99);

    expect(next).toHaveLength(SAVED_TARGET_LIMIT);
    expect(next[0]).toEqual({ id: "new-target", savedAt: 99 });
    expect(next.some((target) => target.id === `object-${SAVED_TARGET_LIMIT - 1}`)).toBe(
      false,
    );
  });

  it("does not mutate the input list", () => {
    const targets: SavedTarget[] = [{ id: "m31", savedAt: 1 }];
    toggleSavedTarget(targets, "moon", 2);

    expect(targets).toEqual([{ id: "m31", savedAt: 1 }]);
  });
});

describe("isSavedTarget and removeSavedTarget", () => {
  const targets: SavedTarget[] = [
    { id: "m31", savedAt: 1 },
    { id: "moon", savedAt: 2 },
  ];

  it("reports membership", () => {
    expect(isSavedTarget(targets, "m31")).toBe(true);
    expect(isSavedTarget(targets, "jupiter")).toBe(false);
  });

  it("removes only the requested target", () => {
    expect(removeSavedTarget(targets, "m31")).toEqual([
      { id: "moon", savedAt: 2 },
    ]);
    expect(removeSavedTarget(targets, "jupiter")).toEqual(targets);
  });
});
