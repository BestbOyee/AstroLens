import type { WeatherInput } from "@/lib/observingConditions";

/**
 * Hourly forecast samples used by the planning sweep.
 *
 * Open-Meteo returns model estimates on an hourly grid, not measurements. The
 * sweep samples every ten minutes, so each sample borrows the nearest hour
 * within a tolerance and otherwise falls back to the current conditions.
 */

export interface HourlyWeatherSample {
  time: Date;
  cloudCover: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  temperatureC: number;
  visibilityKm?: number;
}

/** How far a sweep sample may borrow an hourly forecast value. */
export const HOURLY_WEATHER_TOLERANCE_MINUTES = 90;

export interface OpenMeteoHourlyResponse {
  hourly?: {
    time?: unknown;
    temperature_2m?: unknown;
    relative_humidity_2m?: unknown;
    cloud_cover?: unknown;
    wind_speed_10m?: unknown;
    visibility?: unknown;
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Open-Meteo returns `2026-12-09T00:00` for hourly values. When the request
 * asks for UTC, the value carries no offset, so it must be parsed as UTC
 * rather than as the browser's local time.
 */
export function parseUtcHour(value: unknown): Date | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  // `new Date` is lenient enough to accept strings like "not-a-time", so the
  // ISO shape is checked before parsing.
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.test(
      trimmed,
    )
  ) {
    return null;
  }

  const hasSeconds = /T\d{2}:\d{2}:\d{2}/.test(trimmed);
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/.test(trimmed);
  const normalized = hasOffset
    ? trimmed
    : `${trimmed}${hasSeconds ? "" : ":00"}Z`;
  const time = new Date(normalized);

  return Number.isNaN(time.getTime()) ? null : time;
}

function readColumn(
  column: unknown,
  index: number,
): number | null {
  if (!Array.isArray(column)) return null;
  const value = column[index];

  return isFiniteNumber(value) ? value : null;
}

/**
 * Convert an Open-Meteo hourly payload into samples. Rows missing a required
 * value are skipped instead of being filled with invented numbers.
 */
export function parseHourlyWeather(
  response: OpenMeteoHourlyResponse,
): HourlyWeatherSample[] {
  const hourly = response.hourly;
  if (!hourly || !Array.isArray(hourly.time)) return [];

  const samples: HourlyWeatherSample[] = [];

  for (let index = 0; index < hourly.time.length; index += 1) {
    const time = parseUtcHour(hourly.time[index]);
    const cloudCover = readColumn(hourly.cloud_cover, index);
    const relativeHumidity = readColumn(hourly.relative_humidity_2m, index);
    const windSpeedKmh = readColumn(hourly.wind_speed_10m, index);
    const temperatureC = readColumn(hourly.temperature_2m, index);

    if (
      !time ||
      cloudCover === null ||
      relativeHumidity === null ||
      windSpeedKmh === null ||
      temperatureC === null
    ) {
      continue;
    }

    const visibility = readColumn(hourly.visibility, index);

    samples.push({
      time,
      cloudCover,
      relativeHumidity,
      windSpeedKmh,
      temperatureC,
      visibilityKm: visibility === null ? undefined : visibility / 1000,
    });
  }

  return samples.sort((left, right) => left.time.getTime() - right.time.getTime());
}

/**
 * Nearest hourly sample to `time`, or `null` when the grid has no value close
 * enough. Returning `null` lets the caller fall back to current conditions
 * rather than extrapolating a forecast.
 */
export function getHourlyWeatherAt(
  samples: readonly HourlyWeatherSample[],
  time: Date,
  toleranceMinutes: number = HOURLY_WEATHER_TOLERANCE_MINUTES,
): WeatherInput | null {
  const target = time.getTime();
  if (!Number.isFinite(target) || samples.length === 0) return null;

  let nearest: HourlyWeatherSample | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const sample of samples) {
    const distance = Math.abs(sample.time.getTime() - target);
    if (distance < nearestDistance) {
      nearest = sample;
      nearestDistance = distance;
    }
  }

  if (!nearest || nearestDistance > toleranceMinutes * 60_000) return null;

  return {
    cloudCover: nearest.cloudCover,
    relativeHumidity: nearest.relativeHumidity,
    windSpeedKmh: nearest.windSpeedKmh,
    temperatureC: nearest.temperatureC,
    visibilityKm: nearest.visibilityKm,
  };
}

/** A per-time weather lookup for `buildObservingWindows`. */
export function createHourlyWeatherProvider(
  samples: readonly HourlyWeatherSample[],
  toleranceMinutes: number = HOURLY_WEATHER_TOLERANCE_MINUTES,
): (time: Date) => WeatherInput | null {
  return (time: Date) =>
    getHourlyWeatherAt(samples, time, toleranceMinutes);
}
