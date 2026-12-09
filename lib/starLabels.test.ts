import { describe, expect, it } from "vitest";

import type { CatalogStar } from "@/data/stars";
import {
  LABELED_STAR_MAGNITUDE_LIMIT,
  selectLabeledStars,
} from "@/lib/starLabels";

const star = (
  name: string,
  magnitude: number,
): CatalogStar => ({
  name,
  rightAscension: 0,
  declination: 0,
  magnitude,
});

describe("selectLabeledStars", () => {
  it("keeps stars at or brighter than the magnitude limit", () => {
    const stars = [
      star("Vega", 0.03),
      star("Altair", 0.77),
      star("Boundary", 1.5),
      star("Faint", 1.51),
      star("Megrez", 3.32),
    ];

    expect(selectLabeledStars(stars).map((entry) => entry.name)).toEqual([
      "Vega",
      "Altair",
      "Boundary",
    ]);
    expect(LABELED_STAR_MAGNITUDE_LIMIT).toBe(1.5);
  });

  it("preserves the catalog order", () => {
    const stars = [star("Altair", 0.77), star("Deneb", 1.25)];

    expect(selectLabeledStars(stars)).toEqual(stars);
  });

  it("returns an empty list for an empty scene", () => {
    expect(selectLabeledStars([])).toEqual([]);
  });
});
