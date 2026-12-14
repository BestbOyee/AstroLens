/**
 * Central optical calculation engine (Phase E).
 *
 * Every optical number AstroLens shows comes from this module, so a component,
 * a recommendation, and the equipment dashboard cannot disagree. The Phase D
 * primitives were moved here unchanged and re-exported from
 * `lib/equipmentCatalog.ts`, so there is still one implementation.
 *
 * Rules that matter:
 * - Inputs are validated specifications in canonical units: millimetres,
 *   degrees, micrometres, arcseconds. Nothing here converts user display units.
 * - A missing input returns `null` rather than a plausible-looking default.
 * - Every result says which method produced it. There is no exact optical
 *   measurement in this app: magnification and field are approximations, and
 *   resolution and limiting magnitude are theoretical criteria.
 * - The engine never reads storage, settings, or catalog records. It consumes
 *   specifications, which keeps it testable and free of UI state.
 */

import type { EquipmentSpecs } from "@/lib/equipmentCatalog";

/** How a number was produced, shown next to it in the interface. */
export type CalculationMethod = "approximate" | "theoretical";

export interface CalculationDoc {
  label: string;
  formula: string;
  method: CalculationMethod;
  assumptions: string;
}

/** Human-readable provenance for each calculation, used by the UI. */
export const OPTICAL_FORMULAS = {
  effectiveFocalLength: {
    label: "Effective focal length",
    formula: "F_eff = F_telescope × combined accessory factor",
    method: "approximate",
    assumptions:
      "Accessory factors come from the product. Barlow and reducer factors change with spacing and with the eyepiece, so the product is an approximation.",
  },
  focalRatio: {
    label: "Focal ratio",
    formula: "f/# = F_eff ÷ D",
    method: "approximate",
    assumptions:
      "Uses the effective focal length, so a Barlow or reducer changes it. Focal ratio alone does not decide whether a telescope is good for visual use or imaging.",
  },
  magnification: {
    label: "Magnification",
    formula: "M = F_eff ÷ F_eyepiece",
    method: "approximate",
    assumptions:
      "Nominal, not measured. Eyepiece focal lengths are rounded by the maker, and a Barlow's real factor depends on where it sits in the train.",
  },
  trueFieldAfov: {
    label: "True field (apparent field)",
    formula: "TFOV ≈ AFOV ÷ M",
    method: "approximate",
    assumptions:
      "Ignores eyepiece distortion, so it overstates the field of very wide eyepieces. Use the field-stop figure when the eyepiece publishes one.",
  },
  trueFieldStop: {
    label: "True field (field stop)",
    formula: "TFOV ≈ 57.3° × field stop ÷ F_eff",
    method: "approximate",
    assumptions:
      "Closer than the apparent-field estimate, but the field stop is a physical dimension and the edges of the field are not perfectly sharp.",
  },
  exitPupil: {
    label: "Exit pupil",
    formula: "EP = D ÷ M",
    method: "approximate",
    assumptions:
      "An exit pupil larger than the observer's dark-adapted pupil wastes light; it does not make the view wrong, only dimmer.",
  },
  dawesLimit: {
    label: "Dawes limit",
    formula: "θ ≈ 116″ ÷ D(mm)",
    method: "theoretical",
    assumptions:
      "A criterion for two equal 6th-magnitude stars, not a promise of visible detail. Seeing, collimation, obstruction, and the observer matter more than this number.",
  },
  rayleighLimit: {
    label: "Rayleigh criterion",
    formula: "θ ≈ 138″ ÷ D(mm)",
    method: "theoretical",
    assumptions:
      "First dark ring of the diffraction pattern for an unobstructed circular aperture. A central obstruction widens it.",
  },
  lightGathering: {
    label: "Light-gathering area",
    formula: "A ∝ D²",
    method: "theoretical",
    assumptions:
      "Relative area of the aperture. It says nothing by itself about the surface brightness of an extended object at the eyepiece.",
  },
  limitingMagnitude: {
    label: "Limiting magnitude estimate",
    formula: "m ≈ NELM + 5·log10(D ÷ d_pupil)",
    method: "theoretical",
    assumptions:
      "Scales the naked-eye limit by the aperture-to-pupil area ratio. It ignores optical transmission, magnification, exit pupil, sky brightness gradients, and observer experience.",
  },
  imagingField: {
    label: "Sensor field of view",
    formula: "FOV = 2·atan(sensor ÷ (2·F_eff))",
    method: "approximate",
    assumptions:
      "Uses the flat sensor dimension and the effective focal length. Distortion and the reducer's corrected field are not modelled.",
  },
  pixelScale: {
    label: "Image scale",
    formula: "scale = 206.265 × pixel(µm) ÷ F_eff(mm)",
    method: "approximate",
    assumptions:
      "Arcseconds per pixel at the centre of the field. It says nothing about star roundness or guiding error.",
  },
} as const satisfies Record<string, CalculationDoc>;

function isPositive(value: number | undefined | null): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function round(value: number, digits: number): number {
  const scale = 10 ** digits;

  return Math.round(value * scale) / scale;
}

// --- primary optical values -----------------------------------------------

/** Focal length ÷ aperture. Null when either value is missing. */
export function getFocalRatio(specs: EquipmentSpecs): number | null {
  if (!specs.apertureMm || !specs.focalLengthMm) return null;

  return specs.focalLengthMm / specs.apertureMm;
}

/**
 * Magnification for one optical train.
 *
 * Returns null when a required value is missing, so an incomplete setup cannot
 * produce a number that looks measured.
 */
export function getMagnification({
  telescope,
  eyepiece,
  barlowFactor,
}: {
  telescope: EquipmentSpecs;
  eyepiece: EquipmentSpecs;
  barlowFactor?: number | null;
}): number | null {
  if (!telescope.focalLengthMm || !eyepiece.focalLengthMm) return null;

  const factor = barlowFactor ?? 1;
  if (!isPositive(factor)) return null;

  return (telescope.focalLengthMm * factor) / eyepiece.focalLengthMm;
}

/**
 * True field ≈ apparent field ÷ magnification.
 *
 * This is the classic approximation. It ignores distortion at the edge of the
 * field, so it overshoots for very wide eyepieces; it is not a measured field.
 */
export function getTrueFieldOfViewDegrees({
  eyepiece,
  magnification,
}: {
  eyepiece: EquipmentSpecs;
  magnification: number | null;
}): number | null {
  if (!eyepiece || !isPositive(eyepiece.apparentFieldDegrees)) return null;
  if (!isPositive(magnification)) return null;

  return eyepiece.apparentFieldDegrees / magnification;
}

/**
 * True field from the eyepiece field stop (millimetres).
 *
 * `57.3° × stop ÷ focal length` is the small-angle form; it is the more direct
 * of the two estimates because the field stop is what actually limits the view.
 */
export function getFieldStopTrueFieldOfViewDegrees({
  eyepiece,
  effectiveFocalLengthMm,
}: {
  eyepiece: EquipmentSpecs;
  effectiveFocalLengthMm: number | null;
}): number | null {
  if (!isPositive(eyepiece?.fieldStopMm)) return null;
  if (!isPositive(effectiveFocalLengthMm)) return null;

  return (57.295_779_513 * eyepiece!.fieldStopMm!) / effectiveFocalLengthMm!;
}

/** Exit pupil in millimetres: aperture ÷ magnification. */
export function getExitPupilMm({
  telescope,
  magnification,
}: {
  telescope: EquipmentSpecs;
  magnification: number | null;
}): number | null {
  if (!telescope?.apertureMm || !magnification || magnification <= 0) {
    return null;
  }

  return telescope.apertureMm / magnification;
}

/**
 * Imaging field of view from the sensor size and the effective focal length.
 * `factor` is a reducer (below 1) or extender (above 1).
 */
export function getImagingFieldOfViewDegrees({
  camera,
  focalLengthMm,
  factor,
}: {
  camera: EquipmentSpecs;
  focalLengthMm: number | null;
  factor?: number | null;
}): { widthDegrees: number; heightDegrees: number } | null {
  if (
    !camera?.sensorWidthMm ||
    !camera.sensorHeightMm ||
    !focalLengthMm ||
    focalLengthMm <= 0
  ) {
    return null;
  }

  const effective = focalLengthMm * (factor ?? 1);
  if (!isPositive(effective)) return null;

  const degrees = (mm: number) =>
    (2 * Math.atan(mm / (2 * effective)) * 180) / Math.PI;

  return {
    widthDegrees: degrees(camera.sensorWidthMm),
    heightDegrees: degrees(camera.sensorHeightMm),
  };
}

/** Image scale in arcseconds per pixel: 206.265 × pixel size ÷ focal length. */
export function getImageScaleArcsecPerPixel({
  camera,
  focalLengthMm,
  factor,
}: {
  camera: EquipmentSpecs;
  focalLengthMm: number | null;
  factor?: number | null;
}): number | null {
  if (!camera?.pixelSizeUm || !focalLengthMm || focalLengthMm <= 0) {
    return null;
  }

  const effective = focalLengthMm * (factor ?? 1);
  if (!isPositive(effective)) return null;

  return (206.265 * camera.pixelSizeUm) / effective;
}

// --- optical train --------------------------------------------------------

export type OpticalFactorKind = "barlow" | "reducer" | "extender";

export interface OpticalFactor {
  kind: OpticalFactorKind;
  factor: number;
  /** Product name, shown in the calculation note. */
  label?: string;
}

export interface EffectiveFocalLength {
  telescopeFocalLengthMm: number | null;
  combinedFactor: number | null;
  effectiveFocalLengthMm: number | null;
  notes: string[];
}

/**
 * Telescope focal length times every accessory factor in the train.
 *
 * Two accessories are multiplied, which is an approximation: a Barlow's power
 * depends on its distance from the eyepiece, and a reducer's on back focus. The
 * result says so instead of pretending the product is exact.
 */
export function getEffectiveFocalLength({
  telescope,
  factors = [],
}: {
  telescope: EquipmentSpecs;
  factors?: OpticalFactor[];
}): EffectiveFocalLength {
  const notes: string[] = [];
  const usable = factors.filter(
    (factor) => isPositive(factor.factor) && Number.isFinite(factor.factor),
  );

  factors
    .filter((factor) => !usable.includes(factor))
    .forEach((factor) =>
      notes.push(
        `The ${factor.label ?? factor.kind} factor is not a positive number, so it was left out of the train.`,
      ),
    );

  if (!isPositive(telescope.focalLengthMm)) {
    return {
      telescopeFocalLengthMm: null,
      combinedFactor: null,
      effectiveFocalLengthMm: null,
      notes,
    };
  }

  const combinedFactor = usable.reduce(
    (product, factor) => product * factor.factor,
    1,
  );

  const kinds = new Set(usable.map((factor) => factor.kind));
  if (kinds.has("reducer") && (kinds.has("barlow") || kinds.has("extender"))) {
    notes.push(
      "A reducer and a Barlow or extender together are multiplied here, which ignores their spacing and image-circle interaction. Treat the combined factor as approximate.",
    );
  }
  if (usable.length > 1) {
    notes.push(
      "Each accessory factor is the product's nominal figure; their real factors change with spacing.",
    );
  }

  return {
    telescopeFocalLengthMm: telescope.focalLengthMm,
    combinedFactor: round(combinedFactor, 4),
    effectiveFocalLengthMm: round(telescope.focalLengthMm * combinedFactor, 1),
    notes,
  };
}

/** One accessory factor per possible train component, for display. */
export function opticalFactorsFromSpecs({
  barlow,
  reducer,
  accessory,
}: {
  barlow?: EquipmentSpecs | null;
  reducer?: EquipmentSpecs | null;
  accessory?: EquipmentSpecs | null;
}): OpticalFactor[] {
  const factors: OpticalFactor[] = [];

  if (isPositive(barlow?.barlowFactor)) {
    factors.push({ kind: "barlow", factor: barlow!.barlowFactor! });
  }
  if (isPositive(reducer?.reducerFactor)) {
    factors.push({ kind: "reducer", factor: reducer!.reducerFactor! });
  }
  if (isPositive(accessory?.opticalFactor)) {
    const factor = accessory!.opticalFactor!;
    factors.push({
      kind: factor >= 1 ? "extender" : "reducer",
      factor,
      label: accessory?.accessoryKind,
    });
  }

  return factors;
}

// --- telescope performance indicators -------------------------------------

/** Dawes limit in arcseconds: 116 ÷ aperture(mm). */
export function getDawesLimitArcsec(apertureMm: number | null): number | null {
  if (!isPositive(apertureMm)) return null;

  return 116 / apertureMm;
}

/** Rayleigh criterion in arcseconds: 138 ÷ aperture(mm). */
export function getRayleighLimitArcsec(
  apertureMm: number | null,
): number | null {
  if (!isPositive(apertureMm)) return null;

  return 138 / apertureMm;
}

/** Light-gathering area of the aperture in square centimetres. */
export function getLightGatheringAreaCm2(
  apertureMm: number | null,
): number | null {
  if (!isPositive(apertureMm)) return null;

  const radiusCm = apertureMm / 20;

  return Math.PI * radiusCm * radiusCm;
}

/**
 * Ratio of two collecting areas, `(D_a ÷ D_b)²`, when comparing two
 * instruments. Order does not matter; the result is always ≥ 1.
 */
export function getLightGatheringRatio(
  apertureAMm: number | null,
  apertureBMm: number | null,
): number | null {
  if (!isPositive(apertureAMm) || !isPositive(apertureBMm)) return null;

  const larger = Math.max(apertureAMm, apertureBMm);
  const smaller = Math.min(apertureAMm, apertureBMm);

  return (larger / smaller) ** 2;
}

/**
 * Rough limiting magnitude: the naked-eye limit scaled by the aperture-to-pupil
 * area ratio.
 *
 * `NELM + 5·log10(D ÷ d_pupil)` is a documented approximation. It ignores
 * transmission, magnification, sky gradients, and the observer, so it is
 * labelled an estimate wherever it appears.
 */
export function getLimitingMagnitudeEstimate({
  apertureMm,
  nakedEyeLimitingMagnitude,
  eyePupilMm = 7,
}: {
  apertureMm: number | null;
  nakedEyeLimitingMagnitude: number | null;
  eyePupilMm?: number | null;
}): number | null {
  if (!isPositive(apertureMm) || !isPositive(eyePupilMm)) return null;
  if (
    nakedEyeLimitingMagnitude === null ||
    !Number.isFinite(nakedEyeLimitingMagnitude)
  ) {
    return null;
  }

  return nakedEyeLimitingMagnitude + 5 * Math.log10(apertureMm / eyePupilMm);
}

/**
 * Typical naked-eye limiting magnitude for a Bortle class.
 *
 * These are mid-range figures from the published Bortle descriptions, not a
 * measurement of the observer's sky, so they are labelled approximate wherever
 * they feed a number.
 */
export function getNakedEyeLimitForBortle(bortleClass: number): number | null {
  if (!Number.isInteger(bortleClass) || bortleClass < 1 || bortleClass > 9) {
    return null;
  }

  return [7.8, 7.3, 6.8, 6.3, 5.8, 5.3, 4.8, 4.3, 4.0][bortleClass - 1];
}

// --- complete trains ------------------------------------------------------

export type ExitPupilCheck = "within" | "larger" | "unknown";

export interface VisualPerformance {
  available: boolean;
  notes: string[];
  apertureMm: number | null;
  focalLengthMm: number | null;
  effectiveFocalLengthMm: number | null;
  combinedFactor: number | null;
  focalRatio: number | null;
  eyepieceFocalLengthMm: number | null;
  apparentFieldDegrees: number | null;
  magnification: number | null;
  exitPupilMm: number | null;
  exitPupilCheck: ExitPupilCheck;
  trueFieldDegrees: number | null;
  trueFieldMethod: "field-stop" | "afov" | null;
  fieldStopTrueFieldDegrees: number | null;
  dawesLimitArcsec: number | null;
  rayleighLimitArcsec: number | null;
  lightGatheringAreaCm2: number | null;
  limitingMagnitudeEstimate: number | null;
}

/**
 * Everything a visual setup can be described with, from present specs only.
 *
 * The eyepiece field stop is preferred when the eyepiece publishes one; the
 * apparent-field estimate stays available so the interface can show both and
 * say which one the headline figure used.
 */
export function buildVisualPerformance({
  telescope,
  eyepiece,
  factors = [],
  observerEyePupilMm,
  nakedEyeLimitingMagnitude,
  observerPupilMm = 7,
}: {
  telescope: EquipmentSpecs | null;
  eyepiece: EquipmentSpecs | null;
  factors?: OpticalFactor[];
  observerEyePupilMm?: number | null;
  nakedEyeLimitingMagnitude?: number | null;
  observerPupilMm?: number | null;
}): VisualPerformance {
  const train = telescope
    ? getEffectiveFocalLength({ telescope, factors })
    : {
        telescopeFocalLengthMm: null,
        combinedFactor: null,
        effectiveFocalLengthMm: null,
        notes: [],
      };
  const notes = [...train.notes];
  const effectiveFocalLengthMm = train.effectiveFocalLengthMm;

  const eyepieceFocalLengthMm = isPositive(eyepiece?.focalLengthMm)
    ? eyepiece!.focalLengthMm!
    : isPositive(eyepiece?.zoomRangeMm?.[1])
      ? (eyepiece!.zoomRangeMm![1] as number)
      : null;
  const magnification =
    isPositive(effectiveFocalLengthMm) && isPositive(eyepieceFocalLengthMm)
      ? effectiveFocalLengthMm! / eyepieceFocalLengthMm!
      : null;

  if (eyepiece?.zoomRangeMm && eyepieceFocalLengthMm !== null) {
    notes.push(
      `The eyepiece is a zoom, so this uses its longest focal length (${eyepiece.zoomRangeMm[1]} mm) and therefore its lowest magnification.`,
    );
  }
  if (eyepiece && !isPositive(eyepiece.focalLengthMm) && !eyepiece.zoomRangeMm) {
    notes.push(
      "The eyepiece has no focal length, so magnification cannot be calculated.",
    );
  }
  if (telescope && !isPositive(telescope.focalLengthMm)) {
    notes.push(
      "The telescope has no focal length, so magnification cannot be calculated.",
    );
  }

  const trueFieldAfov = getTrueFieldOfViewDegrees({
    eyepiece: eyepiece ?? {},
    magnification,
  });
  const fieldStopTrueFieldDegrees = getFieldStopTrueFieldOfViewDegrees({
    eyepiece: eyepiece ?? {},
    effectiveFocalLengthMm,
  });
  const trueFieldDegrees =
    fieldStopTrueFieldDegrees !== null
      ? fieldStopTrueFieldDegrees
      : trueFieldAfov;
  const trueFieldMethod =
    fieldStopTrueFieldDegrees !== null
      ? "field-stop"
      : trueFieldAfov !== null
        ? "afov"
        : null;

  if (trueFieldMethod === "afov" && eyepiece && !isPositive(eyepiece.fieldStopMm)) {
    notes.push(
      "True field uses the apparent-field estimate because this eyepiece has no published field stop.",
    );
  }

  const exitPupilMm = getExitPupilMm({
    telescope: telescope ?? {},
    magnification,
  });

  let exitPupilCheck: ExitPupilCheck = "unknown";
  if (exitPupilMm !== null && isPositive(observerEyePupilMm)) {
    exitPupilCheck =
      exitPupilMm > observerEyePupilMm! + 0.05 ? "larger" : "within";
    if (exitPupilCheck === "larger") {
      notes.push(
        `The ${exitPupilMm.toFixed(1)} mm exit pupil is larger than your ${observerEyePupilMm!.toFixed(1)} mm dark-adapted pupil, so some light misses your eye.`,
      );
    }
  } else if (exitPupilMm === null) {
    notes.push(
      "Exit pupil cannot be calculated without the aperture and magnification.",
    );
  }

  const apertureMm = isPositive(telescope?.apertureMm)
    ? telescope!.apertureMm!
    : null;

  return {
    available: magnification !== null,
    notes,
    apertureMm,
    focalLengthMm: train.telescopeFocalLengthMm,
    effectiveFocalLengthMm,
    combinedFactor: train.combinedFactor,
    focalRatio:
      apertureMm !== null && isPositive(effectiveFocalLengthMm)
        ? getFocalRatio({
            apertureMm,
            focalLengthMm: effectiveFocalLengthMm!,
          })
        : null,
    eyepieceFocalLengthMm,
    apparentFieldDegrees: isPositive(eyepiece?.apparentFieldDegrees)
      ? eyepiece!.apparentFieldDegrees!
      : null,
    magnification,
    exitPupilMm,
    exitPupilCheck,
    trueFieldDegrees,
    trueFieldMethod,
    fieldStopTrueFieldDegrees,
    dawesLimitArcsec: getDawesLimitArcsec(apertureMm),
    rayleighLimitArcsec: getRayleighLimitArcsec(apertureMm),
    lightGatheringAreaCm2: getLightGatheringAreaCm2(apertureMm),
    limitingMagnitudeEstimate: getLimitingMagnitudeEstimate({
      apertureMm,
      nakedEyeLimitingMagnitude: nakedEyeLimitingMagnitude ?? null,
      eyePupilMm: observerPupilMm,
    }),
  };
}

export interface ImagingPerformance {
  available: boolean;
  notes: string[];
  apertureMm: number | null;
  focalLengthMm: number | null;
  effectiveFocalLengthMm: number | null;
  combinedFactor: number | null;
  focalRatio: number | null;
  sensorWidthMm: number | null;
  sensorHeightMm: number | null;
  widthDegrees: number | null;
  heightDegrees: number | null;
  diagonalDegrees: number | null;
  pixelScaleArcsecPerPixel: number | null;
  resolutionX: number | null;
  resolutionY: number | null;
  megapixels: number | null;
}

/** Sensor field, image scale, and pixel count for a camera on a telescope. */
export function buildImagingPerformance({
  telescope,
  camera,
  factors = [],
}: {
  telescope: EquipmentSpecs | null;
  camera: EquipmentSpecs | null;
  factors?: OpticalFactor[];
}): ImagingPerformance {
  const train = telescope
    ? getEffectiveFocalLength({ telescope, factors })
    : {
        telescopeFocalLengthMm: null,
        combinedFactor: null,
        effectiveFocalLengthMm: null,
        notes: [],
      };
  const notes = [...train.notes];
  const effectiveFocalLengthMm = train.effectiveFocalLengthMm;
  const sensorWidthMm = isPositive(camera?.sensorWidthMm)
    ? camera!.sensorWidthMm!
    : null;
  const sensorHeightMm = isPositive(camera?.sensorHeightMm)
    ? camera!.sensorHeightMm!
    : null;

  const field = camera
    ? getImagingFieldOfViewDegrees({
        camera,
        focalLengthMm: effectiveFocalLengthMm,
      })
    : null;

  if (camera && !field) {
    notes.push(
      "Sensor dimensions or focal length are missing, so the imaging field cannot be calculated.",
    );
  }

  const diagonalDegrees =
    sensorWidthMm !== null &&
    sensorHeightMm !== null &&
    isPositive(effectiveFocalLengthMm)
      ? (2 *
          Math.atan(
            Math.hypot(sensorWidthMm, sensorHeightMm) /
              (2 * effectiveFocalLengthMm!),
          ) *
          180) /
        Math.PI
      : null;

  const resolutionX = isPositive(camera?.resolutionX)
    ? camera!.resolutionX!
    : null;
  const resolutionY = isPositive(camera?.resolutionY)
    ? camera!.resolutionY!
    : null;

  return {
    available: field !== null,
    notes,
    apertureMm: isPositive(telescope?.apertureMm)
      ? telescope!.apertureMm!
      : null,
    focalLengthMm: train.telescopeFocalLengthMm,
    effectiveFocalLengthMm,
    combinedFactor: train.combinedFactor,
    focalRatio:
      isPositive(telescope?.apertureMm) && isPositive(effectiveFocalLengthMm)
        ? effectiveFocalLengthMm! / telescope!.apertureMm!
        : null,
    sensorWidthMm,
    sensorHeightMm,
    widthDegrees: field?.widthDegrees ?? null,
    heightDegrees: field?.heightDegrees ?? null,
    diagonalDegrees,
    pixelScaleArcsecPerPixel: camera
      ? getImageScaleArcsecPerPixel({
          camera,
          focalLengthMm: effectiveFocalLengthMm,
        })
      : null,
    resolutionX,
    resolutionY,
    megapixels:
      resolutionX !== null && resolutionY !== null
        ? (resolutionX * resolutionY) / 1_000_000
        : null,
  };
}
