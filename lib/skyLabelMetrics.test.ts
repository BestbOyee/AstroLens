import { describe, expect, it } from "vitest";

import {
  LABEL_SCREEN_PX,
  STAR_SIZE_MAX_PX,
  STAR_SIZE_MIN_PX,
  spriteWorldHeight,
  starBrightness,
  starSizePx,
} from "@/lib/skyLabelMetrics";

/** The projection the dome's perspective camera actually applies. */
function projectedPx(
  worldHeight: number,
  radius: number,
  fovDegrees: number,
  viewportHeight: number,
): number {
  return (
    (worldHeight * viewportHeight) /
    (2 * radius * Math.tan((fovDegrees * Math.PI) / 360))
  );
}

describe("dome screen metrics", () => {
  it("returns the world height that projects to the requested pixels", () => {
    for (const fovDegrees of [35, 55, 75, 95]) {
      for (const viewportHeight of [400, 610, 900]) {
        const worldHeight = spriteWorldHeight({
          screenPx: LABEL_SCREEN_PX.star,
          radius: 95,
          fovDegrees,
          viewportHeight,
        });

        expect(
          projectedPx(worldHeight, 95, fovDegrees, viewportHeight),
        ).toBeCloseTo(LABEL_SCREEN_PX.star, 6);
      }
    }
  });

  it("needs a larger world height as the field of view widens", () => {
    const base = {
      screenPx: 22,
      radius: 95,
      viewportHeight: 610,
    };
    const narrow = spriteWorldHeight({ ...base, fovDegrees: 35 });
    const wide = spriteWorldHeight({ ...base, fovDegrees: 95 });

    expect(wide).toBeGreaterThan(narrow);
  });

  it("rejects geometry that cannot project", () => {
    const base = {
      screenPx: 20,
      radius: 95,
      fovDegrees: 75,
      viewportHeight: 610,
    };

    expect(spriteWorldHeight({ ...base, radius: 0 })).toBe(0);
    expect(spriteWorldHeight({ ...base, viewportHeight: 0 })).toBe(0);
    expect(spriteWorldHeight({ ...base, fovDegrees: 0 })).toBe(0);
    expect(spriteWorldHeight({ ...base, fovDegrees: 180 })).toBe(0);
    expect(spriteWorldHeight({ ...base, screenPx: Number.NaN })).toBe(0);
  });

  it("sizes stars by magnitude with a clamped range", () => {
    expect(starSizePx(-1.45)).toBeGreaterThan(6.5);
    expect(starSizePx(3.37)).toBeLessThan(3.2);
    expect(starSizePx(6.5)).toBe(STAR_SIZE_MIN_PX);
    expect(starSizePx(-9)).toBe(STAR_SIZE_MAX_PX);
    expect(starSizePx(9)).toBe(STAR_SIZE_MIN_PX);
    expect(starSizePx(Number.NaN)).toBe(STAR_SIZE_MIN_PX);

    const magnitudes = [6.5, 5, 3.3, 2.5, 2, 1, 0, -1.45];
    for (let index = 1; index < magnitudes.length; index++) {
      expect(starSizePx(magnitudes[index])).toBeGreaterThan(
        starSizePx(magnitudes[index - 1]),
      );
    }

    // Sirius must read clearly brighter than a V 3.37 star, not 10% larger.
    expect(starSizePx(-1.45) / starSizePx(3.37)).toBeGreaterThan(2.2);
  });

  it("fades stars with magnitude without reaching zero", () => {
    expect(starBrightness(-1.45)).toBeGreaterThan(0.95);
    expect(starBrightness(3.37)).toBeLessThan(0.65);
    expect(starBrightness(6.5)).toBeCloseTo(0.38, 2);
    expect(starBrightness(9)).toBeGreaterThan(0.3);
    expect(starBrightness(-9)).toBeLessThanOrEqual(1);

    const magnitudes = [6.5, 5, 3.3, 2, 1, 0, -1.45];
    for (let index = 1; index < magnitudes.length; index++) {
      expect(starBrightness(magnitudes[index])).toBeGreaterThan(
        starBrightness(magnitudes[index - 1]),
      );
    }
  });
});
