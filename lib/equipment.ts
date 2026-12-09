import {
  getMagnification,
  getTrueFieldOfViewDegrees,
} from "@/data/telescopes";
import { getAngularSizeArcminutes } from "@/lib/targetMetadata";
import type {
  AstronomicalObject,
  Eyepiece,
  Telescope,
} from "@/types/astronomy";

export interface EquipmentAssessment {
  available: boolean;
  factor: number;
  score: number | null;
  magnification: number | null;
  trueFieldOfViewDegrees: number | null;
  angularSizeArcminutes: number | null;
  fitsField: boolean | null;
  positives: string[];
  limitations: string[];
  summary: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function apertureFactor(
  object: AstronomicalObject,
  telescope: Telescope,
): number {
  if (object.type === "moon" || object.type === "planet") {
    return clamp(
      0.6 + ((telescope.apertureMm - 70) / 300) * 0.4,
      0.6,
      1,
    );
  }

  if (
    object.type === "galaxy" ||
    object.type === "nebula" ||
    object.type === "cluster"
  ) {
    return clamp(0.35 + (telescope.apertureMm / 203) * 0.6, 0.35, 1);
  }

  return clamp(0.4 + (telescope.apertureMm / 203) * 0.6, 0.4, 1);
}

function magnificationFactor(
  object: AstronomicalObject,
  telescope: Telescope,
  magnification: number,
): { factor: number; limitation: string | null; positive: string | null } {
  // Twice the aperture in millimetres is a common practical ceiling, not a
  // hard optical limit.
  const practicalMaximum = telescope.apertureMm * 2;

  if (magnification > practicalMaximum) {
    return {
      factor: 0.45,
      limitation: `${magnification.toFixed(0)}× is above the illustrative ${practicalMaximum.toFixed(0)}× practical limit for this aperture.`,
      positive: null,
    };
  }

  if (object.type === "planet" && magnification < 20) {
    return {
      factor: 0.55,
      limitation: `${magnification.toFixed(0)}× is low for planetary detail.`,
      positive: null,
    };
  }

  if (object.type === "moon" && magnification < 10) {
    return {
      factor: 0.8,
      limitation: null,
      positive: `${magnification.toFixed(0)}× gives a wide lunar view.`,
    };
  }

  return {
    factor: 1,
    limitation: null,
    positive:
      object.type === "planet"
        ? `${magnification.toFixed(0)}× is in a useful planetary range for this aperture.`
        : null,
  };
}

/**
 * Estimates whether the selected representative equipment can frame and
 * illuminate a target. This is a heuristic suitability model, not a prediction
 * that an object will be detectable. It is kept separate from geometric
 * visibility and sky conditions.
 */
export function assessEquipment({
  object,
  telescope,
  eyepiece,
}: {
  object: AstronomicalObject;
  telescope: Telescope | null;
  eyepiece: Eyepiece | null;
}): EquipmentAssessment {
  if (!telescope || !eyepiece) {
    return {
      available: false,
      factor: 1,
      score: null,
      magnification: null,
      trueFieldOfViewDegrees: null,
      angularSizeArcminutes: getAngularSizeArcminutes(object),
      fitsField: null,
      positives: [],
      limitations: [],
      summary:
        "No telescope is selected; equipment suitability is not included.",
    };
  }

  const magnification = getMagnification(telescope, eyepiece);
  const trueFieldOfViewDegrees = getTrueFieldOfViewDegrees(
    telescope,
    eyepiece,
  );
  const angularSizeArcminutes = getAngularSizeArcminutes(object);
  const fieldArcminutes = trueFieldOfViewDegrees * 60;
  const aperture = apertureFactor(object, telescope);
  const magnificationResult = magnificationFactor(
    object,
    telescope,
    magnification,
  );

  let fieldFactor = 1;
  let fitsField: boolean | null = null;
  const positives: string[] = [];
  const limitations: string[] = [];

  if (angularSizeArcminutes !== null) {
    const fieldFill = angularSizeArcminutes / fieldArcminutes;

    if (fieldFill > 0.95) {
      fitsField = false;
      fieldFactor = 0.3;
      limitations.push(
        `The object is about ${angularSizeArcminutes.toFixed(0)}′ across, larger than the estimated ${fieldArcminutes.toFixed(0)}′ true field.`,
      );
    } else if (fieldFill > 0.75) {
      fitsField = true;
      fieldFactor = 0.65;
      limitations.push(
        `The object fills about ${(fieldFill * 100).toFixed(0)}% of the estimated ${trueFieldOfViewDegrees.toFixed(2)}° field; framing may be tight.`,
      );
    } else {
      fitsField = true;
      positives.push(
        `The object fits within the estimated ${trueFieldOfViewDegrees.toFixed(2)}° true field.`,
      );
    }
  }

  if (magnificationResult.limitation) {
    limitations.push(magnificationResult.limitation);
  }
  if (magnificationResult.positive) {
    positives.push(magnificationResult.positive);
  }

  if (aperture >= 0.8) {
    positives.push(
      `${telescope.apertureMm} mm aperture gives this object a favorable light-gathering estimate.`,
    );
  } else if (aperture < 0.5) {
    limitations.push(
      `${telescope.apertureMm} mm aperture is modest for this target; faint detail may be difficult.`,
    );
  }

  const factor = clamp(
    aperture * fieldFactor * magnificationResult.factor,
    0.1,
    1,
  );

  let summary: string;
  if (factor >= 0.85) {
    summary =
      "This target is well matched to the selected aperture, magnification, and field of view.";
  } else if (!fitsField) {
    summary =
      "This target is larger than the selected field of view; a wider eyepiece would frame it better.";
  } else if (factor >= 0.6) {
    summary =
      "This target is reasonably suited to the selected equipment, with some practical limits.";
  } else {
    summary =
      "This target may be difficult with the selected equipment; aperture or framing is limiting.";
  }

  return {
    available: true,
    factor,
    score: Math.round(factor * 100),
    magnification,
    trueFieldOfViewDegrees,
    angularSizeArcminutes,
    fitsField,
    positives,
    limitations,
    summary,
  };
}
