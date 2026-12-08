import { describe, expect, it } from "vitest";

import {
  buildSkyGrid,
  SKY_GRID_SAMPLE_STEP_DEGREES,
  SKY_GRID_STEP_DEGREES,
} from "@/lib/skyGrid";

describe("buildSkyGrid", () => {
  it("builds altitude circles and azimuth meridians on the 30° grid", () => {
    const segments = buildSkyGrid();

    // Two altitude circles (30°, 60°) plus twelve meridians, sampled every 2°.
    expect(segments).toHaveLength(900);
    expect(SKY_GRID_STEP_DEGREES).toBe(30);
    expect(SKY_GRID_SAMPLE_STEP_DEGREES).toBe(2);
  });

  it("keeps every point inside the sky hemisphere", () => {
    const segments = buildSkyGrid();

    for (const segment of segments) {
      for (const point of [segment.from, segment.to]) {
        expect(point.altitude).toBeGreaterThanOrEqual(0);
        expect(point.altitude).toBeLessThanOrEqual(90);
        expect(point.azimuth).toBeGreaterThanOrEqual(0);
        expect(point.azimuth).toBeLessThanOrEqual(360);
      }
    }
  });

  it("does not draw an altitude circle on the horizon or zenith", () => {
    const circleAltitudes = new Set(
      buildSkyGrid()
        .filter((segment) => segment.from.altitude === segment.to.altitude)
        .map((segment) => segment.from.altitude),
    );

    expect(circleAltitudes.has(0)).toBe(false);
    expect(circleAltitudes.has(90)).toBe(false);
  });

  it("supports another divisor of 360°", () => {
    const segments = buildSkyGrid(45);

    expect(segments).toHaveLength(540);
  });

  it("rejects steps that do not make a stable grid", () => {
    expect(() => buildSkyGrid(0)).toThrow();
    expect(() => buildSkyGrid(-30)).toThrow();
    expect(() => buildSkyGrid(17)).toThrow();
    expect(() => buildSkyGrid(120)).toThrow();
  });
});
