import { describe, expect, it } from "vitest";

import {
  EMPTY_EQUIPMENT_COLLECTION,
  addConfiguration,
  addPersonalItem,
  parseEquipmentCollection,
  serializeEquipmentCollection,
  setActiveConfiguration,
  setEyePupilMm,
  type EquipmentCollection,
} from "@/lib/equipmentCollection";
import {
  buildObservingGear,
  describeGearField,
  selectObservingGear,
} from "@/lib/equipmentGear";

/** A 130 mm f/5 reflector with a 25 mm Plössl: 650 / 25 = 26×, 2° field. */
function visualCollection(): {
  collection: EquipmentCollection;
  telescopeId: string;
  eyepieceId: string;
  configurationId: string;
} {
  const telescope = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
    category: "telescope",
    displayName: "Test 130P",
    specs: { apertureMm: 130, focalLengthMm: 650, focuserBarrelInches: 1.25 },
  });
  const eyepiece = addPersonalItem(telescope.collection, {
    category: "eyepiece",
    displayName: "Test Plössl 25",
    specs: {
      focalLengthMm: 25,
      apparentFieldDegrees: 52,
      barrelInches: 1.25,
    },
  });
  const setup = addConfiguration(eyepiece.collection, {
    name: "Visual night",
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

  return {
    collection: setActiveConfiguration(
      setup.collection,
      setup.configuration!.id,
    ),
    telescopeId: telescope.item.id,
    eyepieceId: eyepiece.item.id,
    configurationId: setup.configuration!.id,
  };
}

describe("active observing gear", () => {
  it("returns null when no setup is active", () => {
    expect(selectObservingGear(null)).toBeNull();
    expect(selectObservingGear(EMPTY_EQUIPMENT_COLLECTION)).toBeNull();
  });

  it("solves magnification, field, and exit pupil from the active setup", () => {
    const { collection } = visualCollection();
    const gear = selectObservingGear(collection)!;

    expect(gear.configurationName).toBe("Visual night");
    expect(gear.visual?.magnification).toBeCloseTo(26, 6);
    expect(gear.visual?.trueFieldDegrees).toBeCloseTo(2, 6);
    expect(gear.visual?.trueFieldMethod).toBe("afov");
    expect(gear.visual?.exitPupilMm).toBeCloseTo(5, 6);
    expect(gear.visual?.focalRatio).toBeCloseTo(5, 6);
    expect(gear.usable).toBe(true);
  });

  it("keeps an incomplete setup honest instead of inventing an eyepiece", () => {
    const telescope = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "telescope",
      displayName: "Test 130P",
      specs: { apertureMm: 130, focalLengthMm: 650 },
    });
    const setup = addConfiguration(telescope.collection, {
      name: "Tube only",
      telescopeItemId: telescope.item.id,
      eyepieceItemId: null,
      barlowItemId: null,
      reducerItemId: null,
      filterItemIds: [],
      mountItemId: null,
      cameraItemIds: [],
      accessoryItemIds: [],
      isDefault: false,
    });

    const gear = selectObservingGear(
      setActiveConfiguration(setup.collection, setup.configuration!.id),
    )!;

    expect(gear.eyepiece).toBeNull();
    expect(gear.visual?.magnification).toBeNull();
    expect(gear.visual?.apertureMm).toBe(130);
    expect(gear.usable).toBe(true);
  });

  it("applies a Barlow to magnification and a reducer to focal ratio", () => {
    const base = visualCollection();
    const barlow = addPersonalItem(base.collection, {
      category: "barlow",
      displayName: "Test Barlow 2x",
      specs: { barlowFactor: 2, barrelInches: 1.25 },
    });
    const setup = addConfiguration(barlow.collection, {
      name: "Barlow train",
      telescopeItemId: base.telescopeId,
      eyepieceItemId: base.eyepieceId,
      barlowItemId: barlow.item.id,
      reducerItemId: null,
      filterItemIds: [],
      mountItemId: null,
      cameraItemIds: [],
      accessoryItemIds: [],
      isDefault: false,
    });

    const gear = selectObservingGear(
      setActiveConfiguration(setup.collection, setup.configuration!.id),
    )!;

    expect(gear.factors.map((factor) => factor.kind)).toEqual(["barlow"]);
    expect(gear.visual?.magnification).toBeCloseTo(52, 6);
    expect(gear.visual?.trueFieldDegrees).toBeCloseTo(1, 6);
    expect(gear.visual?.exitPupilMm).toBeCloseTo(2.5, 6);
  });

  it("calculates the imaging field when the setup has a camera", () => {
    const base = visualCollection();
    const camera = addPersonalItem(base.collection, {
      category: "camera",
      displayName: "Test camera",
      specs: {
        sensorWidthMm: 19.1,
        sensorHeightMm: 13.0,
        resolutionX: 4144,
        resolutionY: 2822,
        pixelSizeUm: 4.63,
      },
    });
    const setup = addConfiguration(camera.collection, {
      name: "Imaging rig",
      telescopeItemId: base.telescopeId,
      eyepieceItemId: null,
      barlowItemId: null,
      reducerItemId: null,
      filterItemIds: [],
      mountItemId: null,
      cameraItemIds: [camera.item.id],
      accessoryItemIds: [],
      isDefault: false,
    });

    const gear = selectObservingGear(
      setActiveConfiguration(setup.collection, setup.configuration!.id),
    )!;

    // 2·atan(19.1 / 1300) = 1.6838°; 206.265 × 4.63 / 650 = 1.4694″/px.
    expect(gear.imaging?.available).toBe(true);
    expect(gear.imaging?.widthDegrees).toBeCloseTo(1.6838, 3);
    expect(gear.imaging?.pixelScaleArcsecPerPixel).toBeCloseTo(1.4694, 3);
    expect(gear.compatibility).not.toBeNull();
  });

  it("reports an incompatible barrel as incompatible, not as unknown", () => {
    const telescope = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "telescope",
      displayName: "Test 130P",
      specs: { apertureMm: 130, focalLengthMm: 650, focuserBarrelInches: 1.25 },
    });
    const eyepiece = addPersonalItem(telescope.collection, {
      category: "eyepiece",
      displayName: "Two-inch wide field",
      specs: {
        focalLengthMm: 30,
        apparentFieldDegrees: 82,
        barrelInches: 2,
      },
    });
    const setup = addConfiguration(eyepiece.collection, {
      name: "Mismatch",
      telescopeItemId: telescope.item.id,
      eyepieceItemId: eyepiece.item.id,
      barlowItemId: null,
      reducerItemId: null,
      filterItemIds: [],
      mountItemId: null,
      cameraItemIds: [],
      accessoryItemIds: [],
      isDefault: false,
    });

    const gear = selectObservingGear(
      setActiveConfiguration(setup.collection, setup.configuration!.id),
    )!;

    expect(gear.compatibility?.status).toBe("incompatible");
    expect(
      gear.compatibility?.checks.find((check) => check.label === "Eyepiece barrel")
        ?.status,
    ).toBe("incompatible");
  });

  it("compares the exit pupil with the stored observer pupil", () => {
    const { collection } = visualCollection();
    const withPupil = setEyePupilMm(collection, 4);

    expect(withPupil.eyePupilMm).toBe(4);

    const gear = selectObservingGear(withPupil)!;
    expect(gear.visual?.exitPupilCheck).toBe("larger");

    const withoutPupil = selectObservingGear(collection)!;
    expect(withoutPupil.visual?.exitPupilCheck).toBe("unknown");
  });

  it("validates a stored pupil instead of trusting it", () => {
    expect(
      parseEquipmentCollection({
        version: 1,
        items: [],
        configurations: [],
        activeConfigurationId: null,
        eyePupilMm: 12,
      }).eyePupilMm,
    ).toBeUndefined();
    expect(
      parseEquipmentCollection({
        version: 1,
        items: [],
        configurations: [],
        activeConfigurationId: null,
        eyePupilMm: 6.4,
      }).eyePupilMm,
    ).toBe(6.4);
  });

  it("builds gear for a configuration that is not active", () => {
    const { collection, configurationId } = visualCollection();
    const configuration = collection.configurations.find(
      (entry) => entry.id === configurationId,
    )!;

    const gear = buildObservingGear({
      configuration,
      resolved: {
        telescope: collection.items[0],
        eyepiece: collection.items[1],
        barlow: null,
        reducer: null,
        mount: null,
        filters: [],
        cameras: [],
        accessories: [],
      },
    });

    expect(gear.configurationId).toBe(configurationId);
    expect(describeGearField(gear)).toContain("Test Plössl 25");
    expect(describeGearField(gear)).toContain("26×");
    expect(describeGearField(gear)).toContain("2.00°");
  });

  it("round-trips gear data through the stored record", () => {
    const { collection } = visualCollection();
    const stored = parseEquipmentCollection(
      JSON.parse(serializeEquipmentCollection(collection)),
    );

    expect(stored.configurations).toHaveLength(1);
    expect(stored.activeConfigurationId).not.toBeNull();
    expect(selectObservingGear(stored)?.visual?.magnification).toBeCloseTo(26, 6);
  });
});
