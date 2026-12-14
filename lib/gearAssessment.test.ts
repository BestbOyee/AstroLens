import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { assessEquipment } from "@/lib/equipment";
import type { PersonalEquipment } from "@/lib/equipmentCollection";
import { buildObservingGear, type ObservingGear } from "@/lib/equipmentGear";
import { evaluateObservingReport } from "@/lib/recommendations";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

const telescopeSpecs = {
  apertureMm: 130,
  focalLengthMm: 650,
  focuserBarrelInches: 1.25 as const,
};
const eyepiece25 = {
  focalLengthMm: 25,
  apparentFieldDegrees: 52,
  barrelInches: 1.25 as const,
};

function personal(
  id: string,
  category: PersonalEquipment["category"],
  displayName: string,
  specs: PersonalEquipment["specs"],
): PersonalEquipment {
  return {
    id,
    catalogId: null,
    category,
    displayName,
    ownership: "owned",
    specs,
    specsAreCustom: false,
    active: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const telescopeItem = personal(
  "t1",
  "telescope",
  "Test 130P",
  telescopeSpecs,
);
const eyepieceItem = personal("e1", "eyepiece", "Test Plössl 25", eyepiece25);

function gearWith({
  eyepiece = eyepieceItem,
  filters = [],
  eyepieceName,
}: {
  eyepiece?: PersonalEquipment | null;
  filters?: PersonalEquipment[];
  eyepieceName?: string;
} = {}): ObservingGear {
  return buildObservingGear({
    configuration: { id: "c1", name: "Night rig" },
    resolved: {
      telescope: telescopeItem,
      eyepiece: eyepiece
        ? { ...eyepiece, displayName: eyepieceName ?? eyepiece.displayName }
        : null,
      barlow: null,
      reducer: null,
      mount: null,
      filters,
      cameras: [],
      accessories: [],
    },
  });
}

const orion: AstronomicalObject = {
  id: "m42",
  name: "Orion Nebula",
  type: "nebula",
  magnitude: 4,
  description: "A bright emission nebula.",
  angularWidthArcminutes: 85,
  angularHeightArcminutes: 60,
};

const largeNebula: AstronomicalObject = {
  id: "test-large",
  name: "Large Nebula",
  type: "nebula",
  magnitude: 6,
  angularWidthArcminutes: 300,
  angularHeightArcminutes: 200,
};

const whirlpool: AstronomicalObject = {
  id: "test-small-galaxy",
  name: "Whirlpool Galaxy",
  type: "galaxy",
  magnitude: 8.4,
  angularWidthArcminutes: 11.2,
  angularHeightArcminutes: 6.9,
};

const planet: AstronomicalObject = {
  id: "jupiter",
  name: "Jupiter",
  type: "planet",
  body: "Jupiter",
  angularWidthArcminutes: 0.7,
};

describe("equipment suitability from saved gear", () => {
  it("frames a 85′ nebula in the 2° field and says so", () => {
    const result = assessEquipment({
      object: orion,
      telescope: null,
      eyepiece: null,
      gear: gearWith(),
    });

    expect(result.available).toBe(true);
    expect(result.magnification).toBeCloseTo(26, 6);
    expect(result.trueFieldOfViewDegrees).toBeCloseTo(2, 6);
    expect(result.fitsField).toBe(true);
    expect(result.positives.join(" ")).toContain("fits within");
    expect(result.summary).toContain("Night rig");
  });

  it("says a 5° object is larger than the 2° field", () => {
    const result = assessEquipment({
      object: largeNebula,
      telescope: null,
      eyepiece: null,
      gear: gearWith(),
    });

    expect(result.fitsField).toBe(false);
    expect(result.limitations.join(" ")).toContain("larger than");
    expect(result.factor).toBeLessThan(0.5);
  });

  it("scales the aperture factor with the saved aperture", () => {
    const small = assessEquipment({
      object: whirlpool,
      telescope: null,
      eyepiece: null,
      gear: gearWith(),
    });
    const largeGear = buildObservingGear({
      configuration: { id: "c3", name: "Large rig" },
      resolved: {
        telescope: personal("t3", "telescope", "Test 400", {
          apertureMm: 400,
          focalLengthMm: 1600,
          focuserBarrelInches: 2 as const,
        }),
        eyepiece: personal("e4", "eyepiece", "Test 25", {
          focalLengthMm: 25,
          apparentFieldDegrees: 52,
          barrelInches: 2 as const,
        }),
        barlow: null,
        reducer: null,
        mount: null,
        filters: [],
        cameras: [],
        accessories: [],
      },
    });

    const large = assessEquipment({
      object: whirlpool,
      telescope: null,
      eyepiece: null,
      gear: largeGear,
    });

    // The same object scores higher with more aperture on the same rules.
    expect(large.factor).toBeGreaterThan(small.factor);
  });

  it("flags a magnification above the aperture's practical ceiling", () => {
    const tinyEyepiece = personal("e2", "eyepiece", "Planetary 1.5", {
      focalLengthMm: 1.5,
      apparentFieldDegrees: 40,
      barrelInches: 1.25 as const,
    });
    const result = assessEquipment({
      object: planet,
      telescope: null,
      eyepiece: null,
      gear: gearWith({ eyepiece: tinyEyepiece }),
    });

    // 650 / 1.5 = 433×, above 2 × 130 mm.
    expect(result.magnification).toBeCloseTo(433.33, 2);
    expect(result.limitations.join(" ")).toContain("practical limit");
    expect(result.factor).toBeLessThan(0.7);
  });

  it("flags a very small exit pupil", () => {
    const result = assessEquipment({
      object: planet,
      telescope: null,
      eyepiece: null,
      gear: gearWith({
        eyepiece: personal("e3", "eyepiece", "Tiny 1.2", {
          focalLengthMm: 1.2,
          apparentFieldDegrees: 40,
          barrelInches: 1.25 as const,
        }),
      }),
    });

    // 130 / (650 / 1.2) = 0.24 mm exit pupil.
    expect(result.limitations.join(" ")).toContain("very small");
  });

  it("mentions a matched owned filter, and the absence of one", () => {
    const withFilter = assessEquipment({
      object: orion,
      telescope: null,
      eyepiece: null,
      gear: gearWith({
        filters: [
          personal("f1", "filter", "Test UHC", {
            filterKind: "uhc",
            filterUse: "visual",
          }),
        ],
      }),
    });
    expect(withFilter.positives.join(" ")).toContain("Test UHC");

    const withoutFilter = assessEquipment({
      object: orion,
      telescope: null,
      eyepiece: null,
      gear: gearWith(),
    });
    expect(withoutFilter.limitations.join(" ")).toContain("UHC");
  });

  it("returns no assessment when the setup has no aperture", () => {
    const gear = buildObservingGear({
      configuration: { id: "c2", name: "No aperture" },
      resolved: {
        telescope: personal("t2", "telescope", "Unknown tube", {
          focalLengthMm: 650,
        }),
        eyepiece: eyepieceItem,
        barlow: null,
        reducer: null,
        mount: null,
        filters: [],
        cameras: [],
        accessories: [],
      },
    });

    const result = assessEquipment({
      object: orion,
      telescope: null,
      eyepiece: null,
      gear,
    });

    expect(result.available).toBe(false);
    expect(result.factor).toBe(1);
    expect(result.summary).toContain("no telescope with a recorded aperture");
  });

  it("keeps the representative path unchanged without gear", () => {
    const result = assessEquipment({
      object: orion,
      telescope: null,
      eyepiece: null,
    });

    expect(result.available).toBe(false);
    expect(result.summary).toContain("No telescope is selected");
  });
});

describe("gear in the observing report", () => {
  const location: ObserverLocation = {
    latitude: 40.7128,
    longitude: -74.006,
    elevation: 10,
  };
  const horizon: HorizonProfile = { points: [] };
  const date = new Date("2026-01-15T03:00:00Z");
  const catalogNebula = astronomicalObjects.find(
    (object) => object.id === "orion-nebula",
  )!;
  const catalogGalaxy = astronomicalObjects.find(
    (object) => object.id === "andromeda",
  )!;

  it("uses the active gear's magnification instead of a representative one", () => {
    const report = evaluateObservingReport(
      [catalogNebula],
      location,
      horizon,
      date,
      6,
      { gear: gearWith() },
    );
    const equipment = report.recommendations[0].equipment;

    expect(equipment.available).toBe(true);
    expect(equipment.magnification).toBeCloseTo(26, 6);
    expect(equipment.trueFieldOfViewDegrees).toBeCloseTo(2, 6);
  });

  it("reports no equipment factor without gear or a representative selection", () => {
    const report = evaluateObservingReport(
      [catalogNebula],
      location,
      horizon,
      date,
      6,
    );
    const equipment = report.recommendations[0].equipment;

    expect(equipment.available).toBe(false);
    expect(equipment.factor).toBe(1);
  });

  it("changes the score when a wider eyepiece fixes the framing", () => {
    const tightEyepiece = personal("e9", "eyepiece", "Narrow 4 mm", {
      focalLengthMm: 4,
      apparentFieldDegrees: 40,
      barrelInches: 1.25 as const,
    });

    const tight = evaluateObservingReport(
      [catalogGalaxy],
      location,
      horizon,
      date,
      6,
      { gear: gearWith({ eyepiece: tightEyepiece }) },
    ).recommendations[0];
    const wideEyepiece = personal("e10", "eyepiece", "Wide 40 mm", {
      focalLengthMm: 40,
      apparentFieldDegrees: 68,
      barrelInches: 2 as const,
    });
    const wide = evaluateObservingReport(
      [catalogGalaxy],
      location,
      horizon,
      date,
      6,
      { gear: gearWith({ eyepiece: wideEyepiece }) },
    ).recommendations[0];

    expect(tight.equipment.fitsField).toBe(false);
    expect(wide.equipment.fitsField).toBe(true);
    expect(tight.equipment.factor).toBeLessThan(wide.equipment.factor);
  });
});
