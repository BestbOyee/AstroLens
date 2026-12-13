/**
 * Display-unit conversions.
 *
 * Every stored measurement stays in its canonical unit (parsecs, millimetres,
 * metres, Celsius, km/h, arcminutes). These helpers convert only at the point
 * of display, so changing a preference cannot alter a calculation or a saved
 * record.
 */

import type {
  ApertureUnit,
  AngularSizeUnit,
  DistanceUnit,
  ElevationUnit,
  TemperatureUnit,
  WindSpeedUnit,
} from "@/lib/appSettings";

const LIGHT_YEARS_PER_PARSEC = 3.261563777;
const MM_PER_INCH = 25.4;
const FEET_PER_METRE = 3.280839895;
const MILES_PER_KM = 0.621371192;

export function parsecsToLightYears(parsecs: number): number {
  return parsecs * LIGHT_YEARS_PER_PARSEC;
}

export function lightYearsToParsecs(lightYears: number): number {
  return lightYears / LIGHT_YEARS_PER_PARSEC;
}

export function formatDistance(
  parsecs: number,
  unit: DistanceUnit,
): string {
  if (!Number.isFinite(parsecs) || parsecs < 0) return "—";

  if (unit === "pc") {
    return parsecs < 100
      ? `${parsecs.toFixed(1)} pc`
      : `${Math.round(parsecs)} pc`;
  }

  const lightYears = parsecsToLightYears(parsecs);

  return lightYears < 100
    ? `${lightYears.toFixed(1)} ly`
    : `${Math.round(lightYears)} ly`;
}

export function formatAperture(mm: number, unit: ApertureUnit): string {
  if (!Number.isFinite(mm) || mm <= 0) return "—";

  return unit === "in"
    ? `${(mm / MM_PER_INCH).toFixed(1)} in`
    : `${Math.round(mm)} mm`;
}

export function formatElevation(
  metres: number,
  unit: ElevationUnit,
): string {
  if (!Number.isFinite(metres)) return "—";

  return unit === "ft"
    ? `${Math.round(metres * FEET_PER_METRE)} ft`
    : `${Math.round(metres)} m`;
}

export function elevationToMetres(
  value: number,
  unit: ElevationUnit,
): number {
  return unit === "ft" ? value / FEET_PER_METRE : value;
}

export function metresToElevation(
  metres: number,
  unit: ElevationUnit,
): number {
  return unit === "ft" ? metres * FEET_PER_METRE : metres;
}

export function formatTemperature(
  celsius: number,
  unit: TemperatureUnit,
): string {
  if (!Number.isFinite(celsius)) return "—";

  return unit === "f"
    ? `${(celsius * 1.8 + 32).toFixed(1)} °F`
    : `${celsius.toFixed(1)} °C`;
}

export function formatWindSpeed(
  kmh: number,
  unit: WindSpeedUnit,
): string {
  if (!Number.isFinite(kmh) || kmh < 0) return "—";

  switch (unit) {
    case "mph":
      return `${(kmh * MILES_PER_KM).toFixed(1)} mph`;
    case "ms":
      return `${(kmh / 3.6).toFixed(1)} m/s`;
    default:
      return `${kmh.toFixed(1)} km/h`;
  }
}

/** One angular dimension, in arcminutes, rendered in the chosen unit. */
export function formatAngularSize(
  arcminutes: number,
  unit: AngularSizeUnit,
): string {
  if (!Number.isFinite(arcminutes) || arcminutes <= 0) return "—";

  switch (unit) {
    case "deg":
      return `${(arcminutes / 60).toFixed(2)}°`;
    case "arcmin":
      return `${arcminutes.toFixed(1)}′`;
    case "arcsec":
      return `${(arcminutes * 60).toFixed(0)}″`;
    default:
      if (arcminutes >= 60) return `${(arcminutes / 60).toFixed(2)}°`;
      if (arcminutes >= 1) return `${arcminutes.toFixed(0)}′`;
      return `${(arcminutes * 60).toFixed(0)}″`;
  }
}
