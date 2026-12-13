import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { getCatalogPositions } from "@/lib/catalogPositions";
import { getMoonConditions } from "@/lib/observingConditions";
import {
  buildCatalogTargets,
  buildConstellationTargets,
  buildStarTargets,
  constellationTargetId,
  starTargetId,
} from "@/lib/skyCatalogTargets";
import { CONSTELLATIONS } from "@/lib/constellationLines";
import { buildSkyScene } from "@/lib/skyScene";
import { searchSkyTargets } from "@/lib/skyObjectSearch";
import type { SkyStar } from "@/lib/skyScene";
import type { ObserverLocation } from "@/types/astronomy";

const location: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const winterNight = new Date("2026-01-01T00:00:00Z");
const allBlocked = {
  points: [
    { azimuth: 0, altitude: 90 },
    { azimuth: 180, altitude: 90 },
  ],
};

const visibleStars: SkyStar[] = [
  {
    name: "Vega",
    rightAscension: 18.615649,
    declination: 38.783689,
    magnitude: 0.03,
    altitude: 62.4,
    azimuth: 81.2,
  },
  {
    name: "Kaus Australis",
    rightAscension: 18.402866,
    declination: -34.384616,
    magnitude: 1.79,
    altitude: 21.5,
    azimuth: 187.3,
  },
];

describe("buildCatalogTargets", () => {
  it("positions every catalog object on the complete sphere", () => {
    const targets = buildCatalogTargets({
      objects: astronomicalObjects,
      location,
      date: winterNight,
      horizon: { points: [] },
    });
    const expected = getCatalogPositions(
      astronomicalObjects,
      location,
      winterNight,
    );

    expect(targets.map((target) => target.id).sort()).toEqual(
      expected.map((object) => object.id).sort(),
    );
    expect(targets.some((target) => target.altitude < 0)).toBe(true);
  });

  it("carries catalogue identifiers for search and details", () => {
    const targets = buildCatalogTargets({
      objects: astronomicalObjects,
      location,
      date: winterNight,
      horizon: { points: [] },
    });
    const byId = new Map(targets.map((target) => [target.id, target]));

    expect(byId.get("andromeda")!.searchText).toContain("m31");
    expect(byId.get("m63")!.subtitle).toContain("M63");
    expect(byId.get("m63")!.searchText).toContain("ngc 5055");
    expect(byId.get("m63")!.searchText).toContain("sunflower galaxy");
    expect(byId.get("m63")!.searchText).toContain("canes venatici");
  });

  it("keeps objects below the horizon and marks them blocked", () => {
    const sun = astronomicalObjects.find((object) => object.id === "sun");
    const andromeda = astronomicalObjects.find(
      (object) => object.id === "andromeda",
    );

    const targets = buildCatalogTargets({
      objects: [sun!, andromeda!],
      location,
      date: winterNight,
      horizon: { points: [] },
    });
    const byId = new Map(targets.map((target) => [target.id, target]));

    expect(targets.map((target) => target.id)).toEqual(["sun", "andromeda"]);
    expect(byId.get("sun")!.altitude).toBeLessThan(0);
    expect(byId.get("sun")!.blocked).toBe(true);
    expect(byId.get("andromeda")!.blocked).toBe(false);
  });

  it("marks objects hidden by the measured horizon instead of dropping them", () => {
    const targets = buildCatalogTargets({
      objects: astronomicalObjects,
      location,
      date: winterNight,
      horizon: allBlocked,
    });

    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every((target) => target.blocked)).toBe(true);
  });

  it("does not block above-horizon objects when no horizon has been measured", () => {
    const targets = buildCatalogTargets({
      objects: astronomicalObjects,
      location,
      date: winterNight,
      horizon: { points: [] },
    });

    expect(
      targets
        .filter((target) => target.altitude > 0)
        .every((target) => target.blocked === false),
    ).toBe(true);
    expect(
      targets
        .filter((target) => target.altitude < 0)
        .every((target) => target.blocked === true),
    ).toBe(true);
  });

  it("attaches current phase and angular size to planets and the Moon", () => {
    const targets = buildCatalogTargets({
      objects: astronomicalObjects,
      location,
      date: winterNight,
      horizon: { points: [] },
    });
    const litBodies = targets.filter(
      (target) => target.type === "planet" || target.type === "moon",
    );
    const moon = targets.find((target) => target.id === "moon");
    const moonConditions = getMoonConditions(location, winterNight);

    expect(litBodies.length).toBeGreaterThan(0);
    expect(moon).toBeDefined();

    for (const body of litBodies) {
      expect(body.angularDiameterArcsec).toBeGreaterThan(0);
      expect(body.phaseFraction).toBeGreaterThanOrEqual(0);
      expect(body.phaseFraction).toBeLessThanOrEqual(1);
      expect(body.phaseName?.length).toBeGreaterThan(0);
      expect(["left", "right"]).toContain(body.phaseLitSide);
    }

    expect(moon!.phaseFraction).toBeCloseTo(moonConditions.illumination, 10);
    expect(moon!.phaseName).toBe(moonConditions.phase);
    expect(moon!.phaseLitSide).toBe("right");
    expect(moon!.angularDiameterArcsec).toBeGreaterThan(1600);
    expect(moon!.angularDiameterArcsec).toBeLessThan(2040);

    for (const target of targets.filter(
      (entry) => entry.type !== "planet" && entry.type !== "moon",
    )) {
      expect(target.phaseFraction).toBeUndefined();
      expect(target.angularDiameterArcsec).toBeUndefined();
    }
  });

  it("uses the same positions as the catalog position layer", () => {
    const targets = buildCatalogTargets({
      objects: [astronomicalObjects.find((object) => object.id === "andromeda")!],
      location,
      date: winterNight,
      horizon: { points: [] },
    });
    const expected = getCatalogPositions(
      astronomicalObjects.filter((object) => object.id === "andromeda"),
      location,
      winterNight,
    )[0];

    expect(targets).toHaveLength(1);
    expect(targets[0].altitude).toBeCloseTo(expected.position.altitude, 10);
    expect(targets[0].azimuth).toBeCloseTo(expected.position.azimuth, 10);
  });
});

describe("starTargetId", () => {
  it("builds a stable, slugged id under the star prefix", () => {
    expect(starTargetId("Vega")).toBe("star:vega");
    expect(starTargetId("Kaus Australis")).toBe("star:kaus-australis");
    expect(starTargetId("Cor Caroli")).toBe("star:cor-caroli");
  });

  it("strips accents so ids match the finder's normalization", () => {
    expect(starTargetId("Alcyóne")).toBe("star:alcyone");
  });
});

describe("buildStarTargets", () => {
  it("turns positioned stars into selectable targets without moving them", () => {
    const targets = buildStarTargets({
      stars: visibleStars,
      horizon: { points: [] },
    });

    expect(targets.map((target) => target.id)).toEqual([
      "star:vega",
      "star:kaus-australis",
    ]);
    expect(targets.map((target) => target.type)).toEqual(["star", "star"]);
    expect(targets[0].magnitude).toBe(0.03);
    expect(targets[0].altitude).toBe(62.4);
    expect(targets[0].azimuth).toBe(81.2);
  });

  it("marks stars hidden by the measured horizon instead of dropping them", () => {
    const targets = buildStarTargets({
      stars: visibleStars,
      horizon: allBlocked,
    });

    expect(targets).toHaveLength(visibleStars.length);
    expect(targets.every((target) => target.blocked)).toBe(true);
  });

  it("leaves stars unblocked when no horizon has been measured", () => {
    const targets = buildStarTargets({
      stars: visibleStars,
      horizon: { points: [] },
    });

    expect(targets.every((target) => target.blocked === false)).toBe(true);
  });

  it("skips stars without finite scene positions", () => {
    const targets = buildStarTargets({
      stars: [
        ...visibleStars,
        { ...visibleStars[0], name: "Broken", altitude: Number.NaN },
      ],
      horizon: { points: [] },
    });

    expect(targets.map((target) => target.name)).toEqual([
      "Vega",
      "Kaus Australis",
    ]);
  });
});

describe("buildConstellationTargets", () => {
  const scene = buildSkyScene({ location, date: winterNight });

  it("offers a pattern only when at least two members are above the horizon", () => {
    const targets = buildConstellationTargets({
      constellations: CONSTELLATIONS,
      stars: scene.stars,
      horizon: { points: [] },
    });

    expect(targets.length).toBeGreaterThan(10);
    expect(targets.length).toBeLessThanOrEqual(88);

    for (const target of targets) {
      expect(target.type).toBe("constellation");
      expect(target.id).toBe(constellationTargetId(target.name));
      expect(target.altitude).toBeGreaterThan(0);
      expect(target.azimuth).toBeGreaterThanOrEqual(0);
      expect(target.azimuth).toBeLessThan(360);
      expect(target.subtitle).toMatch(/visible stars$/);
    }
  });

  it("ranks a constellation name ahead of its individual stars", () => {
    const constellationTargets = buildConstellationTargets({
      constellations: CONSTELLATIONS,
      stars: scene.stars,
      horizon: { points: [] },
    });
    const starTargets = buildStarTargets({
      stars: scene.stars,
      horizon: { points: [] },
    });
    const orion = constellationTargets.find(
      (target) => target.name === "Orion",
    );

    expect(orion).toBeDefined();

    const results = searchSkyTargets(
      [...constellationTargets, ...starTargets],
      "Orion",
      5,
    );

    expect(results[0]?.id).toBe(constellationTargetId("Orion"));
  });
});
