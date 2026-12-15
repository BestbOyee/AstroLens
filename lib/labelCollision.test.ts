import { describe, expect, it } from "vitest";
import {
  LABEL_COLLISION_PADDING_PX,
  LABEL_PRIORITY,
  PINNED_LABEL_PRIORITY,
  rectsOverlap,
  resolveLabelCollisions,
  type ScreenLabelInput,
} from "@/lib/labelCollision";

function label(
  id: string,
  x: number,
  y: number,
  overrides: Partial<ScreenLabelInput> = {},
): ScreenLabelInput {
  return {
    id,
    x,
    y,
    width: 40,
    height: 20,
    priority: LABEL_PRIORITY.star,
    ...overrides,
  };
}

describe("label collision resolution", () => {
  it("keeps every label when none overlap", () => {
    const kept = resolveLabelCollisions([
      label("a", 20, 20),
      label("b", 100, 20),
      label("c", 20, 100),
    ]);

    expect([...kept].sort()).toEqual(["a", "b", "c"]);
  });

  it("returns nothing for an empty list", () => {
    expect(resolveLabelCollisions([]).size).toBe(0);
  });

  it("drops the lower-priority label when two overlap", () => {
    const kept = resolveLabelCollisions([
      label("dim", 50, 50, { priority: LABEL_PRIORITY.star }),
      label("target", 55, 52, { priority: LABEL_PRIORITY.target }),
    ]);

    expect(kept.has("target")).toBe(true);
    expect(kept.has("dim")).toBe(false);
  });

  it("keeps the earlier label when priorities are equal", () => {
    const kept = resolveLabelCollisions([
      label("first", 50, 50),
      label("second", 52, 50),
    ]);

    expect(kept.has("first")).toBe(true);
    expect(kept.has("second")).toBe(false);
  });

  it("always keeps a pinned label, even at lower priority and later in the list", () => {
    const first = label("wide", 50, 50, {
      priority: LABEL_PRIORITY.target,
    });
    const pinned = label("selected", 54, 50, {
      priority: 1,
      pinned: true,
    });

    const kept = resolveLabelCollisions([first, pinned]);

    expect(kept.has("selected")).toBe(true);
    expect(kept.has("wide")).toBe(false);
  });

  it("orders two pinned labels by priority when they overlap", () => {
    const selectedStar = label("star:Vega", 50, 50, {
      priority: 1,
      pinned: true,
    });
    const selectedTarget = label("target:m31", 52, 50, {
      priority: PINNED_LABEL_PRIORITY,
      pinned: true,
    });

    const kept = resolveLabelCollisions([selectedStar, selectedTarget]);

    expect(kept.has("target:m31")).toBe(true);
    expect(kept.has("star:Vega")).toBe(false);
  });

  it("requires padding between labels without overlap", () => {
    // Widths are 40, so centres 42 px apart leave a 2 px gap.
    const labels = [label("left", 50, 50), label("right", 92, 50)];

    expect(resolveLabelCollisions(labels, 1).has("right")).toBe(true);
    expect(resolveLabelCollisions(labels, 3).has("right")).toBe(false);
    expect(
      resolveLabelCollisions(labels, LABEL_COLLISION_PADDING_PX).has(
        "right",
      ),
    ).toBe(false);
  });

  it("treats touching edges as free when padding is zero", () => {
    const a = { left: 0, right: 10, top: 0, bottom: 10 };
    const b = { left: 10, right: 20, top: 0, bottom: 10 };

    expect(rectsOverlap(a, b)).toBe(false);
    expect(rectsOverlap(a, { ...b, left: 9.5 })).toBe(true);
  });

  it("skips ineligible labels and lets them not block others", () => {
    const kept = resolveLabelCollisions([
      label("hidden", 50, 50, {
        priority: 900,
        visible: false,
      }),
      label("shown", 52, 50, { priority: 100 }),
    ]);

    expect(kept.has("hidden")).toBe(false);
    expect(kept.has("shown")).toBe(true);
  });

  it("ignores non-finite rectangles", () => {
    const kept = resolveLabelCollisions([
      label("bad", Number.NaN, 50),
      label("good", 50, 50),
    ]);

    expect(kept.has("bad")).toBe(false);
    expect(kept.has("good")).toBe(true);
  });

  it("does not let a dropped label block a third label", () => {
    const kept = resolveLabelCollisions([
      label("a", 50, 50, { priority: 300 }),
      label("b", 54, 50, { priority: 200 }),
      label("c", 58, 50, { priority: 100 }),
    ]);

    expect([...kept]).toEqual(["a"]);
  });

  it("keeps a third label clear of the accepted ones", () => {
    const kept = resolveLabelCollisions([
      label("a", 50, 50, { priority: 300 }),
      label("b", 54, 50, { priority: 200 }),
      label("c", 200, 50, { priority: 100 }),
    ]);

    expect(kept.has("a")).toBe(true);
    expect(kept.has("b")).toBe(false);
    expect(kept.has("c")).toBe(true);
  });

  it("is deterministic for repeated runs", () => {
    const labels = [
      label("one", 50, 50, { priority: 200 }),
      label("two", 56, 50, { priority: 200 }),
      label("three", 62, 50, { priority: 200 }),
    ];

    expect([...resolveLabelCollisions(labels)]).toEqual([
      ...resolveLabelCollisions(labels),
    ]);
  });
});
