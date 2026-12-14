import {
  assessLocalHorizonFromValues,
  classifyLocalVisibility,
  type LocalHorizonAssessment,
  type LocalVisibilityState,
} from "@/lib/horizonVisibility";
import { getLightPollutionFactor } from "@/lib/lightPollution";
import {
  getAirmass,
  type MoonInterference,
  type SunConditions,
  type WeatherAssessment,
} from "@/lib/observingConditions";
import type { EquipmentAssessment } from "@/lib/equipment";
import {
  getMeanSurfaceBrightness,
  isDiffuseObject,
} from "@/lib/targetMetadata";
import type {
  AstronomicalObject,
  VisibilityProfile,
} from "@/types/astronomy";

export type VisibilityStatus =
  | "below-horizon"
  | "blocked"
  | "low"
  | "favorable";

export type RecommendationRating =
  | "excellent"
  | "good"
  | "fair"
  | "poor"
  | "unobservable";

export interface RecommendationCategoryScores {
  geometric: number;
  position: number;
  sky: number;
  lightPollution: number;
  moon: number;
  equipment: number | null;
}

export type SuitabilityFactorKey =
  | "geometric"
  | "position"
  | "sky"
  | "lightPollution"
  | "moon"
  | "equipment";

export interface ScoreContribution {
  key: SuitabilityFactorKey;
  label: string;
  /** Factor as applied to the index, 0–1. */
  factor: number;
  /** Points this factor removed from the running index, in model order. */
  pointsRemoved: number;
}

export interface TargetAssessment {
  visibilityStatus: VisibilityStatus;
  /**
   * Local obstruction view of the same geometry: below the mathematical
   * horizon, blocked by the stored horizon profile, marginal near the
   * obstruction edge, or clear of it. `visibilityStatus` also folds in the
   * object type's preferred minimum altitude.
   */
  localVisibility: LocalVisibilityState;
  /** Shared local-horizon assessment used for copy and confidence. */
  horizon: LocalHorizonAssessment;
  observable: boolean;
  score: number;
  rating: RecommendationRating;
  categoryScores: RecommendationCategoryScores;
  /**
   * Sequential attribution of the index. Rows add up to `100 − score`; `null`
   * when the solar safety override zeroes the index outside the factor chain.
   */
  scoreContributions: ScoreContribution[] | null;
  positives: string[];
  limitations: string[];
  explanation: string;
  mainLimitation: string | null;
  surfaceBrightness: number | null;
  safetyWarning: string | null;
}

interface AppliedFactor {
  key: SuitabilityFactorKey;
  label: string;
  factor: number;
}

/**
 * Attribute the index to its factors in the order the model applies them.
 *
 * Each row reports the points that factor removed from whatever was still
 * available at that step, so the rows reconcile with the displayed index. The
 * comparison is sequential by design: a sky penalty cannot remove points that
 * geometry already took away.
 */
function getScoreContributions(
  factors: AppliedFactor[],
  finalScore: number,
): ScoreContribution[] {
  let remaining = 100;
  let removedBefore = 0;
  const contributions = factors.map((factor) => {
    remaining *= factor.factor;
    const removed = Math.round(100 - remaining);
    const pointsRemoved = removed - removedBefore;
    removedBefore = removed;

    return { ...factor, pointsRemoved };
  });

  // Reconcile the rounding of the running total with the displayed index so the
  // rows always sum to 100 − score.
  const last = contributions[contributions.length - 1];
  const residual = 100 - finalScore - removedBefore;
  if (last && residual !== 0) {
    last.pointsRemoved += residual;
  }

  return contributions;
}

export interface AssessTargetInput {
  object: AstronomicalObject;
  altitude: number;
  obstructionAltitude: number;
  /**
   * Local horizon assessment from `assessLocalHorizon`. When omitted, the
   * model derives an equivalent one from `obstructionAltitude` alone so
   * direct callers and legacy diagnostics keep working.
   */
  localHorizon?: LocalHorizonAssessment;
  profile: VisibilityProfile;
  bortleClass: number;
  sun: SunConditions;
  weather: WeatherAssessment;
  moon: MoonInterference;
  equipment: EquipmentAssessment;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function blockedLimitation(
  obstructionAltitude: number,
  localHorizon: LocalHorizonAssessment,
): string {
  const value = obstructionAltitude.toFixed(1);

  if (localHorizon.source === "bounded") {
    return `A gap wider than 45° in the horizon profile is bounded at ${value}° in the ${localHorizon.direction} direction and blocks the object.`;
  }
  if (localHorizon.source === "interpolated") {
    return `The horizon profile reaches ${value}° in the ${localHorizon.direction} direction (interpolated between measurements) and blocks the object.`;
  }
  if (localHorizon.source === "constant") {
    return `The horizon profile reaches ${value}° in this direction and blocks the object.`;
  }

  return `The measured horizon reaches ${value}° in the ${localHorizon.direction} direction and blocks the object.`;
}

function getGeometricAssessment(
  altitude: number,
  obstructionAltitude: number,
  minimumUsefulAltitude: number,
  localHorizon: LocalHorizonAssessment,
): {
  status: VisibilityStatus;
  factor: number;
  clearance: number;
  positives: string[];
  limitations: string[];
} {
  if (altitude <= 0) {
    return {
      status: "below-horizon",
      factor: 0,
      clearance: altitude - obstructionAltitude,
      positives: [],
      limitations: ["The object is below the mathematical horizon."],
    };
  }

  if (altitude <= obstructionAltitude) {
    return {
      status: "blocked",
      factor: 0,
      clearance: altitude - obstructionAltitude,
      positives: [],
      limitations: [blockedLimitation(obstructionAltitude, localHorizon)],
    };
  }

  const clearance = altitude - obstructionAltitude;
  const state = classifyLocalVisibility(
    altitude,
    obstructionAltitude,
    localHorizon.source,
  );
  // Clearance under the shared margin is "too close to the edge", whether or
  // not the object type's preferred minimum also applies.
  const nearObstruction = state === "marginal";
  const tooLow = nearObstruction || altitude < minimumUsefulAltitude;
  const positives: string[] = [];
  const limitations: string[] = [];

  if (!localHorizon.hasHorizonData) {
    positives.push(
      `Visible: ${altitude.toFixed(1)}° above the mathematical horizon in the ${localHorizon.direction} direction; no horizon scan is saved, so a clear horizon is assumed.`,
    );
  } else if (obstructionAltitude > 0) {
    positives.push(
      `Visible: ${clearance.toFixed(1)}° above your local horizon (${obstructionAltitude.toFixed(1)}° in the ${localHorizon.direction} direction).`,
    );
  } else {
    positives.push(
      `Above the mathematical horizon, with no recorded obstruction in the ${localHorizon.direction} direction.`,
    );
  }

  if (tooLow) {
    if (nearObstruction) {
      limitations.push(
        `Only ${clearance.toFixed(1)}° above the obstruction in the ${localHorizon.direction} direction; too close to the local obstruction boundary for a reliable view, since nearby trees, buildings, or haze may still interfere.`,
      );
    }
    if (altitude < minimumUsefulAltitude) {
      limitations.push(
        `At ${altitude.toFixed(1)}°, it is below the ${minimumUsefulAltitude.toFixed(0)}° preferred minimum for this object type.`,
      );
    }
  } else {
    positives.push(
      `At ${altitude.toFixed(1)}°, it is high enough for useful observing.`,
    );
  }

  // Altitude is already represented by the airmass term, so a favorable
  // position keeps most of its weight and only earns a small bonus for
  // clearing the preferred minimum by a wide margin. Penalizing height twice
  // compresses ordinary 30-50° views toward half marks.
  const factor = tooLow
    ? clamp(0.15 + 0.55 * clamp(clearance / 10, 0, 1), 0.15, 0.7)
    : clamp(
        0.85 +
          0.15 *
            clamp((altitude - minimumUsefulAltitude) / 45, 0, 1),
        0.85,
        1,
      );

  return {
    status: tooLow ? "low" : "favorable",
    factor,
    clearance,
    positives,
    limitations,
  };
}

// Mean surface brightness at which a diffuse object starts to lose contrast
// against a suburban sky, and how far one factor can be pushed by it. Below
// the reference the sky, not the object, sets the limit; above it a faint
// galaxy falls away much faster than a compact bright planetary nebula.
const DIFFUSE_CONTRAST_REFERENCE = 21;
const DIFFUSE_CONTRAST_RANGE = 2.5;
const DIFFUSE_CONTRAST_MAX_PENALTY = 0.45;

/** Soft contrast penalty from mean surface brightness, 0–1. */
function getSurfaceBrightnessFactor(
  object: AstronomicalObject,
  surfaceBrightness: number | null,
): number {
  if (!isDiffuseObject(object) || surfaceBrightness === null) return 1;

  const excess = clamp(
    (surfaceBrightness - DIFFUSE_CONTRAST_REFERENCE) /
      DIFFUSE_CONTRAST_RANGE,
    0,
    1,
  );

  return 1 - DIFFUSE_CONTRAST_MAX_PENALTY * excess;
}

function getLightPollutionAssessment(
  object: AstronomicalObject,
  profile: VisibilityProfile,
  bortleClass: number,
  surfaceBrightness: number | null,
): { factor: number; positive: string | null; limitation: string | null } {
  const base = getLightPollutionFactor({ bortleClass });
  const sensitivity = clamp(
    object.lightPollutionSensitivity ?? profile.lightPollutionSensitivity,
    0,
    1,
  );
  const factorFromSensitivity = 1 - (1 - base) * sensitivity;

  const surfaceBrightnessFactor = getSurfaceBrightnessFactor(
    object,
    surfaceBrightness,
  );

  const factor = clamp(
    factorFromSensitivity * surfaceBrightnessFactor,
    0.05,
    1,
  );

  if (factor < 0.55) {
    return {
      factor,
      positive: null,
      limitation:
        surfaceBrightnessFactor < 1 && surfaceBrightness !== null
          ? `Bortle ${bortleClass} skies reduce contrast for this diffuse object (mean surface brightness ${surfaceBrightness.toFixed(1)} mag/arcsec²).`
          : `Bortle ${bortleClass} skies reduce contrast for this target.`,
    };
  }

  return {
    factor,
    positive: `Bortle ${bortleClass} light pollution affects this target only modestly.`,
    limitation: null,
  };
}

/**
 * Transparent multiplicative suitability model.
 *
 * Overall index = 100 × geometric × position × sky × light-pollution × moon ×
 * equipment. It is a comparative observing heuristic, not a probability that a
 * target will be visible. Geometric blockage is a hard zero; every other term
 * is a documented soft factor.
 */
export function assessTarget({
  object,
  altitude,
  obstructionAltitude,
  localHorizon: providedLocalHorizon,
  profile,
  bortleClass,
  sun,
  weather,
  moon,
  equipment,
}: AssessTargetInput): TargetAssessment {
  const surfaceBrightness = getMeanSurfaceBrightness(object);
  const localHorizon =
    providedLocalHorizon ??
    assessLocalHorizonFromValues(altitude, obstructionAltitude);
  const geometric = getGeometricAssessment(
    altitude,
    obstructionAltitude,
    profile.minimumUsefulAltitude,
    localHorizon,
  );
  const airmass = getAirmass(altitude);
  // Sky brightness and airmass both cost contrast, and a faint, diffuse object
  // loses far more of it than the Moon or a bright planet. Scaling both
  // penalties by the object's brightness sensitivity keeps a hazy twilight sky
  // from dragging down targets that are still obvious in it, while leaving a
  // galaxy's score low. The 0.3 floor keeps both penalties real for everything.
  const conditionSensitivity =
    0.3 +
    0.7 *
      clamp(
        object.lightPollutionSensitivity ?? profile.lightPollutionSensitivity,
        0,
        1,
      );
  // Airmass is an extinction penalty, not a second altitude gate: one extra
  // airmass is roughly 0.2 mag of loss.
  const airmassFactor =
    airmass === Number.POSITIVE_INFINITY
      ? 0
      : clamp(1 - 0.18 * (airmass - 1), 0.5, 1);
  const positionFactor =
    airmassFactor === 0
      ? 0
      : 1 - (1 - airmassFactor) * conditionSensitivity;
  const targetDarkness =
    1 - (1 - sun.darknessFactor) * conditionSensitivity;
  const skyFactor = clamp(targetDarkness * weather.factor, 0.02, 1);
  const lightPollution = getLightPollutionAssessment(
    object,
    profile,
    bortleClass,
    surfaceBrightness,
  );
  const positives = [...geometric.positives];
  const limitations = [...geometric.limitations];

  if (geometric.status === "favorable") {
    positives.push(
      `Airmass ${airmass.toFixed(2)} keeps the atmospheric path relatively short.`,
    );
  } else if (geometric.status === "low") {
    limitations.push(
      `Airmass ${airmass.toFixed(2)} means a longer atmospheric path.`,
    );
  }

  if (sun.phase === "night") {
    positives.push("The Sun is below astronomical twilight.");
  } else if (sun.phase === "astronomical-twilight") {
    limitations.push("Astronomical twilight is still brightening the sky.");
  } else {
    limitations.push(
      `${sun.label} limits contrast; the Sun is at ${sun.altitude.toFixed(1)}°.`,
    );
  }

  if (weather.available) {
    if (weather.positive) positives.push(weather.positive);
    limitations.push(...weather.limitations);
  } else {
    limitations.push(...weather.limitations);
  }

  if (moon.positive) positives.push(moon.positive);
  if (moon.limitation) limitations.push(moon.limitation);

  if (lightPollution.positive) positives.push(lightPollution.positive);
  if (lightPollution.limitation) limitations.push(lightPollution.limitation);

  if (equipment.available) {
    positives.push(...equipment.positives);
    limitations.push(...equipment.limitations);
  } else {
    limitations.push(equipment.summary);
  }

  let safetyWarning: string | null = null;
  if (object.id === "sun" && altitude > 0) {
    safetyWarning =
      "Never observe the Sun without a certified solar filter. Unfiltered sunlight can cause permanent eye damage.";
    limitations.unshift(safetyWarning);
  }

  const rawScore =
    100 *
    geometric.factor *
    positionFactor *
    skyFactor *
    lightPollution.factor *
    moon.factor *
    equipment.factor;
  const score =
    safetyWarning !== null
      ? 0
      : geometric.status === "below-horizon" ||
          geometric.status === "blocked"
        ? 0
        : Math.round(clamp(rawScore, 0, 100));

  const rating: RecommendationRating =
    score === 0
      ? "unobservable"
      : score >= 75
        ? "excellent"
        : score >= 55
          ? "good"
          : score >= 35
            ? "fair"
            : "poor";

  const scoreContributions =
    safetyWarning !== null
      ? null
      : getScoreContributions(
          [
            { key: "geometric", label: "Geometry", factor: geometric.factor },
            { key: "position", label: "Position", factor: positionFactor },
            { key: "sky", label: "Sky", factor: skyFactor },
            {
              key: "lightPollution",
              label: "Light pollution",
              factor: lightPollution.factor,
            },
            { key: "moon", label: "Moon", factor: moon.factor },
            { key: "equipment", label: "Equipment", factor: equipment.factor },
          ],
          score,
        );

  const explanation = getExplanation({
    object,
    rating,
    status: geometric.status,
    obstructionAltitude,
    localHorizon,
    positives,
    limitations,
    safetyWarning,
  });

  return {
    visibilityStatus: geometric.status,
    localVisibility: localHorizon.state,
    horizon: localHorizon,
    observable:
      geometric.status !== "below-horizon" &&
      geometric.status !== "blocked" &&
      safetyWarning === null,
    score,
    rating,
    categoryScores: {
      geometric: Math.round(geometric.factor * 100),
      position: Math.round(positionFactor * 100),
      sky: Math.round(skyFactor * 100),
      lightPollution: Math.round(lightPollution.factor * 100),
      moon: Math.round(moon.factor * 100),
      equipment: equipment.score,
    },
    scoreContributions,
    positives,
    limitations,
    explanation,
    mainLimitation: limitations[0] ?? null,
    surfaceBrightness,
    safetyWarning,
  };
}

function getExplanation({
  object,
  rating,
  status,
  obstructionAltitude,
  localHorizon,
  positives,
  limitations,
  safetyWarning,
}: {
  object: AstronomicalObject;
  rating: RecommendationRating;
  status: VisibilityStatus;
  obstructionAltitude: number;
  localHorizon: LocalHorizonAssessment;
  positives: string[];
  limitations: string[];
  safetyWarning: string | null;
}): string {
  if (safetyWarning) {
    return `${object.name} is above the horizon, but it is not a safe ordinary observing target without a certified solar filter.`;
  }

  if (status === "below-horizon") {
    return `${object.name} is below the mathematical horizon and cannot be observed now.`;
  }

  if (status === "blocked") {
    return `${object.name} is blocked by your local horizon in the ${localHorizon.direction} direction (${obstructionAltitude.toFixed(1)}° obstruction) and cannot be observed now.`;
  }

  const ratingLabel =
    rating === "excellent"
      ? "Excellent"
      : rating === "good"
        ? "Good"
        : rating === "fair"
          ? "Fair"
          : "Poor";

  const positive = positives[0] ?? "It is above the modeled horizon.";
  const limitation = limitations[0];

  return `${ratingLabel} target: ${positive}${
    limitation ? ` Main limitation: ${limitation}` : ""
  }`;
}
