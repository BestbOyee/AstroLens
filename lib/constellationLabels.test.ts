import { describe, expect, it } from "vitest";

import type { Constellation } from "@/data/stars";
import {
  buildConstellationLabels,
  MINIMUM_CONSTELLATION_LABEL_STARS,
} from "@/lib/constellationLabels";

const constellation = (
  name: string,
  stars: string[],
): Constellation => ({ name, stars });

describe("buildConstellationLabels", () => {
  it("places a label at the visible star centroid", () => {
    const labels = buildConstellationLabels(
      [constellation("Test", ["A", "B"])],
      [
        { name: "A", altitude: 30, azimuth: 10 },
        { name: "B", altitude: 30, azimuth: 20 },
      ],
    );

    expect(labels).toHaveLength(1);
    expect(labels[0].name).toBe("Test");
    expect(labels[0].altitude).toBeCloseTo(30, 0);
    expect(labels[0].azimuth).toBeCloseTo(15, 10);
    expect(labels[0].visibleStars).toBe(2);
  });

  it("deduplicates repeated star names in a chain", () => {
    const labels = buildConstellationLabels(
      [constellation("Loop", ["A", "B", "A"])],
      [
        { name: "A", altitude: 20, azimuth: 0 },
        { name: "B", altitude: 20, azimuth: 40 },
      ],
    );

    expect(labels[0].visibleStars).toBe(2);
  });

  it("skips constellations with too few visible stars", () => {
    const labels = buildConstellationLabels(
      [constellation("Hidden", ["A", "B"])],
      [{ name: "A", altitude: 10, azimuth: 0 }],
    );

    expect(labels).toEqual([]);
    expect(MINIMUM_CONSTELLATION_LABEL_STARS).toBe(2);
  });

  it("rejects an invalid minimum", () => {
    expect(() => buildConstellationLabels([], [], 0)).toThrow();
    expect(() =>
      buildConstellationLabels([], [], Number.NaN),
    ).toThrow();
  });
});
