import { describe, expect, it } from "vitest";

import type { EquipmentSpecs } from "@/lib/equipmentCatalog";
import {
  OPTICAL_FORMULAS,
  buildImagingPerformance,
  buildVisualPerformance,
  getDawesLimitArcsec,
  getEffectiveFocalLength,
  getExitPupilMm,
  getFieldStopTrueFieldOfViewDegrees,
  getFocalRatio,
  getImageScaleArcsecPerPixel,
  getImagingFieldOfViewDegrees,
  getLightGatheringAreaCm2,
  getLightGatheringRatio,
  getLimitingMagnitudeEstimate,
  getMagnification,
  getNakedEyeLimitForBortle,
  getRayleighLimitArcsec,
  getTrueFieldOfViewDegrees,
  opticalFactorsFromSpecs,
} from "./optics";

/**
 * Reference values in these tests were computed independently, from the
 * published formulas and a calculator, not by calling the implementation.
 *
 * Example: 200 mm aperture at 1000 mm focal length with a 10 mm, 50° eyepiece
 * gives 1000 / 10 = 100×, 50 / 100 = 0.5°, and 200 / 100 = 2 mm exit pupil.
 */
const reflector200: EquipmentSpecs = {
  apertureMm: 200,
  focalLengthMm: 1000,
  telescopeDesign: "newtonian",
};
const eyepiece10: EquipmentSpecs = {
  focalLengthMm: 10,
  apparentFieldDegrees: 50,
  barrelInches: 1.25,
};

describe("primary optical calculations", () => {
  it("matches a hand-computed 200 mm f/5 train", () => {
    expect(getFocalRatio(reflector200)).toBeCloseTo(5, 10);

    const magnification = getMagnification({
      telescope: reflector200,
      eyepiece: eyepiece10,
    });
    expect(magnification).toBeCloseTo(100, 10);

    expect(
      getTrueFieldOfViewDegrees({ eyepiece: eyepiece10, magnification }),
    ).toBeCloseTo(0.5, 10);
    expect(
      getExitPupilMm({ telescope: reflector200, magnification }),
    ).toBeCloseTo(2, 10);
  });

  it("prefers the field-stop method when a field stop is published", () => {
    // 57.2958 × 20 mm ÷ 750 mm = 1.52789°.
    const stopField = getFieldStopTrueFieldOfViewDegrees({
      eyepiece: { fieldStopMm: 20 },
      effectiveFocalLengthMm: 750,
    });

    expect(stopField).toBeCloseTo(1.5279, 4);
    expect(
      getFieldStopTrueFieldOfViewDegrees({
        eyepiece: {},
        effectiveFocalLengthMm: 750,
      }),
    ).toBeNull();
  });

  it("reports which method produced the headline field", () => {
    const withStop = buildVisualPerformance({
      telescope: reflector200,
      eyepiece: { focalLengthMm: 25, apparentFieldDegrees: 52, fieldStopMm: 22 },
    });
    // 57.2958 × 22 ÷ 1000 = 1.2605°, not 52 ÷ 40 = 1.3°.
    expect(withStop.trueFieldMethod).toBe("field-stop");
    expect(withStop.trueFieldDegrees).toBeCloseTo(1.2605, 4);
    expect(withStop.fieldStopTrueFieldDegrees).toBeCloseTo(1.2605, 4);

    const withoutStop = buildVisualPerformance({
      telescope: reflector200,
      eyepiece: eyepiece10,
    });
    expect(withoutStop.trueFieldMethod).toBe("afov");
    expect(
      withoutStop.notes.some((note) => note.includes("apparent-field estimate")),
    ).toBe(true);
  });

  it("matches reference angular resolution criteria", () => {
    expect(getDawesLimitArcsec(200)).toBeCloseTo(0.58, 10);
    expect(getRayleighLimitArcsec(200)).toBeCloseTo(0.69, 10);
    expect(getDawesLimitArcsec(null)).toBeNull();
  });

  it("computes collecting area and aperture ratios", () => {
    // π × (100 mm)² = 31 416 mm² = 314.16 cm².
    expect(getLightGatheringAreaCm2(200)).toBeCloseTo(314.159, 3);
    expect(getLightGatheringRatio(200, 100)).toBeCloseTo(4, 10);
    expect(getLightGatheringRatio(100, 200)).toBeCloseTo(4, 10);
    expect(getLightGatheringRatio(200, null)).toBeNull();
  });

  it("scales a naked-eye limit by the aperture-to-pupil ratio", () => {
    // 6 + 5·log10(200 / 7) = 13.2797.
    expect(
      getLimitingMagnitudeEstimate({
        apertureMm: 200,
        nakedEyeLimitingMagnitude: 6,
      }),
    ).toBeCloseTo(13.2797, 4);
    expect(
      getLimitingMagnitudeEstimate({
        apertureMm: 200,
        nakedEyeLimitingMagnitude: null,
      }),
    ).toBeNull();
  });

  it("maps Bortle classes to a documented naked-eye limit", () => {
    expect(getNakedEyeLimitForBortle(1)).toBe(7.8);
    expect(getNakedEyeLimitForBortle(9)).toBe(4.0);
    expect(getNakedEyeLimitForBortle(0)).toBeNull();
    expect(getNakedEyeLimitForBortle(3.5)).toBeNull();
  });
});

describe("optical train", () => {
  const sct8: EquipmentSpecs = {
    apertureMm: 200,
    focalLengthMm: 2000,
    telescopeDesign: "schmidt-cassegrain",
  };

  it("applies a reducer to the effective focal length and magnification", () => {
    const train = getEffectiveFocalLength({
      telescope: sct8,
      factors: [{ kind: "reducer", factor: 0.63 }],
    });
    // 2000 × 0.63 = 1260 mm, so f/6.3 and 1260 / 25 = 50.4×.
    expect(train.effectiveFocalLengthMm).toBeCloseTo(1260, 6);

    const visual = buildVisualPerformance({
      telescope: sct8,
      eyepiece: { focalLengthMm: 25, apparentFieldDegrees: 52 },
      factors: [{ kind: "reducer", factor: 0.63 }],
    });
    expect(visual.magnification).toBeCloseTo(50.4, 6);
    expect(visual.exitPupilMm).toBeCloseTo(200 / 50.4, 6);
    expect(visual.focalRatio).toBeCloseTo(6.3, 6);
  });

  it("multiplies a Barlow and a reducer but says the result is approximate", () => {
    const train = getEffectiveFocalLength({
      telescope: reflector200,
      factors: [
        { kind: "barlow", factor: 2 },
        { kind: "reducer", factor: 0.63 },
      ],
    });

    expect(train.combinedFactor).toBeCloseTo(1.26, 10);
    expect(train.effectiveFocalLengthMm).toBeCloseTo(1260, 6);
    expect(train.notes.join(" ")).toMatch(/reducer and a Barlow/);
  });

  it("ignores an invalid accessory factor and explains why", () => {
    const train = getEffectiveFocalLength({
      telescope: reflector200,
      factors: [{ kind: "barlow", factor: 0, label: "Test Barlow" }],
    });

    expect(train.combinedFactor).toBe(1);
    expect(train.effectiveFocalLengthMm).toBe(1000);
    expect(train.notes.join(" ")).toContain("Test Barlow");
  });

  it("derives factors from Barlow, reducer, and extender specifications", () => {
    const factors = opticalFactorsFromSpecs({
      barlow: { barlowFactor: 2 },
      reducer: { reducerFactor: 0.8 },
      accessory: { opticalFactor: 1.5, accessoryKind: "extender" },
    });

    expect(factors.map((factor) => factor.kind)).toEqual([
      "barlow",
      "reducer",
      "extender",
    ]);
    expect(
      factors.reduce((product, factor) => product * factor.factor, 1),
    ).toBeCloseTo(2.4, 10);
  });

  it("flags an exit pupil larger than the observer's pupil only when known", () => {
    // 114 mm at 18× gives a 6.33 mm exit pupil.
    const train = {
      telescope: { apertureMm: 114, focalLengthMm: 450 },
      eyepiece: { focalLengthMm: 25, apparentFieldDegrees: 52 },
    };

    const withPupil = buildVisualPerformance({ ...train, observerEyePupilMm: 5 });
    expect(withPupil.exitPupilMm).toBeCloseTo(6.333, 3);
    expect(withPupil.exitPupilCheck).toBe("larger");
    expect(withPupil.notes.join(" ")).toContain("dark-adapted pupil");

    const withoutPupil = buildVisualPerformance(train);
    expect(withoutPupil.exitPupilCheck).toBe("unknown");
  });

  it("leaves every result null when the specifications are absent", () => {
    const visual = buildVisualPerformance({ telescope: null, eyepiece: null });

    expect(visual.available).toBe(false);
    expect(visual.magnification).toBeNull();
    expect(visual.trueFieldDegrees).toBeNull();
    expect(visual.exitPupilMm).toBeNull();
    expect(visual.dawesLimitArcsec).toBeNull();
    expect(visual.limitingMagnitudeEstimate).toBeNull();
  });

  it("notes a zoom eyepiece uses its lowest magnification", () => {
    const visual = buildVisualPerformance({
      telescope: reflector200,
      eyepiece: {
        zoomRangeMm: [8, 24],
        apparentFieldDegrees: 60,
        barrelInches: 1.25,
      },
    });

    expect(visual.eyepieceFocalLengthMm).toBe(24);
    expect(visual.magnification).toBeCloseTo(1000 / 24, 6);
    expect(visual.notes.join(" ")).toContain("zoom");
  });
});

describe("imaging calculations", () => {
  const camera: EquipmentSpecs = {
    sensorWidthMm: 23.2,
    sensorHeightMm: 13.1,
    resolutionX: 4144,
    resolutionY: 2822,
    pixelSizeUm: 4.63,
  };

  it("matches a hand-computed sensor field and image scale at 600 mm", () => {
    const field = getImagingFieldOfViewDegrees({
      camera,
      focalLengthMm: 600,
    })!;

    // 2·atan(23.2 / 1200) = 2.2152°, 2·atan(13.1 / 1200) = 1.2509°.
    expect(field.widthDegrees).toBeCloseTo(2.2152, 4);
    expect(field.heightDegrees).toBeCloseTo(1.2509, 4);
    // 206.265 × 4.63 / 600 = 1.5917″/px.
    expect(
      getImageScaleArcsecPerPixel({ camera, focalLengthMm: 600 }),
    ).toBeCloseTo(1.5917, 4);
  });

  it("widens the field with a reducer and narrows the scale", () => {
    const reduced = buildImagingPerformance({
      telescope: { apertureMm: 200, focalLengthMm: 2000 },
      camera,
      factors: [{ kind: "reducer", factor: 0.63 }],
    });

    expect(reduced.effectiveFocalLengthMm).toBeCloseTo(1260, 6);
    // 2·atan(23.2 / 2520) = 1.0549°.
    expect(reduced.widthDegrees).toBeCloseTo(1.0549, 4);
    // 206.265 × 4.63 / 1260 = 0.7580″/px.
    expect(reduced.pixelScaleArcsecPerPixel).toBeCloseTo(0.758, 3);
  });

  it("reports the diagonal and pixel count", () => {
    const imaging = buildImagingPerformance({
      telescope: { apertureMm: 200, focalLengthMm: 600 },
      camera,
    });

    // 2·atan(√(23.2² + 13.1²) / 1200) = 2.5438°.
    expect(imaging.diagonalDegrees).toBeCloseTo(2.5438, 4);
    expect(imaging.megapixels).toBeCloseTo(11.694, 3);
  });

  it("returns nothing when sensor or focal length data is missing", () => {
    const imaging = buildImagingPerformance({
      telescope: { apertureMm: 200 },
      camera: { sensorWidthMm: 23.2 },
    });

    expect(imaging.available).toBe(false);
    expect(imaging.widthDegrees).toBeNull();
    expect(imaging.pixelScaleArcsecPerPixel).toBeNull();
    expect(imaging.notes.length).toBeGreaterThan(0);
  });
});

describe("calculation documentation", () => {
  it("documents a formula, method, and assumption for every calculation", () => {
    for (const [key, entry] of Object.entries(OPTICAL_FORMULAS)) {
      expect(entry.formula.length, key).toBeGreaterThan(0);
      expect(entry.assumptions.length, key).toBeGreaterThan(20);
      expect(["approximate", "theoretical"]).toContain(entry.method);
    }
  });
});
