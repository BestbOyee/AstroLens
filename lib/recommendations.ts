import * as Astronomy from "astronomy-engine";

import {
  getAstronomyBody,
  getPositionedCatalogObject,
  getCatalogPositions,
} from "@/lib/catalogPositions";
import { assessEquipment, type EquipmentAssessment } from "@/lib/equipment";
import type { ObservingGear } from "@/lib/equipmentGear";
import { getHorizonAltitude } from "@/lib/horizon";
import {
  assessLocalHorizon,
  getLocalVisibilityLabel,
  summarizeHorizonCoverage,
  type HorizonCoverage,
  type LocalVisibilityState,
} from "@/lib/horizonVisibility";
import {
  assessWeather,
  getMoonConditions,
  getMoonInterference,
  getSunConditions,
  type MoonInterference,
  type SunConditions,
  type WeatherAssessment,
  type WeatherInput,
} from "@/lib/observingConditions";
import { objectProfiles } from "@/lib/objectProfiles";
import {
  assessTarget,
  type RecommendationRating,
  type TargetAssessment,
  type VisibilityStatus,
} from "@/lib/recommendationModel";
import type {
  AstronomicalObject,
  Eyepiece,
  HorizonProfile,
  MoonConditions,
  ObserverLocation,
  PositionedObject,
  Telescope,
  VisibilityProfile,
} from "@/types/astronomy";

export interface TransitInfo {
  time: Date;
  altitude: number;
  azimuth: number;
  minutesAway: number;
  obstructionAltitude: number;
  clearsObstruction: boolean;
}

export type TargetMotion = "rising" | "setting" | "near-transit" | "steady";

export interface ObservingRecommendation extends TargetAssessment {
  object: PositionedObject;
  reasons: string[];
  transit: TransitInfo | null;
  motion: TargetMotion;
  moon: MoonInterference;
  weather: WeatherAssessment;
  equipment: EquipmentAssessment;
}

/** Backwards-compatible name used by the original recommendation tests. */
export type ObjectRecommendation = ObservingRecommendation;

export interface RecommendationOptions {
  weather?: WeatherInput | null;
  telescope?: Telescope | null;
  eyepiece?: Eyepiece | null;
  /**
   * The active saved setup. When present its real specifications drive the
   * equipment assessment; the representative profiles are the fallback.
   */
  gear?: ObservingGear | null;
}

export interface ObservingReport {
  recommendations: ObservingRecommendation[];
  conditions: {
    sun: SunConditions;
    moon: MoonConditions;
    weather: WeatherAssessment;
  };
  /**
   * How much of the stored horizon profile is measured or interpolated.
   * Computed from the same sampler the engine uses; never assumes a missing
   * scan is open sky without saying so.
   */
  horizonCoverage: HorizonCoverage;
}

export function getVisibilityProfile(
  object: AstronomicalObject,
): VisibilityProfile {
  if (object.body) {
    return objectProfiles[object.body] ?? objectProfiles.stars;
  }
  if (object.type === "star") {
    return objectProfiles.stars;
  }

  return objectProfiles[object.type] ?? objectProfiles.stars;
}

function normalizeAzimuth(azimuth: number): number {
  return ((azimuth % 360) + 360) % 360;
}

function getNextTransit(
  object: AstronomicalObject,
  location: ObserverLocation,
  horizon: HorizonProfile,
  date: Date,
): TransitInfo | null {
  let time: Date;
  let altitude: number;
  let azimuth: number;

  if (object.body) {
    const body = getAstronomyBody(object.body);
    if (!body) return null;

    try {
      const observer = new Astronomy.Observer(
        location.latitude,
        location.longitude,
        location.elevation ?? 0,
      );
      const event = Astronomy.SearchHourAngle(
        body,
        observer,
        0,
        date,
        1,
      );

      time = event.time.date;
      altitude = event.hor.altitude;
      azimuth = normalizeAzimuth(event.hor.azimuth);
    } catch {
      return null;
    }
  } else {
    if (
      object.rightAscension === undefined ||
      object.declination === undefined
    ) {
      return null;
    }

    const gast = Astronomy.SiderealTime(date);
    const localSiderealTime =
      (gast + location.longitude / 15 + 24) % 24;
    let hourAngle =
      ((localSiderealTime - object.rightAscension + 12) % 24 + 24) % 24 -
      12;
    if (hourAngle > 12) hourAngle -= 24;

    const siderealHoursToTransit =
      hourAngle <= 0 ? -hourAngle : 24 - hourAngle;
    const hoursToTransit = siderealHoursToTransit / 1.00273790935;
    time = new Date(date.getTime() + hoursToTransit * 3_600_000);

    const transitPosition = getPositionedCatalogObject(
      object,
      location,
      time,
    );
    if (!transitPosition) return null;
    altitude = transitPosition.position.altitude;
    azimuth = transitPosition.position.azimuth;
  }

  const obstructionAltitude = getHorizonAltitude(azimuth, horizon);

  return {
    time,
    altitude,
    azimuth,
    minutesAway: Math.max(
      0,
      (time.getTime() - date.getTime()) / 60_000,
    ),
    obstructionAltitude,
    clearsObstruction: altitude > obstructionAltitude && altitude > 0,
  };
}

function getMotion(
  object: AstronomicalObject,
  location: ObserverLocation,
  currentAltitude: number,
  transitMinutesAway: number | null,
  date: Date,
): TargetMotion {
  if (transitMinutesAway !== null && transitMinutesAway <= 30) {
    return "near-transit";
  }

  const later = getPositionedCatalogObject(
    object,
    location,
    new Date(date.getTime() + 10 * 60_000),
  );
  if (!later || !Number.isFinite(later.position.altitude)) {
    return "steady";
  }

  const change = later.position.altitude - currentAltitude;
  if (Math.abs(change) < 0.05) return "steady";

  return change > 0 ? "rising" : "setting";
}

/**
 * Evaluate every catalog object once, including objects that are below the
 * horizon or blocked. This is the single source of recommendation scores,
 * explanations, Moon/weather context, equipment suitability, and transit data.
 *
 * The returned score is a comparative suitability index, not a probability.
 */
export function evaluateObservingReport(
  objects: AstronomicalObject[],
  location: ObserverLocation,
  horizon: HorizonProfile,
  date: Date = new Date(),
  bortleClass: number = 6,
  options: RecommendationOptions = {},
): ObservingReport {
  const positionedObjects = getCatalogPositions(
    objects,
    location,
    date,
  );
  const sun = getSunConditions(location, date);
  const moon = getMoonConditions(location, date);
  const weather = assessWeather(options.weather);
  const telescope = options.telescope ?? null;
  const eyepiece = options.eyepiece ?? null;
  const horizonCoverage = summarizeHorizonCoverage(horizon);

  const recommendations = positionedObjects.map((object) => {
    const { altitude, azimuth } = object.position;
    // One shared local-horizon assessment decides blocking, the explanation,
    // the confidence label, and the dome card. Nothing recomputes it.
    const localHorizon = assessLocalHorizon(azimuth, altitude, horizon);
    const obstructionAltitude = localHorizon.obstructionAltitude;
    const profile = getVisibilityProfile(object);
    const moonInterference = getMoonInterference(
      moon,
      object.position,
      object.type,
    );
    const equipment = assessEquipment({
      object,
      telescope,
      eyepiece,
      gear: options.gear ?? null,
    });
    const assessment = assessTarget({
      object,
      altitude,
      obstructionAltitude,
      localHorizon,
      profile,
      bortleClass,
      sun,
      weather,
      moon: moonInterference,
      equipment,
    });
    const transit = getNextTransit(object, location, horizon, date);
    const motion = getMotion(
      object,
      location,
      altitude,
      transit?.minutesAway ?? null,
      date,
    );

    return {
      ...assessment,
      object,
      reasons: [
        assessment.explanation,
        ...assessment.positives,
        ...assessment.limitations,
      ],
      transit,
      motion,
      moon: moonInterference,
      weather,
      equipment,
    };
  });

  return {
    recommendations,
    conditions: { sun, moon, weather },
    horizonCoverage,
  };
}

/** Backwards-compatible array view of the same single evaluation report. */
export function evaluateObservingTargets(
  objects: AstronomicalObject[],
  location: ObserverLocation,
  horizon: HorizonProfile,
  date: Date = new Date(),
  bortleClass: number = 6,
  options: RecommendationOptions = {},
): ObservingRecommendation[] {
  return evaluateObservingReport(
    objects,
    location,
    horizon,
    date,
    bortleClass,
    options,
  ).recommendations;
}

/**
 * Backwards-compatible recommendation list: the same evaluation model, filtered
 * to targets that are not below the horizon or blocked. Low-altitude targets
 * remain in the list with a low score and an explicit limitation.
 */
export function getObservingRecommendations(
  objects: AstronomicalObject[],
  location: ObserverLocation,
  horizon: HorizonProfile,
  date: Date = new Date(),
  bortleClass: number = 6,
  options: RecommendationOptions = {},
): ObservingRecommendation[] {
  return evaluateObservingReport(
    objects,
    location,
    horizon,
    date,
    bortleClass,
    options,
  )
    .recommendations.filter((recommendation) => recommendation.observable)
    .sort((left, right) => right.score - left.score);
}

export function getRecommendationRatingLabel(
  rating: RecommendationRating,
): string {
  if (rating === "excellent") return "Excellent";
  if (rating === "good") return "Good";
  if (rating === "fair") return "Fair";
  if (rating === "poor") return "Poor";

  return "Not observable";
}

export function getVisibilityStatusLabel(
  status: VisibilityStatus,
): string {
  if (status === "below-horizon") return "Below horizon";
  if (status === "blocked") return "Blocked";
  if (status === "low") return "Low";

  return "Favorable";
}

export { getLocalVisibilityLabel, type LocalVisibilityState };
