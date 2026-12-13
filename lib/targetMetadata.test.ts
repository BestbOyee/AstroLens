import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import {
  describeAngularSize,
  getAngularSizeArcminutes,
  getMeanSurfaceBrightness,
  isDiffuseObject,
  isExtendedObject,
} from "@/lib/targetMetadata";

function object(id: string) {
  const entry = astronomicalObjects.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`Missing test object ${id}`);
  return entry;
}

describe("target metadata", () => {
  it("derives a finite mean surface brightness from published size", () => {
    const brightness = getMeanSurfaceBrightness(object("andromeda"));

    expect(brightness).not.toBeNull();
    expect(brightness!).toBeGreaterThan(21);
    expect(brightness!).toBeLessThan(23);
  });

  it("distinguishes integrated magnitude from surface brightness", () => {
    const andromeda = getMeanSurfaceBrightness(object("andromeda"));
    const pleiades = getMeanSurfaceBrightness(object("pleiades"));

    expect(andromeda).not.toBeNull();
    expect(pleiades).not.toBeNull();
    expect(pleiades!).not.toBe(andromeda!);
  });

  it("returns null when angular dimensions are unavailable", () => {
    expect(getMeanSurfaceBrightness(object("jupiter"))).toBeNull();
    expect(getAngularSizeArcminutes(object("jupiter"))).toBeNull();
  });

  it("uses the larger published dimension and formats arcminutes", () => {
    expect(getAngularSizeArcminutes(object("andromeda"))).toBe(190);
    expect(describeAngularSize(object("andromeda"))).toBe("3.17° × 1.00°");
    expect(describeAngularSize(object("pleiades"))).toBe("1.83°");
  });

  it("classifies only galaxies, nebulae, and clusters as extended", () => {
    expect(isExtendedObject(object("andromeda"))).toBe(true);
    expect(isExtendedObject(object("orion-nebula"))).toBe(true);
    expect(isExtendedObject(object("pleiades"))).toBe(true);
    expect(isExtendedObject(object("jupiter"))).toBe(false);
  });

  it("treats only galaxies and nebulae as diffuse light", () => {
    expect(isDiffuseObject(object("andromeda"))).toBe(true);
    expect(isDiffuseObject(object("orion-nebula"))).toBe(true);
    expect(isDiffuseObject(object("pleiades"))).toBe(false);
    expect(isDiffuseObject(object("jupiter"))).toBe(false);
  });
});
