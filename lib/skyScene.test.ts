import { describe, expect, it } from "vitest";

import { CATALOG_STARS } from "@/data/stars";
import {
  CONSTELLATION_SEGMENT_COUNT,
  CONSTELLATIONS,
} from "@/lib/constellationLines";
import { STAR_CATALOG } from "@/lib/starCatalog";
import { getStarPosition } from "@/lib/starField";
import { buildSkyScene } from "@/lib/skyScene";
import type { ObserverLocation } from "@/types/astronomy";

const location: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const winterNight = new Date("2026-01-01T00:00:00Z");
const summerNight = new Date("2026-07-01T00:00:00Z");

describe("star catalog", () => {
  it("has unique, valid catalog entries", () => {
    const names = new Set(CATALOG_STARS.map((star) => star.name));

    expect(names.size).toBe(CATALOG_STARS.length);

    for (const star of CATALOG_STARS) {
      expect(star.rightAscension).toBeGreaterThanOrEqual(0);
      expect(star.rightAscension).toBeLessThan(24);
      expect(star.declination).toBeGreaterThanOrEqual(-90);
      expect(star.declination).toBeLessThanOrEqual(90);
      expect(Number.isFinite(star.magnitude)).toBe(true);
    }
  });

  it("resolves every constellation line to a catalog star", () => {
    const names = new Set(STAR_CATALOG.map((star) => star.name));

    expect(CONSTELLATIONS).toHaveLength(88);
    expect(CONSTELLATION_SEGMENT_COUNT).toBeGreaterThan(500);

    for (const constellation of CONSTELLATIONS) {
      expect(constellation.stars.length).toBeGreaterThanOrEqual(2);

      for (const name of constellation.stars) {
        expect(names.has(name), name).toBe(true);
      }
    }
  });
});

describe("buildSkyScene", () => {
  it("uses the same refracted positions as the catalog position function", () => {
    const scene = buildSkyScene({ location, date: winterNight });
    const vega = scene.stars.find((star) => star.name === "Vega");
    const catalogVega = STAR_CATALOG.find((star) => star.name === "Vega");

    expect(vega).toBeDefined();
    expect(catalogVega).toBeDefined();

    // The scene uses the catalog record's proper motion, so the comparison
    // must take the same astrometry.
    const expected = getStarPosition(catalogVega!, location, winterNight);

    expect(vega!.altitude).toBeCloseTo(expected.altitude, 10);
    expect(vega!.azimuth).toBeCloseTo(expected.azimuth, 10);
  });

  it("keeps Polaris near the observer's latitude", () => {
    const scene = buildSkyScene({ location, date: summerNight });
    const polaris = scene.stars.find((star) => star.name === "Polaris");

    expect(polaris).toBeDefined();
    expect(polaris!.altitude).toBeGreaterThan(39);
    expect(polaris!.altitude).toBeLessThan(42);
  });

  it("keeps stars across both hemispheres for the complete sphere", () => {
    const scene = buildSkyScene({ location, date: summerNight });
    const byName = new Map(scene.stars.map((star) => [star.name, star]));

    expect(scene.stars).toHaveLength(STAR_CATALOG.length);
    expect(byName.get("Vega")!.altitude).toBeGreaterThan(0);
    expect(byName.get("Rigel")!.altitude).toBeLessThan(0);
    expect(byName.get("Betelgeuse")!.altitude).toBeLessThan(0);
    expect(byName.get("Betelgeuse")!.altitude).toBeGreaterThanOrEqual(-90);
  });

  it("builds constellation segments from the full catalog", () => {
    const scene = buildSkyScene({ location, date: summerNight });
    const names = new Set(scene.stars.map((star) => star.name));

    expect(scene.constellationSegments.length).toBeGreaterThan(0);

    for (const segment of scene.constellationSegments) {
      expect(names.has(segment.from.name)).toBe(true);
      expect(names.has(segment.to.name)).toBe(true);
    }

    expect(
      scene.constellationSegments.some(
        (segment) =>
          segment.from.altitude < 0 || segment.to.altitude < 0,
      ),
    ).toBe(true);
  });

  it("keeps targets below the horizon and drops invalid positions", () => {
    const scene = buildSkyScene({
      location,
      date: winterNight,
      targets: [
        {
          id: "above",
          name: "Above",
          type: "nebula",
          altitude: 42,
          azimuth: 180,
          score: 80,
          blocked: true,
        },
        {
          id: "below",
          name: "Below",
          type: "nebula",
          altitude: -1,
          azimuth: 180,
          score: 80,
        },
        {
          id: "invalid",
          name: "Invalid",
          type: "nebula",
          altitude: Number.NaN,
          azimuth: 180,
          score: 80,
        },
      ],
    });

    expect(scene.targets.map((target) => target.id)).toEqual([
      "above",
      "below",
    ]);
    expect(scene.targets[0].blocked).toBe(true);
    expect(scene.targets[1].altitude).toBe(-1);
  });

  it("supports a caller-provided catalog subset", () => {
    const scene = buildSkyScene({
      location,
      date: winterNight,
      stars: [
        {
          name: "Test Star",
          rightAscension: 5.9195,
          declination: 7.4071,
          magnitude: 1,
        },
      ],
      constellations: [],
    });

    expect(scene.stars).toHaveLength(1);
    expect(scene.stars[0].name).toBe("Test Star");
    expect(scene.constellationSegments).toEqual([]);
  });

  it("rejects invalid dates and locations", () => {
    expect(() =>
      buildSkyScene({ location, date: new Date(Number.NaN) }),
    ).toThrow();

    expect(() =>
      buildSkyScene({
        location: { latitude: 100, longitude: 0 },
        date: winterNight,
      }),
    ).toThrow();
  });
});
