import { describe, expect, it } from "vitest";

import {
  labelAtlasSignature,
  LABEL_ATLAS_GAP_PX,
  planLabelAtlas,
  type LabelAtlasEntry,
} from "@/lib/targetLabelAtlas";

function entry(key: string, widthPx: number, heightPx = 59): LabelAtlasEntry {
  return { key, widthPx, heightPx };
}

describe("planLabelAtlas", () => {
  it("returns an empty plan for no labels", () => {
    expect(planLabelAtlas([])).toEqual({
      atlasWidth: 0,
      atlasHeight: 0,
      cells: [],
      cellByKey: {},
    });
  });

  it("lays short labels out in one row", () => {
    const plan = planLabelAtlas([entry("Sun", 60), entry("Venus", 110)]);

    expect(plan.cells.map((cell) => cell.x)).toEqual([0, 60 + LABEL_ATLAS_GAP_PX]);
    expect(plan.cells.every((cell) => cell.y === 0)).toBe(true);
    expect(plan.atlasHeight).toBe(59);
    expect(plan.atlasWidth).toBe(60 + LABEL_ATLAS_GAP_PX + 110);
  });

  it("wraps a row that would exceed the width budget", () => {
    const plan = planLabelAtlas([entry("a", 60), entry("b", 60), entry("c", 60)], {
      maxWidthPx: 130,
      gapPx: 0,
    });

    expect(plan.cells.map((cell) => [cell.x, cell.y])).toEqual([
      [0, 0],
      [60, 0],
      [0, 59],
    ]);
    expect(plan.atlasWidth).toBe(120);
    expect(plan.atlasHeight).toBe(118);
  });

  it("keeps a label wider than the budget on its own row instead of clipping it", () => {
    const plan = planLabelAtlas([entry("short", 40), entry("very long name", 400)], {
      maxWidthPx: 120,
      gapPx: 0,
    });

    expect(plan.cells.map((cell) => [cell.x, cell.y])).toEqual([
      [0, 0],
      [0, 59],
    ]);
    expect(plan.atlasWidth).toBe(400);
  });

  it("normalizes every cell inside the atlas", () => {
    const plan = planLabelAtlas([
      entry("a", 80),
      entry("b", 200),
      entry("c", 90, 42),
    ]);

    for (const cell of plan.cells) {
      expect(cell.u0).toBeGreaterThanOrEqual(0);
      expect(cell.v0).toBeGreaterThanOrEqual(0);
      expect(cell.u1).toBeLessThanOrEqual(1);
      expect(cell.v1).toBeLessThanOrEqual(1);
      expect(cell.u1).toBeGreaterThan(cell.u0);
      expect(cell.v1).toBeGreaterThan(cell.v0);
      expect(cell.widthPx).toBeCloseTo(
        (cell.u1 - cell.u0) * plan.atlasWidth,
        6,
      );
      expect(cell.heightPx).toBeCloseTo((cell.v1 - cell.v0) * plan.atlasHeight, 6);
    }
  });

  it("indexes cells by key and ignores duplicate keys", () => {
    const plan = planLabelAtlas([entry("Mars", 50), entry("Mars", 90)]);

    expect(plan.cells).toHaveLength(1);
    expect(plan.cellByKey.Mars?.widthPx).toBe(50);
  });

  it("drops entries with no usable size", () => {
    const plan = planLabelAtlas([
      entry("zero", 0),
      entry("negative", -4),
      entry("nan", Number.NaN),
      entry("ok", 70),
    ]);

    expect(plan.cells.map((cell) => cell.key)).toEqual(["ok"]);
  });

  it("rounds fractional measured sizes up so text cannot be cropped", () => {
    const plan = planLabelAtlas([entry("fractional", 70.2, 58.1)]);

    expect(plan.cells[0]?.widthPx).toBe(71);
    expect(plan.cells[0]?.heightPx).toBe(59);
  });
});

describe("labelAtlasSignature", () => {
  it("is stable for identical measurements and changes with them", () => {
    const first = [entry("Sun", 60), entry("Venus", 110)];
    const same = [entry("Sun", 60), entry("Venus", 110)];
    const resized = [entry("Sun", 60), entry("Venus", 111)];

    expect(labelAtlasSignature(first)).toBe(labelAtlasSignature(same));
    expect(labelAtlasSignature(first)).not.toBe(labelAtlasSignature(resized));
  });

  it("ignores unusable entries so the cache key matches the drawn plan", () => {
    expect(labelAtlasSignature([entry("Sun", 60), entry("zero", 0)])).toBe(
      labelAtlasSignature([entry("Sun", 60)]),
    );
  });
});
