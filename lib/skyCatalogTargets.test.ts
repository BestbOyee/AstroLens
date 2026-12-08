import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { getCatalogPositions } from "@/lib/catalogPositions";
import { buildCatalogTargets } from "@/lib/skyCatalogTargets";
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

describe("buildCatalogTargets", () => {
  it("keeps catalog objects above the mathematical horizon", () => {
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
    ).filter((object) => object.position.altitude > 0);

    expect(targets.map((target) => target.id).sort()).toEqual(
      expected.map((object) => object.id).sort(),
    );
    expect(targets.every((target) => target.altitude > 0)).toBe(true);
  });

  it("drops objects below the mathematical horizon", () => {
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

    expect(targets.map((target) => target.id)).toEqual(["andromeda"]);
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

  it("leaves objects unblocked when no horizon has been measured", () => {
    const targets = buildCatalogTargets({
      objects: astronomicalObjects,
      location,
      date: winterNight,
      horizon: { points: [] },
    });

    expect(targets.every((target) => target.blocked === false)).toBe(true);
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
