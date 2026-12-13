import { describe, expect, it } from "vitest";

import { CATALOG_STARS, type CatalogStar } from "@/data/stars";
import {
  normalizeCatalogSearchText,
  STAR_CATALOG,
  STAR_CATALOG_FILTER,
  STAR_CATALOG_SOURCE,
} from "@/lib/starCatalog";

/**
 * Independent anchors transcribed from the IAU Catalog of Star Names. They
 * guard the data file against a mistyped coordinate or magnitude; positions
 * are J2000 and magnitudes are V-band.
 */
const ANCHOR_STARS: readonly CatalogStar[] = [
  { name: "Sirius", rightAscension: 6.752477, declination: -16.716116, magnitude: -1.45 },
  { name: "Canopus", rightAscension: 6.399197, declination: -52.695661, magnitude: -0.62 },
  { name: "Arcturus", rightAscension: 14.26102, declination: 19.182409, magnitude: -0.05 },
  { name: "Vega", rightAscension: 18.615649, declination: 38.783689, magnitude: 0.03 },
  { name: "Capella", rightAscension: 5.278155, declination: 45.997991, magnitude: 0.08 },
  { name: "Rigel", rightAscension: 5.242298, declination: -8.201638, magnitude: 0.18 },
  { name: "Betelgeuse", rightAscension: 5.919529, declination: 7.407064, magnitude: 0.45 },
  { name: "Achernar", rightAscension: 1.628568, declination: -57.236753, magnitude: 0.45 },
  { name: "Altair", rightAscension: 19.846388, declination: 8.868321, magnitude: 0.76 },
  { name: "Deneb", rightAscension: 20.690532, declination: 45.280339, magnitude: 1.25 },
  { name: "Polaris", rightAscension: 2.530304, declination: 89.264109, magnitude: 2.13 },
];

function angularSeparation(first: CatalogStar, second: CatalogStar): number {
  const toRadians = Math.PI / 180;
  const firstRa = first.rightAscension * 15 * toRadians;
  const secondRa = second.rightAscension * 15 * toRadians;
  const firstDec = first.declination * toRadians;
  const secondDec = second.declination * toRadians;

  const cosine =
    Math.sin(firstDec) * Math.sin(secondDec) +
    Math.cos(firstDec) * Math.cos(secondDec) * Math.cos(firstRa - secondRa);

  return Math.acos(Math.max(-1, Math.min(1, cosine))) / toRadians;
}

describe("bright-star catalog", () => {
  it("matches the published anchors", () => {
    const byName = new Map(CATALOG_STARS.map((star) => [star.name, star]));

    for (const anchor of ANCHOR_STARS) {
      const star = byName.get(anchor.name);

      expect(star, anchor.name).toBeDefined();
      expect(star!.rightAscension).toBeCloseTo(anchor.rightAscension, 5);
      expect(star!.declination).toBeCloseTo(anchor.declination, 4);
      expect(star!.magnitude).toBeCloseTo(anchor.magnitude, 2);
    }
  });

  it("uses a Hipparcos position for the non-IAU Navi entry", () => {
    const navi = CATALOG_STARS.find((star) => star.name === "Navi");

    expect(navi).toBeDefined();
    expect(navi!.rightAscension).toBeCloseTo(0.9451475, 5);
    expect(navi!.declination).toBeCloseTo(60.71674, 4);
    expect(navi!.magnitude).toBeCloseTo(2.47, 2);
  });

  it("is a unique, bounded bright-star set", () => {
    const names = new Set(CATALOG_STARS.map((star) => star.name));

    expect(names.size).toBe(CATALOG_STARS.length);
    expect(CATALOG_STARS).toHaveLength(143);

    for (const star of CATALOG_STARS) {
      expect(Number.isFinite(star.rightAscension)).toBe(true);
      expect(Number.isFinite(star.declination)).toBe(true);
      expect(Number.isFinite(star.magnitude)).toBe(true);
      expect(star.magnitude).toBeGreaterThanOrEqual(-2);
      expect(star.magnitude).toBeLessThanOrEqual(3.4);
    }
  });

  it("keeps separate naked-eye points", () => {
    // Components closer than this would render as one star. Toliman (alpha
    // Centauri B) is deliberately omitted for that reason.
    for (let first = 0; first < CATALOG_STARS.length; first++) {
      for (let second = first + 1; second < CATALOG_STARS.length; second++) {
        expect(
          angularSeparation(CATALOG_STARS[first], CATALOG_STARS[second]),
          `${CATALOG_STARS[first].name} / ${CATALOG_STARS[second].name}`,
        ).toBeGreaterThan(0.1);
      }
    }
  });
});

describe("merged star catalog", () => {
  it("records its HYG source, version, and filter", () => {
    expect(STAR_CATALOG_SOURCE.catalog).toContain("HYG");
    expect(STAR_CATALOG_SOURCE.equinox).toBe("J2000.0");
    expect(STAR_CATALOG_SOURCE.license).toContain("CC BY-SA");
    expect(STAR_CATALOG_SOURCE.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(STAR_CATALOG_FILTER.maxVMagnitude).toBe(6.5);
    expect(STAR_CATALOG.length).toBeGreaterThan(8000);
  });

  it("has exactly one record per star", () => {
    const names = new Set(STAR_CATALOG.map((star) => star.name));
    const hips = STAR_CATALOG.map((star) => star.hip).filter(
      (hip): hip is number => hip !== undefined,
    );

    expect(names.size).toBe(STAR_CATALOG.length);
    expect(new Set(hips).size).toBe(hips.length);
  });

  it("keeps every curated star, with its IAU name authoritative", () => {
    const byName = new Map(STAR_CATALOG.map((star) => [star.name, star]));

    for (const curated of CATALOG_STARS) {
      const merged = byName.get(curated.name);

      expect(merged, curated.name).toBeDefined();
      expect(merged!.rightAscension).toBeCloseTo(curated.rightAscension, 5);
      expect(merged!.declination).toBeCloseTo(curated.declination, 4);
      expect(merged!.magnitude).toBeCloseTo(curated.magnitude, 2);
      expect(merged!.properName).toBe(curated.name);
    }
  });

  it("resolves designations and alternative names to the same star", () => {
    const vega = STAR_CATALOG.find((star) => star.name === "Vega");

    expect(vega).toBeDefined();
    expect(vega!.hip).toBe(91262);
    expect(vega!.bayer).toBe("Alpha Lyrae");
    expect(vega!.flamsteed).toBe("3 Lyrae");
    expect(vega!.constellationName).toBe("Lyra");
    expect(vega!.spectralType).toBe("A0Vvar");
    expect(vega!.distancePc).toBeGreaterThan(7);
    expect(vega!.distancePc).toBeLessThan(9);
    expect(vega!.searchText).toContain("alpha lyrae");
    expect(vega!.searchText).toContain("hip 91262");
    expect(vega!.searchText).toContain("lyra");
  });

  it("only merges records inside the HYG magnitude limit", () => {
    for (const star of STAR_CATALOG) {
      expect(Number.isFinite(star.rightAscension)).toBe(true);
      expect(star.rightAscension).toBeGreaterThanOrEqual(0);
      expect(star.rightAscension).toBeLessThan(24);
      expect(star.declination).toBeGreaterThanOrEqual(-90);
      expect(star.declination).toBeLessThanOrEqual(90);
      expect(star.magnitude).toBeLessThanOrEqual(7);
    }

    // The only stars above the V ≤ 6.5 filter are the two endpoints of an IAU
    // constellation line pattern (V 6.6 and 6.65).
    const beyondLimit = STAR_CATALOG.filter((star) => star.magnitude > 6.5);

    expect(beyondLimit).toHaveLength(2);
    expect(beyondLimit.every((star) => star.magnitude <= 6.7)).toBe(true);
  });

  it("counts named and designated stars honestly", () => {
    const named = STAR_CATALOG.filter((star) => star.properName);
    const unnamed = STAR_CATALOG.filter(
      (star) => !star.properName && !star.bayer && !star.flamsteed,
    );

    expect(named.length).toBeGreaterThan(300);
    expect(unnamed.length).toBeGreaterThan(0);
    expect(unnamed.every((star) => /^HIP \d+$/.test(star.name))).toBe(true);
  });

  it("normalizes search keys consistently", () => {
    expect(normalizeCatalogSearchText("Boötis")).toBe("bootis");
    expect(normalizeCatalogSearchText("NGC 5055")).toBe("ngc 5055");
    expect(normalizeCatalogSearchText("  M 63 ")).toBe("m 63");
  });
});
