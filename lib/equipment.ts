import {
  getMagnification,
  getTrueFieldOfViewDegrees,
} from "@/data/telescopes";
import type { ObservingGear } from "@/lib/equipmentGear";
import { getFilterAdvice } from "@/lib/filterGuidance";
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

function apertureFactor(object: AstronomicalObject, apertureMm: number): number {
  if (object.type === "moon" || object.type === "planet") {
    return clamp(0.6 + ((apertureMm - 70) / 300) * 0.4, 0.6, 1);
  }

  if (
    object.type === "galaxy" ||
    object.type === "nebula" ||
    object.type === "cluster"
  ) {
    return clamp(0.35 + (apertureMm / 203) * 0.6, 0.35, 1);
  }

  return clamp(0.4 + (apertureMm / 203) * 0.6, 0.4, 1);
}

function magnificationFactor(
  object: AstronomicalObject,
  apertureMm: number,
  magnification: number,
): { factor: number; limitation: string | null; positive: string | null } {
  // Twice the aperture in millimetres is a common practical ceiling, not a
  // hard optical limit.
  const practicalMaximum = apertureMm * 2;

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

interface FieldFit {
  factor: number;
  fitsField: boolean | null;
  limitation: string | null;
  positive: string | null;
}

function fieldFit(
  angularSizeArcminutes: number | null,
  trueFieldOfViewDegrees: number | null,
): FieldFit {
  if (angularSizeArcminutes === null || trueFieldOfViewDegrees === null) {
    return { factor: 1, fitsField: null, limitation: null, positive: null };
  }

  const fieldArcminutes = trueFieldOfViewDegrees * 60;
  const fieldFill = angularSizeArcminutes / fieldArcminutes;

  if (fieldFill > 0.95) {
    return {
      factor: 0.3,
      fitsField: false,
      limitation: `The object is about ${angularSizeArcminutes.toFixed(0)}′ across, larger than the estimated ${fieldArcminutes.toFixed(0)}′ true field.`,
      positive: null,
    };
  }

  if (fieldFill > 0.75) {
    return {
      factor: 0.65,
      fitsField: true,
      limitation: `The object fills about ${(fieldFill * 100).toFixed(0)}% of the estimated ${trueFieldOfViewDegrees.toFixed(2)}° field; framing may be tight.`,
      positive: null,
    };
  }

  return {
    factor: 1,
    fitsField: true,
    limitation: null,
    positive: `The object fits within the estimated ${trueFieldOfViewDegrees.toFixed(2)}° true field.`,
  };
}

/**
 * Equipment suitability for the representative telescope/eyepiece profiles.
 * Kept for the existing settings selection and for callers that have no saved
 * setup; the gear path below uses real specifications.
 */
function assessRepresentative({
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
  const aperture = apertureFactor(object, telescope.apertureMm);
  const magnificationResult = magnificationFactor(
    object,
    telescope.apertureMm,
    magnification,
  );
  const fit = fieldFit(angularSizeArcminutes, trueFieldOfViewDegrees);
  const positives: string[] = [];
  const limitations: string[] = [];

  if (fit.limitation) limitations.push(fit.limitation);
  if (fit.positive) positives.push(fit.positive);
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
    aperture * fit.factor * magnificationResult.factor,
    0.1,
    1,
  );

  let summary: string;
  if (factor >= 0.85) {
    summary =
      "This target is well matched to the selected aperture, magnification, and field of view.";
  } else if (!fit.fitsField) {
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
    fitsField: fit.fitsField,
    positives,
    limitations,
    summary,
  };
}

/**
 * Equipment suitability from the active saved setup's real specifications.
 *
 * The assessment covers what the equipment itself decides: aperture for the
 * object class, whether the object fits the actual field (field stop preferred
 * over the apparent-field estimate), magnification against the aperture's
 * practical ceiling, exit pupil, and whether an owned filter suits the target.
 * Sky brightness, weather, and the Moon stay in the report pipeline, so they
 * are not applied twice here.
 */
function assessGear({
  object,
  gear,
}: {
  object: AstronomicalObject;
  gear: ObservingGear;
}): EquipmentAssessment {
  const visual = gear.visual;
  const apertureMm = visual?.apertureMm ?? null;

  if (apertureMm === null) {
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
        "The active setup has no telescope with a recorded aperture; equipment suitability is not included.",
    };
  }

  const angularSizeArcminutes = getAngularSizeArcminutes(object);
  const magnification = visual?.magnification ?? null;
  const trueFieldOfViewDegrees = visual?.trueFieldDegrees ?? null;
  const aperture = apertureFactor(object, apertureMm);
  const fit = fieldFit(angularSizeArcminutes, trueFieldOfViewDegrees);
  const positives: string[] = [];
  const limitations: string[] = [];

  let magnificationResult: {
    factor: number;
    limitation: string | null;
    positive: string | null;
  } = { factor: 1, limitation: null, positive: null };

  if (magnification !== null) {
    magnificationResult = magnificationFactor(object, apertureMm, magnification);
  } else if (gear.eyepiece === null) {
    limitations.push(
      "The active setup has no eyepiece, so magnification and true field are unknown.",
    );
  } else {
    limitations.push(
      "Magnification cannot be calculated from the recorded focal lengths.",
    );
  }

  if (fit.limitation) limitations.push(fit.limitation);
  if (fit.positive) positives.push(fit.positive);

  if (magnificationResult.limitation) {
    limitations.push(magnificationResult.limitation);
  }
  if (magnificationResult.positive) {
    positives.push(magnificationResult.positive);
  }

  // Exit pupil: only a real problem when it is tiny or larger than the
  // observer's pupil. Without a configured pupil the comparison stays silent.
  let exitPupilFactor = 1;
  if (visual?.exitPupilMm != null) {
    if (visual.exitPupilMm < 0.5) {
      exitPupilFactor = 0.85;
      limitations.push(
        `The ${visual.exitPupilMm.toFixed(2)} mm exit pupil is very small: the view is dim, floaters show, and eye placement is hard.`,
      );
    } else if (visual.exitPupilCheck === "larger") {
      exitPupilFactor = 0.85;
    } else if (visual.exitPupilCheck === "unknown" && visual.exitPupilMm > 7) {
      limitations.push(
        `The ${visual.exitPupilMm.toFixed(1)} mm exit pupil is larger than a typical dark-adapted pupil, so some light is wasted. Add your pupil diameter in the equipment library for a direct comparison.`,
      );
    }
  }

  if (visual?.trueFieldMethod === "afov" && trueFieldOfViewDegrees !== null) {
    limitations.push(
      "The true field uses the apparent-field estimate because this eyepiece has no published field stop.",
    );
  }

  const advice = getFilterAdvice({
    object,
    ownedFilters: gear.filters.map((filter) => ({
      name: filter.name,
      kind: filter.specs.filterKind,
      use: filter.specs.filterUse,
    })),
  });

  if (advice.matches.length > 0) {
    positives.push(
      `Your ${advice.matches.join(" and ")} suits this target: ${advice.suggestions[0]?.reason ?? "matched to its object class."}`,
    );
  } else if (advice.suggestions.length > 0) {
    const first = advice.suggestions[0];
    limitations.push(
      `No filter in your collection matches this target; ${first.kind.toUpperCase()} is the usual visual aid here. A filter improves contrast, not visibility.`,
    );
  }

  if (aperture >= 0.8) {
    positives.push(
      `${apertureMm} mm aperture gives this object a favorable light-gathering estimate.`,
    );
  } else if (aperture < 0.5) {
    limitations.push(
      `${apertureMm} mm aperture is modest for this target; faint detail may be difficult.`,
    );
  }

  const factor = clamp(
    aperture * fit.factor * magnificationResult.factor * exitPupilFactor,
    0.1,
    1,
  );

  let summary: string;
  if (factor >= 0.85) {
    summary = `${gear.configurationName} is well matched to this target.`;
  } else if (!fit.fitsField) {
    summary = `${gear.configurationName} frames this target too tightly; a wider eyepiece would show all of it.`;
  } else if (factor >= 0.6) {
    summary = `${gear.configurationName} is reasonably suited to this target, with some practical limits.`;
  } else {
    summary = `${gear.configurationName} may struggle with this target; the limits above explain why.`;
  }

  return {
    available: true,
    factor,
    score: Math.round(factor * 100),
    magnification,
    trueFieldOfViewDegrees,
    angularSizeArcminutes,
    fitsField: fit.fitsField,
    positives,
    limitations,
    summary,
  };
}

/**
 * Estimates whether the active equipment can frame and illuminate a target.
 * This is a heuristic suitability model, not a prediction that an object will
 * be detectable. It is kept separate from geometric visibility and sky
 * conditions.
 *
 * When `gear` is supplied, its validated specifications drive the assessment;
 * otherwise the representative telescope and eyepiece do, exactly as before.
 */
export function assessEquipment({
  object,
  telescope,
  eyepiece,
  gear,
}: {
  object: AstronomicalObject;
  telescope: Telescope | null;
  eyepiece: Eyepiece | null;
  gear?: ObservingGear | null;
}): EquipmentAssessment {
  if (gear && gear.telescope) {
    return assessGear({ object, gear });
  }

  return assessRepresentative({ object, telescope, eyepiece });
}
