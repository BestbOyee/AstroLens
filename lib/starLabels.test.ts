import { describe, expect, it } from "vitest";

import type { CatalogStar } from "@/data/stars";
import {
  LABELED_STAR_MAGNITUDE_LIMIT,
  MID_ZOOM_STAR_MAGNITUDE_LIMIT,
  NARROW_ZOOM_STAR_MAGNITUDE_LIMIT,
  filterStarsByMagnitude,
  labelMagnitudeLimitForFov,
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

  it("reveals fainter labels as the field of view narrows", () => {
    expect(labelMagnitudeLimitForFov(95)).toBe(LABELED_STAR_MAGNITUDE_LIMIT);
    expect(labelMagnitudeLimitForFov(70)).toBe(
      MID_ZOOM_STAR_MAGNITUDE_LIMIT,
    );
    expect(labelMagnitudeLimitForFov(45)).toBe(
      NARROW_ZOOM_STAR_MAGNITUDE_LIMIT,
    );
    expect(labelMagnitudeLimitForFov(35)).toBe(
      NARROW_ZOOM_STAR_MAGNITUDE_LIMIT,
    );
    expect(labelMagnitudeLimitForFov(Number.NaN)).toBe(
      LABELED_STAR_MAGNITUDE_LIMIT,
    );
  });

  it("applies a caller-provided magnitude limit", () => {
    const stars = [star("Vega", 0.03), star("Faint", 2.2)];

    expect(
      selectLabeledStars(stars, NARROW_ZOOM_STAR_MAGNITUDE_LIMIT).map(
        (entry) => entry.name,
      ),
    ).toEqual(["Vega", "Faint"]);
  });
});

describe("filterStarsByMagnitude", () => {
  const stars = [
    star("Vega", 0.03),
    star("Altair", 0.77),
    star("Faint", 5.4),
    star("Fainter", 6.4),
  ];

  it("keeps only stars at or brighter than the render limit", () => {
    expect(
      filterStarsByMagnitude(stars, 1).map((entry) => entry.name),
    ).toEqual(["Vega", "Altair"]);
  });

  it("keeps a selected star even when it is fainter than the limit", () => {
    expect(
      filterStarsByMagnitude(stars, 1, (entry) => entry.name === "Fainter").map(
        (entry) => entry.name,
      ),
    ).toEqual(["Vega", "Altair", "Fainter"]);
  });

  it("returns the whole catalog for a non-finite limit", () => {
    expect(filterStarsByMagnitude(stars, Number.NaN)).toEqual(stars);
  });

  it("does not mutate the catalog", () => {
    const copy = [...stars];

    filterStarsByMagnitude(stars, 0);

    expect(stars).toEqual(copy);
  });
});
