import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import {
  EYEPIECES,
  TELESCOPES,
  getMagnification,
  getTrueFieldOfViewDegrees,
} from "@/data/telescopes";
import { assessEquipment } from "@/lib/equipment";

const starter = TELESCOPES.find(
  (telescope) => telescope.id === "starter-refractor",
)!;
const dobsonian = TELESCOPES.find(
  (telescope) => telescope.id === "dobsonian-8",
)!;
const eyepiece25 = EYEPIECES.find(
  (eyepiece) => eyepiece.id === "eyepiece-25",
)!;
const eyepiece10 = EYEPIECES.find(
  (eyepiece) => eyepiece.id === "eyepiece-10",
)!;

function object(id: string) {
  const entry = astronomicalObjects.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`Missing test object ${id}`);
  return entry;
}

describe("equipment assessment", () => {
  it("calculates magnification and an estimated true field", () => {
    expect(getMagnification(starter, eyepiece25)).toBe(16);
    expect(getTrueFieldOfViewDegrees(starter, eyepiece25)).toBeCloseTo(
      3.25,
      5,
    );
    expect(getMagnification(dobsonian, eyepiece10)).toBe(120);
  });

  it("does not treat aperture alone as sufficient", () => {
    const pleiades = object("pleiades");
    const starterResult = assessEquipment({
      object: pleiades,
      telescope: starter,
      eyepiece: eyepiece25,
    });
    const largeResult = assessEquipment({
      object: pleiades,
      telescope: dobsonian,
      eyepiece: eyepiece25,
    });

    expect(starterResult.fitsField).toBe(true);
    expect(largeResult.fitsField).toBe(false);
    expect(starterResult.factor).toBeGreaterThan(largeResult.factor);
    expect(largeResult.limitations.join(" ")).toContain("larger than");
  });

  it("changes suitability when the eyepiece changes", () => {
    const pleiades = object("pleiades");
    const wide = assessEquipment({
      object: pleiades,
      telescope: starter,
      eyepiece: eyepiece25,
    });
    const narrow = assessEquipment({
      object: pleiades,
      telescope: starter,
      eyepiece: eyepiece10,
    });

    expect(wide.factor).toBeGreaterThan(narrow.factor);
    expect(wide.fitsField).toBe(true);
    expect(narrow.fitsField).toBe(false);
  });

  it("favors a larger aperture for a bright planet", () => {
    const jupiter = object("jupiter");
    const small = assessEquipment({
      object: jupiter,
      telescope: starter,
      eyepiece: eyepiece25,
    });
    const large = assessEquipment({
      object: jupiter,
      telescope: dobsonian,
      eyepiece: eyepiece25,
    });

    expect(large.factor).toBeGreaterThan(small.factor);
  });

  it("returns a neutral, explicit result when equipment is unavailable", () => {
    const result = assessEquipment({
      object: object("andromeda"),
      telescope: null,
      eyepiece: null,
    });

    expect(result.available).toBe(false);
    expect(result.factor).toBe(1);
    expect(result.score).toBeNull();
    expect(result.summary).toContain("No telescope");
  });
});
