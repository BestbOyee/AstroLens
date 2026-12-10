/**
 * Privacy helpers for outbound requests.
 *
 * The Weather API is the only integration that needs the observer's position.
 * Two decimal places is about 1.1 km at the equator — far finer than a regional
 * weather grid, and coarse enough that the request does not carry a street
 * address. The app itself keeps the exact coordinates in this browser.
 */

export const WEATHER_COORDINATE_DECIMALS = 2;

export function roundForWeather(
  value: number,
  decimals: number = WEATHER_COORDINATE_DECIMALS,
): number {
  if (!Number.isFinite(value)) return value;

  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
