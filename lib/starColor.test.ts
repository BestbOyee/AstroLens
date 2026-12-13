import { describe, expect, it } from "vitest";

import {
  colorIndexToTemperature,
  NEUTRAL_STAR_COLOR,
  starColorFromColorIndex,
} from "@/lib/starColor";

function channels(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

describe("star colour from B−V", () => {
  it("turns a hotter, bluer star bluer and a cooler star redder", () => {
    const [hotRed, , hotBlue] = channels(starColorFromColorIndex(-0.2));
    const [coolRed, , coolBlue] = channels(starColorFromColorIndex(1.8));

    expect(hotBlue).toBeGreaterThan(hotRed);
    expect(coolRed).toBeGreaterThan(coolBlue);
  });

  it("keeps a solar colour index close to white", () => {
    const [red, green, blue] = channels(starColorFromColorIndex(0.65));

    expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThan(
      45,
    );
  });

  it("stays muted rather than a saturated rainbow", () => {
    const [, green] = channels(starColorFromColorIndex(-0.3));

    // Even the hottest stars keep a substantial green channel.
    expect(green).toBeGreaterThan(170);
  });

  it("returns neutral for missing or non-finite photometry", () => {
    expect(starColorFromColorIndex(undefined)).toBe(NEUTRAL_STAR_COLOR);
    expect(starColorFromColorIndex(null)).toBe(NEUTRAL_STAR_COLOR);
    expect(starColorFromColorIndex(Number.NaN)).toBe(NEUTRAL_STAR_COLOR);
  });

  it("clamps extreme colour indices instead of extrapolating", () => {
    expect(colorIndexToTemperature(-10)).toBe(colorIndexToTemperature(-0.4));
    expect(colorIndexToTemperature(10)).toBe(colorIndexToTemperature(2.2));
    expect(Number.isFinite(colorIndexToTemperature(0))).toBe(true);
  });
});
