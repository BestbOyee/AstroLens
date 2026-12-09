import * as Astronomy from "astronomy-engine";

import { getBodyPosition } from "@/lib/astronomy";
import type {
  AstronomicalObject,
  MoonConditions,
  ObserverLocation,
  SkyPosition,
} from "@/types/astronomy";

export type TwilightPhase =
  | "day"
  | "civil-twilight"
  | "nautical-twilight"
  | "astronomical-twilight"
  | "night";

export interface SunConditions {
  altitude: number;
  darknessFactor: number;
  phase: TwilightPhase;
  label: string;
}

export interface MoonInterference {
  factor: number;
  separationDegrees: number | null;
  sensitivity: number;
  limitation: string | null;
  positive: string | null;
}

export interface WeatherInput {
  cloudCover: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  temperatureC: number;
  visibilityKm?: number;
}

export interface WeatherAssessment {
  available: boolean;
  factor: number;
  cloudFactor: number;
  humidityFactor: number;
  windFactor: number;
  visibilityFactor: number;
  limitations: string[];
  positive: string | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getDarknessFactor(sunAltitude: number): number {
  if (sunAltitude >= 0) return 0.15;
  if (sunAltitude <= -18) return 1;

  return 0.15 + (Math.abs(sunAltitude) / 18) * 0.85;
}

function getTwilightPhase(sunAltitude: number): {
  phase: TwilightPhase;
  label: string;
} {
  if (sunAltitude >= 0) {
    return { phase: "day", label: "Daylight" };
  }
  if (sunAltitude > -6) {
    return { phase: "civil-twilight", label: "Civil twilight" };
  }
  if (sunAltitude > -12) {
    return { phase: "nautical-twilight", label: "Nautical twilight" };
  }
  if (sunAltitude > -18) {
    return {
      phase: "astronomical-twilight",
      label: "Astronomical twilight",
    };
  }

  return { phase: "night", label: "Astronomical night" };
}

/**
 * Solar altitude, twilight phase, and the existing 0.15–1 darkness factor.
 * This is an estimated sky-darkness factor, not a measured sky brightness.
 */
export function getSunConditions(
  location: ObserverLocation,
  date: Date,
): SunConditions {
  const position = getBodyPosition(Astronomy.Body.Sun, location, date);
  const { phase, label } = getTwilightPhase(position.altitude);

  return {
    altitude: position.altitude,
    darknessFactor: getDarknessFactor(position.altitude),
    phase,
    label,
  };
}

function getMoonPhaseName(phaseAngle: number): string {
  if (phaseAngle < 11.25 || phaseAngle >= 348.75) return "New Moon";
  if (phaseAngle < 78.75) return "Waxing Crescent";
  if (phaseAngle < 101.25) return "First Quarter";
  if (phaseAngle < 168.75) return "Waxing Gibbous";
  if (phaseAngle < 191.25) return "Full Moon";
  if (phaseAngle < 258.75) return "Waning Gibbous";
  if (phaseAngle < 281.25) return "Last Quarter";

  return "Waning Crescent";
}

/**
 * Topocentric lunar position plus phase and illuminated fraction from
 * Astronomy Engine. `illumination` is the fraction of the visible disc lit by
 * the Sun, from 0 to 1.
 */
export function getMoonConditions(
  location: ObserverLocation,
  date: Date,
): MoonConditions {
  const position = getBodyPosition(Astronomy.Body.Moon, location, date);
  const phaseAngle = Astronomy.MoonPhase(date);
  const illumination = Astronomy.Illumination(
    Astronomy.Body.Moon,
    date,
  ).phase_fraction;

  return {
    altitude: position.altitude,
    azimuth: position.azimuth,
    illumination: clamp(illumination, 0, 1),
    phase: getMoonPhaseName(phaseAngle),
    phaseAngleDegrees: phaseAngle,
  };
}

/** Great-circle angular separation between two horizontal positions. */
export function angularSeparationDegrees(
  first: SkyPosition,
  second: SkyPosition,
): number {
  if (
    !Number.isFinite(first.altitude) ||
    !Number.isFinite(first.azimuth) ||
    !Number.isFinite(second.altitude) ||
    !Number.isFinite(second.azimuth)
  ) {
    throw new Error("Angular separation requires finite altitude and azimuth.");
  }

  const firstAltitude = (first.altitude * Math.PI) / 180;
  const secondAltitude = (second.altitude * Math.PI) / 180;
  const azimuthDelta =
    ((second.azimuth - first.azimuth) * Math.PI) / 180;
  const dot =
    Math.sin(firstAltitude) * Math.sin(secondAltitude) +
    Math.cos(firstAltitude) *
      Math.cos(secondAltitude) *
      Math.cos(azimuthDelta);

  return (Math.acos(clamp(dot, -1, 1)) * 180) / Math.PI;
}

const MOON_SENSITIVITY: Record<AstronomicalObject["type"], number> = {
  galaxy: 0.9,
  nebula: 0.85,
  cluster: 0.55,
  star: 0.25,
  planet: 0.15,
  moon: 0,
};

/**
 * Object-dependent lunar interference. Only the Moon above the horizon and an
 * illuminated disc can affect the target. The penalty grows with illuminated
 * fraction, proximity, and the target's sensitivity to scattered light.
 */
export function getMoonInterference(
  moon: MoonConditions,
  target: SkyPosition,
  objectType: AstronomicalObject["type"],
): MoonInterference {
  const sensitivity = MOON_SENSITIVITY[objectType];

  if (moon.altitude <= 0) {
    return {
      factor: 1,
      separationDegrees: null,
      sensitivity,
      limitation: null,
      positive: "The Moon is below the horizon.",
    };
  }

  if (moon.illumination <= 0.01 || sensitivity === 0) {
    return {
      factor: 1,
      separationDegrees: angularSeparationDegrees(moon, target),
      sensitivity,
      limitation: null,
      positive:
        moon.illumination <= 0.01
          ? "The Moon is effectively new."
          : "The Moon itself is the target.",
    };
  }

  const separation = angularSeparationDegrees(moon, target);
  const separationFactor = clamp(1 - separation / 120, 0, 1);
  const altitudeFactor = 0.35 + 0.65 * clamp(moon.altitude / 40, 0, 1);
  const penalty =
    0.8 *
    moon.illumination *
    sensitivity *
    separationFactor *
    altitudeFactor;
  const factor = clamp(1 - penalty, 0.2, 1);
  const illuminationPercent = (moon.illumination * 100).toFixed(0);

  if (factor < 0.9) {
    return {
      factor,
      separationDegrees: separation,
      sensitivity,
      limitation: `The Moon is ${separation.toFixed(0)}° away and ${illuminationPercent}% illuminated; scattered light reduces contrast for this ${objectType}.`,
      positive: null,
    };
  }

  return {
    factor,
    separationDegrees: separation,
    sensitivity,
    limitation: null,
    positive: `The Moon is ${separation.toFixed(0)}° away; its interference is limited for this ${objectType}.`,
  };
}

/**
 * Kasten–Young relative airmass from apparent altitude. Airmass is 1 at the
 * zenith and rises as the line of sight passes through more atmosphere.
 */
export function getAirmass(altitude: number): number {
  if (!Number.isFinite(altitude)) {
    throw new Error("Altitude must be finite.");
  }
  if (altitude <= 0) return Number.POSITIVE_INFINITY;
  if (altitude >= 90) return 1;

  return (
    1 /
    (Math.sin((altitude * Math.PI) / 180) +
      0.50572 * Math.pow(altitude + 6.07995, -1.6364))
  );
}

/**
 * Weather is a soft multiplier. Open-Meteo values are modelled estimates, not
 * on-site measurements. Missing weather is explicitly unavailable and leaves a
 * neutral multiplier so the astronomical recommendation still runs.
 */
export function assessWeather(
  weather: WeatherInput | null | undefined,
): WeatherAssessment {
  if (!weather) {
    return {
      available: false,
      factor: 1,
      cloudFactor: 1,
      humidityFactor: 1,
      windFactor: 1,
      visibilityFactor: 1,
      limitations: [
        "Weather data is unavailable; this score excludes cloud, humidity, and wind.",
      ],
      positive: null,
    };
  }

  const cloudCover = clamp(weather.cloudCover, 0, 100);
  const humidity = clamp(weather.relativeHumidity, 0, 100);
  const wind = Math.max(0, weather.windSpeedKmh);
  const temperature = weather.temperatureC;
  const visibilityKm = weather.visibilityKm;

  const cloudFactor = Math.max(0.03, Math.pow(1 - cloudCover / 100, 0.75));
  const humidityFactor =
    humidity >= 90 ? 0.82 : humidity >= 80 ? 0.92 : humidity >= 70 ? 0.97 : 1;
  const windFactor = wind >= 40 ? 0.82 : wind >= 25 ? 0.92 : wind >= 15 ? 0.98 : 1;
  const visibilityFactor =
    visibilityKm === undefined
      ? 1
      : visibilityKm < 5
        ? 0.65
        : visibilityKm < 10
          ? 0.82
          : visibilityKm < 20
            ? 0.94
            : 1;
  const dewFactor =
    temperature <= 3 && humidity >= 80
      ? 0.9
      : 1;
  const factor = clamp(
    cloudFactor *
      humidityFactor *
      windFactor *
      visibilityFactor *
      dewFactor,
    0.02,
    1,
  );

  const limitations: string[] = [];

  if (cloudCover > 0) {
    limitations.push(
      `${cloudCover.toFixed(0)}% cloud cover reduces available sky transparency.`,
    );
  }
  if (humidity >= 80) {
    limitations.push(
      `${humidity.toFixed(0)}% humidity may reduce transparency and increase dew risk.`,
    );
  }
  if (wind >= 25) {
    limitations.push(
      `${wind.toFixed(0)} km/h wind may make the view unsteady.`,
    );
  }
  if (visibilityKm !== undefined && visibilityKm < 20) {
    limitations.push(
      `Model visibility is ${visibilityKm.toFixed(0)} km; haze may reduce contrast.`,
    );
  }
  if (dewFactor < 1) {
    limitations.push(
      "Near-freezing temperature with high humidity makes dew likely.",
    );
  }

  return {
    available: true,
    factor,
    cloudFactor,
    humidityFactor,
    windFactor,
    visibilityFactor,
    limitations,
    positive:
      limitations.length === 0
        ? "The forecast shows no cloud, humidity, wind, or visibility penalty."
        : null,
  };
}
