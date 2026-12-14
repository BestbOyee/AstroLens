import { describe, expect, it } from "vitest";

import { EQUIPMENT_CATALOG, catalogCounts, getCatalogRecord } from "@/data/equipmentCatalog";
import {
  EQUIPMENT_CATEGORIES,
  assessCompatibility,
  filterCatalog,
  getExitPupilMm,
  getFocalRatio,
  getImageScaleArcsecPerPixel,
  getImagingFieldOfViewDegrees,
  getMagnification,
  getTrueFieldOfViewDegrees,
  matchesEquipmentQuery,
  summarizeSpecs,
  validateSpecs,
  type CatalogRecord,
} from "./equipmentCatalog";

describe("equipment catalog integrity", () => {
  it("has unique, non-empty identifiers", () => {
    const ids = EQUIPMENT_CATALOG.map((record) => record.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
  });

  it("fills every required catalog field", () => {
    for (const record of EQUIPMENT_CATALOG) {
      expect(record.manufacturer.trim().length, record.id).toBeGreaterThan(0);
      expect(record.name.trim().length, record.id).toBeGreaterThan(0);
      expect(record.productType.trim().length, record.id).toBeGreaterThan(0);
      expect(record.description.trim().length, record.id).toBeGreaterThan(0);
      expect(record.source.name.trim().length, record.id).toBeGreaterThan(0);
      expect(record.verification, record.id).toBe("manufacturer-listed");
    }
  });

  it("keeps every shipped record internally consistent", () => {
    for (const record of EQUIPMENT_CATALOG) {
      expect(validateSpecs(record.category, record.specs), record.id).toEqual([]);
    }
  });

  it("covers every supported category", () => {
    const counts = catalogCounts();

    for (const category of EQUIPMENT_CATEGORIES) {
      expect(counts[category] ?? 0, category).toBeGreaterThan(0);
    }
  });

  it("does not invent a specification that is missing", () => {
    expect(validateSpecs("camera", {})).toEqual([]);
    expect(validateSpecs("telescope", {})).toContain("A telescope needs an aperture.");
    expect(validateSpecs("eyepiece", {})).toContain(
      "An eyepiece needs an apparent field of view.",
    );
  });

  it("finds records by id and rejects an unknown id", () => {
    expect(getCatalogRecord("skywatcher-heritage-130p")?.name).toBe("Heritage 130P");
    expect(getCatalogRecord("not-a-product")).toBeNull();
    expect(getCatalogRecord(null)).toBeNull();
  });
});

describe("derived specifications", () => {
  const heritage = getCatalogRecord("skywatcher-heritage-130p")!;
  const plossl25 = getCatalogRecord("televue-plossl-25")!;

  it("derives a focal ratio from aperture and focal length", () => {
    expect(getFocalRatio(heritage.specs)).toBeCloseTo(5, 5);
    expect(getFocalRatio({})).toBeNull();
  });

  it("calculates magnification with and without a Barlow", () => {
    expect(
      getMagnification({
        telescope: heritage.specs,
        eyepiece: plossl25.specs,
      }),
    ).toBeCloseTo(26, 5);
    expect(
      getMagnification({
        telescope: heritage.specs,
        eyepiece: plossl25.specs,
        barlowFactor: 2,
      }),
    ).toBeCloseTo(52, 5);
  });

  it("returns null magnification when a value is missing or the factor is invalid", () => {
    expect(
      getMagnification({ telescope: {}, eyepiece: plossl25.specs }),
    ).toBeNull();
    expect(
      getMagnification({
        telescope: heritage.specs,
        eyepiece: plossl25.specs,
        barlowFactor: 0,
      }),
    ).toBeNull();
  });

  it("estimates true field from apparent field and magnification", () => {
    const magnification = getMagnification({
      telescope: heritage.specs,
      eyepiece: plossl25.specs,
    });

    expect(
      getTrueFieldOfViewDegrees({ eyepiece: plossl25.specs, magnification }),
    ).toBeCloseTo(50 / 26, 5);
    expect(
      getTrueFieldOfViewDegrees({ eyepiece: plossl25.specs, magnification: null }),
    ).toBeNull();
  });

  it("calculates exit pupil from aperture and magnification", () => {
    expect(
      getExitPupilMm({ telescope: heritage.specs, magnification: 26 }),
    ).toBeCloseTo(5, 5);
    expect(
      getExitPupilMm({ telescope: heritage.specs, magnification: 0 }),
    ).toBeNull();
  });

  it("calculates imaging field of view and image scale", () => {
    const camera = getCatalogRecord("zwo-asi2600mc-pro")!;
    const fov = getImagingFieldOfViewDegrees({
      camera: camera.specs,
      focalLengthMm: 600,
    });

    expect(fov).not.toBeNull();
    expect(fov!.widthDegrees).toBeCloseTo(2.244, 2);
    expect(fov!.heightDegrees).toBeCloseTo(1.499, 2);

    expect(
      getImageScaleArcsecPerPixel({
        camera: camera.specs,
        focalLengthMm: 600,
      }),
    ).toBeCloseTo(1.292, 2);

    // A 0.8× reducer widens the field and shortens the scale by the same ratio.
    const reduced = getImagingFieldOfViewDegrees({
      camera: camera.specs,
      focalLengthMm: 600,
      factor: 0.8,
    });
    expect(reduced!.widthDegrees / fov!.widthDegrees).toBeCloseTo(1.25, 2);
  });

  it("returns null imaging values when the sensor or focal length is missing", () => {
    expect(
      getImagingFieldOfViewDegrees({ camera: {}, focalLengthMm: 600 }),
    ).toBeNull();
    expect(
      getImageScaleArcsecPerPixel({ camera: {}, focalLengthMm: null }),
    ).toBeNull();
  });
});

describe("specification validation", () => {
  it("rejects implausible primary values", () => {
    expect(validateSpecs("telescope", { apertureMm: 5, focalLengthMm: 600 })).toContain(
      "Aperture must be between 20 mm and 1200 mm.",
    );
    expect(validateSpecs("barlow", { barlowFactor: 0.5 })).toContain(
      "A Barlow factor must be between 1.1× and 6×.",
    );
    expect(validateSpecs("reducer", { reducerFactor: 1.2 })).toContain(
      "A reducer factor must be between 0.4× and 0.99×.",
    );
    expect(
      validateSpecs("eyepiece", { barrelInches: 3 as never }),
    ).toContain("Barrel size must be 0.965, 1.25, or 2 inches.");
  });

  it("accepts a consistent sensor and rejects a contradictory one", () => {
    const consistent = {
      sensorWidthMm: 23.5,
      sensorHeightMm: 15.7,
      resolutionX: 6248,
      resolutionY: 4176,
      pixelSizeUm: 3.76,
    };

    expect(validateSpecs("camera", consistent)).toEqual([]);

    expect(
      validateSpecs("camera", { ...consistent, sensorWidthMm: 12 }),
    ).toContain("Sensor size disagrees with the pixel count and pixel size.");
  });

  it("rejects an inverted zoom range", () => {
    expect(validateSpecs("eyepiece", { zoomRangeMm: [24, 8] })).toContain(
      "A zoom range needs a lower focal length below the upper one.",
    );
  });
});

describe("compatibility", () => {
  const heritage = getCatalogRecord("skywatcher-heritage-130p")!;
  const skymax = getCatalogRecord("skywatcher-skymax-127")!;
  const plossl25 = getCatalogRecord("televue-plossl-25")!;
  const reducer = getCatalogRecord("celestron-reducer-063")!;
  const asi2600 = getCatalogRecord("zwo-asi2600mc-pro")!;
  const heq5 = getCatalogRecord("skywatcher-heq5-pro")!;
  const twoInchEyepiece = {
    ...plossl25.specs,
    barrelInches: 2 as const,
  };

  it("confirms a barrel that fits and rejects one that does not", () => {
    const fits = assessCompatibility({
      telescope: heritage.specs,
      eyepiece: plossl25.specs,
    });
    expect(fits.status).toBe("confirmed");

    const tooBig = assessCompatibility({
      telescope: heritage.specs,
      eyepiece: twoInchEyepiece,
    });
    expect(tooBig.status).toBe("incompatible");
    expect(tooBig.checks[0].detail).toContain("does not fit");
  });

  it("reports unknown when the barrel sizes are not recorded", () => {
    expect(
      assessCompatibility({ telescope: { apertureMm: 130 }, eyepiece: plossl25.specs })
        .status,
    ).toBe("unknown");
    expect(assessCompatibility({}).status).toBe("unknown");
  });

  it("marks a setup with an unchecked rule as potential, never confirmed", () => {
    const result = assessCompatibility({
      telescope: heritage.specs,
      eyepiece: plossl25.specs,
      mount: { payloadKg: 13.7 }, // no tube weight to compare
    });

    expect(result.status).toBe("potential");
  });

  it("checks the reducer against the optical design list", () => {
    expect(
      assessCompatibility({ telescope: skymax.specs, reducer: reducer.specs }).status,
    ).toBe("incompatible");
  });

  it("flags a load above the mount payload", () => {
    const result = assessCompatibility({
      telescope: { tubeWeightKg: 25 },
      mount: heq5.specs,
    });

    expect(result.status).toBe("incompatible");
    expect(result.checks.some((check) => check.label === "Mount payload")).toBe(true);
  });

  it("counts a camera weight toward the payload", () => {
    const result = assessCompatibility({
      telescope: { tubeWeightKg: 13 },
      camera: { ...asi2600.specs, weightGrams: 800 },
      mount: heq5.specs,
    });

    expect(result.status).toBe("incompatible");
  });
});

describe("catalog search and filters", () => {
  it("matches partial names regardless of case or accents", () => {
    const record = getCatalogRecord("televue-plossl-25")!;

    expect(matchesEquipmentQuery(record, "plossl")).toBe(true);
    expect(matchesEquipmentQuery(record, "PLÖSSL")).toBe(true);
    expect(matchesEquipmentQuery(record, "tele vue 25")).toBe(true);
    expect(matchesEquipmentQuery(record, "skywatcher")).toBe(false);
  });

  it("filters by category, design, aperture, and focal length", () => {
    const telescopes = filterCatalog(EQUIPMENT_CATALOG, { category: "telescope" });
    expect(telescopes.every((record) => record.category === "telescope")).toBe(true);

    const dobsonians = filterCatalog(EQUIPMENT_CATALOG, {
      category: "telescope",
      design: "dobsonian",
    });
    expect(dobsonians.length).toBeGreaterThan(0);
    expect(
      dobsonians.every((record) => record.specs.telescopeDesign === "dobsonian"),
    ).toBe(true);

    const large = filterCatalog(EQUIPMENT_CATALOG, {
      category: "telescope",
      minApertureMm: 150,
    });
    expect(
      large.every((record) => (record.specs.apertureMm ?? 0) >= 150),
    ).toBe(true);

    const short = filterCatalog(EQUIPMENT_CATALOG, {
      category: "telescope",
      maxFocalLengthMm: 700,
    });
    expect(
      short.every((record) => (record.specs.focalLengthMm ?? 0) <= 700),
    ).toBe(true);
  });

  it("sorts by aperture and name", () => {
    const byAperture = filterCatalog(EQUIPMENT_CATALOG, {
      category: "telescope",
      sort: "aperture-desc",
    });
    const apertures = byAperture.map((record) => record.specs.apertureMm ?? 0);

    expect(apertures).toEqual([...apertures].sort((a, b) => b - a));

    const byName = filterCatalog(EQUIPMENT_CATALOG, {
      category: "mount",
      sort: "name",
    });
    const names = byName.map((record) => record.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it("summarises a record without inventing missing values", () => {
    const record: CatalogRecord = {
      id: "empty",
      category: "telescope",
      productType: "Unknown",
      manufacturer: "Unknown",
      name: "Blank",
      description: "No values.",
      specs: {},
      source: { name: "None" },
      verification: "unverified",
    };

    expect(summarizeSpecs(record)).toBe("");
  });
});
