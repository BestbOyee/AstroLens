import { describe, expect, it } from "vitest";

import { roundForWeather, WEATHER_COORDINATE_DECIMALS } from "./geoPrivacy";

describe("weather coordinate privacy", () => {
  it("rounds to two decimals so the request carries roughly 1 km precision", () => {
    expect(roundForWeather(40.712776)).toBe(40.71);
    expect(roundForWeather(-74.005974)).toBe(-74.01);
    expect(WEATHER_COORDINATE_DECIMALS).toBe(2);
  });

  it("keeps values that already have fewer decimals", () => {
    expect(roundForWeather(51.5)).toBe(51.5);
    expect(roundForWeather(0)).toBe(0);
  });

  it("preserves the extremes of the coordinate range", () => {
    expect(roundForWeather(90)).toBe(90);
    expect(roundForWeather(-180)).toBe(-180);
  });

  it("passes through non-finite input instead of inventing a coordinate", () => {
    expect(Number.isNaN(roundForWeather(Number.NaN))).toBe(true);
    expect(roundForWeather(Number.POSITIVE_INFINITY)).toBe(
      Number.POSITIVE_INFINITY,
    );
  });
});
