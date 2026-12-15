import { describe, expect, it } from "vitest";

import { getTelescope, getEyepiece } from "@/data/telescopes";
import {
  EMPTY_EQUIPMENT_COLLECTION,
  addConfiguration,
  addPersonalItem,
  setActiveConfiguration,
} from "@/lib/equipmentCollection";
import { selectObservingGear } from "@/lib/equipmentGear";
import {
  PLANETS,
  buildPhasePath,
  buildPlanetaryEquipmentAdvice,
  getAngularDiameterArcsec,
  getMoonDiscSummary,
  getNextPlanetaryEvent,
  getPhaseName,
  getPlanetDiscSummary,
  getPlanetSnapshot,
} from "@/lib/planetaryObservation";
import type { ObserverLocation } from "@/types/astronomy";

const NYC: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const WHEN = new Date("2026-12-15T03:00:00Z");
const JUPITER = PLANETS.find((planet) => planet.id === "jupiter")!;
const SATURN = PLANETS.find((planet) => planet.id === "saturn")!;

describe("planet catalog", () => {
  it("lists every catalog planet with physical radii", () => {
    expect(PLANETS.map((planet) => planet.id)).toEqual([
      "mercury",
      "venus",
      "mars",
      "jupiter",
      "saturn",
      "uranus",
      "neptune",
    ]);

    for (const planet of PLANETS) {
      expect(planet.radiusKm).toBeGreaterThan(1000);
      expect(planet.description.length).toBeGreaterThan(0);
    }
  });
});

describe("getAngularDiameterArcsec", () => {
  it("halves the angular size when distance doubles", () => {
    const near = getAngularDiameterArcsec(69911, 4);
    const far = getAngularDiameterArcsec(69911, 8);

    expect(near / far).toBeCloseTo(2, 6);
  });

  it("keeps Jupiter in its observed range", () => {
    const size = getAngularDiameterArcsec(69911, 4.2);

    expect(size).toBeGreaterThan(30);
    expect(size).toBeLessThan(60);
  });

  it("returns zero for an invalid distance", () => {
    expect(getAngularDiameterArcsec(69911, 0)).toBe(0);
    expect(getAngularDiameterArcsec(69911, Number.NaN)).toBe(0);
  });
});

describe("getPhaseName", () => {
  it("labels full and new", () => {
    expect(getPhaseName(0.99, "evening")).toBe("Full");
    expect(getPhaseName(0.01, "morning")).toBe("New");
  });

  it("uses morning and evening for the crescent direction", () => {
    expect(getPhaseName(0.3, "evening")).toBe("Waxing crescent");
    expect(getPhaseName(0.3, "morning")).toBe("Waning crescent");
    expect(getPhaseName(0.7, "evening")).toBe("Waxing gibbous");
    expect(getPhaseName(0.7, "morning")).toBe("Waning gibbous");
  });

  it("labels a half-lit planet as a quarter", () => {
    expect(getPhaseName(0.5, "evening")).toBe("Waxing quarter");
  });
});

describe("buildPhasePath", () => {
  it("returns a closed path with finite coordinates", () => {
    const path = buildPhasePath(0.35, "right");

    expect(path.startsWith("M")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);

    const commands = path.match(/[ML][-\d.]+ [-\d.]+/g) ?? [];

    expect(commands).toHaveLength(2 * (48 + 1));

    for (const command of commands) {
      const [, x, y] = command.match(/^[ML]([-\d.]+) ([-\d.]+)$/) ?? [];
      expect(Number.isFinite(Number(x))).toBe(true);
      expect(Number.isFinite(Number(y))).toBe(true);
    }
  });

  it("clamps out-of-range fractions", () => {
    expect(buildPhasePath(2, "right")).toBe(buildPhasePath(1, "right"));
    expect(buildPhasePath(-1, "left")).toBe(buildPhasePath(0, "left"));
  });

  it("mirrors the lit side", () => {
    expect(buildPhasePath(0.4, "left")).not.toBe(
      buildPhasePath(0.4, "right"),
    );
  });
});

describe("getPlanetDiscSummary", () => {
  it("returns phase and size without a location", () => {
    const summary = getPlanetDiscSummary("jupiter", WHEN);

    expect(summary).not.toBeNull();
    expect(summary!.angularDiameterArcsec).toBeGreaterThan(30);
    expect(summary!.angularDiameterArcsec).toBeLessThan(60);
    expect(summary!.phaseFraction).toBeGreaterThan(0.9);
    expect(summary!.phaseName).toBe("Full");
    expect(["left", "right"]).toContain(summary!.litSide);
  });

  it("returns null for a non-planet id", () => {
    expect(getPlanetDiscSummary("andromeda", WHEN)).toBeNull();
  });
});

describe("getMoonDiscSummary", () => {
  it("uses the real lunar phase and apparent size", () => {
    const summary = getMoonDiscSummary(
      NYC,
      new Date("2026-12-12T03:00:00Z"),
    );

    expect(summary.phaseFraction).toBeCloseTo(0.084, 2);
    expect(summary.phaseName).toBe("Waxing Crescent");
    expect(summary.litSide).toBe("right");
    // The Moon spans roughly 29–34 arcminutes across a lunation.
    expect(summary.angularDiameterArcsec).toBeGreaterThan(1600);
    expect(summary.angularDiameterArcsec).toBeLessThan(2040);
  });

  it("lights the opposite limb after full moon", () => {
    const summary = getMoonDiscSummary(
      NYC,
      new Date("2026-12-28T03:00:00Z"),
    );

    expect(summary.phaseFraction).toBeGreaterThan(0.5);
    expect(summary.phaseName).toBe("Waning Gibbous");
    expect(summary.litSide).toBe("left");
  });
});

describe("getNextPlanetaryEvent", () => {
  it("finds the next Jupiter opposition", () => {
    const event = getNextPlanetaryEvent("jupiter", WHEN);

    expect(event).not.toBeNull();
    expect(event!.title).toContain("opposition");
    expect(event!.time.getTime()).toBeGreaterThan(WHEN.getTime());
  });

  it("finds the next Venus elongation", () => {
    const event = getNextPlanetaryEvent("venus", WHEN);

    expect(event).not.toBeNull();
    expect(event!.title).toContain("elongation");
  });

  it("returns null for an unknown id", () => {
    expect(getNextPlanetaryEvent("andromeda", WHEN)).toBeNull();
  });
});

describe("getPlanetSnapshot", () => {
  const jupiter = getPlanetSnapshot(JUPITER, NYC, WHEN);

  it("returns plausible geometry for Jupiter", () => {
    expect(jupiter.altitude).toBeGreaterThan(-90);
    expect(jupiter.altitude).toBeLessThan(90);
    expect(jupiter.azimuth).toBeGreaterThanOrEqual(0);
    expect(jupiter.azimuth).toBeLessThan(360);
    expect(jupiter.angularDiameterArcsec).toBeGreaterThan(30);
    expect(jupiter.angularDiameterArcsec).toBeLessThan(60);
    expect(jupiter.phaseFraction).toBeGreaterThan(0.9);
    expect(jupiter.distanceAu).toBeGreaterThan(3);
    expect(jupiter.summary.length).toBeGreaterThan(0);
  });

  it("finds a rise, transit, and set within the local day", () => {
    expect(jupiter.rise).not.toBeNull();
    expect(jupiter.transit).not.toBeNull();
    expect(jupiter.set).not.toBeNull();
    expect(jupiter.transitAltitude).toBeGreaterThan(0);
  });

  it("keeps the rating consistent with altitude", () => {
    if (jupiter.clearAltitude <= 0) {
      expect(jupiter.rating).toBe("not-visible");
      expect(jupiter.visible).toBe(false);
    } else {
      expect(jupiter.rating).not.toBe("not-visible");
    }
  });

  it("reduces the altitude by a blocking horizon", () => {
    const walled = {
      points: Array.from({ length: 24 }, (_, index) => ({
        azimuth: index * 15,
        altitude: 85,
      })),
    };
    const blocked = getPlanetSnapshot(JUPITER, NYC, WHEN, walled);

    expect(blocked.clearAltitude).toBeLessThan(blocked.altitude);
    expect(blocked.rating).toBe("not-visible");
  });

  it("reports Saturn's ring tilt", () => {
    const saturn = getPlanetSnapshot(SATURN, NYC, WHEN);

    expect(saturn.ringTilt).not.toBeNull();
    expect(Math.abs(saturn.ringTilt!)).toBeLessThanOrEqual(30);
  });
});

describe("buildPlanetaryEquipmentAdvice", () => {
  const jupiter = getPlanetSnapshot(JUPITER, NYC, WHEN);
  const dob = getTelescope("dobsonian-8")!;
  const tenMm = getEyepiece("eyepiece-10")!;

  it("computes magnification, field, and exit pupil", () => {
    const advice = buildPlanetaryEquipmentAdvice(jupiter, dob, tenMm);

    expect(advice.available).toBe(true);
    expect(advice.magnification).toBeCloseTo(120, 5);
    expect(advice.trueFieldOfViewDegrees).toBeCloseTo(52 / 120, 5);
    expect(advice.exitPupilMm).toBeCloseTo(10 / (1200 / 203), 5);
    expect(advice.planetFractionOfField).toBeGreaterThan(0);
    expect(advice.planetFractionOfField!).toBeLessThan(1);
  });

  it("flags low magnification for planetary detail", () => {
    const advice = buildPlanetaryEquipmentAdvice(
      jupiter,
      getTelescope("starter-refractor")!,
      getEyepiece("eyepiece-32")!,
    );

    expect(advice.magnification).toBeCloseTo(12.5, 5);
    expect(advice.notes.join(" ")).toContain("below the");
  });

  it("explains missing equipment without inventing a setup", () => {
    const advice = buildPlanetaryEquipmentAdvice(jupiter, null, null);

    expect(advice.available).toBe(false);
    expect(advice.magnification).toBeNull();
    expect(advice.summary).toContain("Choose a telescope");
    expect(advice.notes).toEqual([]);
  });

  it("describes Saturn's ring presentation", () => {
    const saturn = getPlanetSnapshot(SATURN, NYC, WHEN);
    const advice = buildPlanetaryEquipmentAdvice(saturn, dob, tenMm);

    expect(advice.notes.join(" ")).toContain("rings");
  });

  it("uses the active setup instead of the representative profiles", () => {
    const telescope = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "telescope",
      displayName: "Test 130P",
      specs: { apertureMm: 130, focalLengthMm: 650 },
    });
    const eyepiece = addPersonalItem(telescope.collection, {
      category: "eyepiece",
      displayName: "Test Plössl 25",
      specs: { focalLengthMm: 25, apparentFieldDegrees: 52, barrelInches: 1.25 },
    });
    const setup = addConfiguration(eyepiece.collection, {
      name: "Test visual",
      telescopeItemId: telescope.item.id,
      eyepieceItemId: eyepiece.item.id,
      barlowItemId: null,
      reducerItemId: null,
      filterItemIds: [],
      mountItemId: null,
      cameraItemIds: [],
      accessoryItemIds: [],
      isDefault: true,
    });
    const gear = selectObservingGear(
      setActiveConfiguration(setup.collection, setup.configuration!.id),
    );

    const advice = buildPlanetaryEquipmentAdvice(jupiter, null, null, gear);

    expect(advice.available).toBe(true);
    expect(advice.telescopeName).toBe("Test 130P");
    expect(advice.eyepieceName).toBe("Test Plössl 25");
    expect(advice.magnification).toBeCloseTo(26, 5);
    expect(advice.exitPupilMm).toBeCloseTo(5, 5);
    expect(advice.summary).toContain("Test 130P");
  });

  it("explains a setup that has a telescope but no eyepiece", () => {
    const telescope = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "telescope",
      displayName: "Test 130P",
      specs: { apertureMm: 130, focalLengthMm: 650 },
    });
    const setup = addConfiguration(telescope.collection, {
      name: "Telescope only",
      telescopeItemId: telescope.item.id,
      eyepieceItemId: null,
      barlowItemId: null,
      reducerItemId: null,
      filterItemIds: [],
      mountItemId: null,
      cameraItemIds: [],
      accessoryItemIds: [],
      isDefault: true,
    });
    const gear = selectObservingGear(
      setActiveConfiguration(setup.collection, setup.configuration!.id),
    );

    const advice = buildPlanetaryEquipmentAdvice(jupiter, dob, tenMm, gear);

    expect(advice.available).toBe(false);
    expect(advice.magnification).toBeNull();
    expect(advice.telescopeName).toBe("Test 130P");
    expect(advice.eyepieceName).toBeNull();
    expect(advice.summary).toContain("no eyepiece");
    expect(advice.summary).not.toContain("Choose a telescope");
  });
});
