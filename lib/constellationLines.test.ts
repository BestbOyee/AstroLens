import { describe, expect, it } from "vitest";

import {
  CONSTELLATION_LINE_COUNTS,
  CONSTELLATION_LINE_SOURCE,
  CONSTELLATION_SEGMENT_COUNT,
  CONSTELLATIONS,
} from "@/lib/constellationLines";
import { STAR_CATALOG } from "@/lib/starCatalog";

describe("IAU constellation line patterns", () => {
  it("records the Stellarium source and licence", () => {
    expect(CONSTELLATION_LINE_SOURCE.catalog).toContain("Stellarium");
    expect(CONSTELLATION_LINE_SOURCE.license).toBe("CC BY-SA 4.0");
    expect(CONSTELLATION_LINE_SOURCE.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(CONSTELLATION_LINE_COUNTS.constellations).toBe(88);
    expect(CONSTELLATION_LINE_COUNTS.lineStars).toBeGreaterThan(600);
  });

  it("covers all 88 constellations with unique names", () => {
    const names = new Set(CONSTELLATIONS.map((entry) => entry.name));

    expect(CONSTELLATIONS).toHaveLength(88);
    expect(names.size).toBe(88);
    expect(CONSTELLATION_SEGMENT_COUNT).toBeGreaterThan(500);
  });

  it("resolves every line star to the merged catalog", () => {
    const names = new Set(STAR_CATALOG.map((star) => star.name));

    for (const constellation of CONSTELLATIONS) {
      expect(constellation.stars.length).toBeGreaterThanOrEqual(2);

      for (const name of constellation.stars) {
        expect(names.has(name), `${constellation.name}: ${name}`).toBe(true);
      }
    }
  });

  it("keeps the published patterns for familiar constellations", () => {
    const orion = CONSTELLATIONS.find((entry) => entry.name === "Orion");
    const ursaMajor = CONSTELLATIONS.find(
      (entry) => entry.name === "Ursa Major",
    );

    expect(orion).toBeDefined();
    expect(orion!.stars).toContain("Betelgeuse");
    expect(orion!.stars).toContain("Rigel");
    expect(ursaMajor).toBeDefined();
    expect(ursaMajor!.stars).toContain("Dubhe");
    expect(ursaMajor!.stars).toContain("Alkaid");
  });

  it("does not connect a constellation to itself with a false segment", () => {
    // Joined polylines repeat an endpoint; the scene builder skips the
    // zero-length pair, so the chain must never contain a lone star.
    for (const constellation of CONSTELLATIONS) {
      expect(new Set(constellation.stars).size).toBeGreaterThanOrEqual(2);
    }
  });
});
