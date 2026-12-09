import { describe, expect, it } from "vitest";

import {
  createHourlyWeatherProvider,
  getHourlyWeatherAt,
  parseHourlyWeather,
  parseUtcHour,
  type HourlyWeatherSample,
} from "@/lib/hourlyWeather";

const response = {
  hourly: {
    time: ["2026-12-09T00:00", "2026-12-09T01:00", "2026-12-09T02:00"],
    temperature_2m: [5, null, 7],
    relative_humidity_2m: [80, 81, 82],
    cloud_cover: [10, 20, 30],
    wind_speed_10m: [5, 6, 7],
    visibility: [20000, 15000, 9000],
  },
};

const samples: HourlyWeatherSample[] = [
  {
    time: new Date("2026-12-09T00:00:00Z"),
    cloudCover: 10,
    relativeHumidity: 80,
    windSpeedKmh: 5,
    temperatureC: 5,
    visibilityKm: 20,
  },
  {
    time: new Date("2026-12-09T01:00:00Z"),
    cloudCover: 60,
    relativeHumidity: 85,
    windSpeedKmh: 8,
    temperatureC: 4,
    visibilityKm: 12,
  },
];

describe("parseUtcHour", () => {
  it("reads Open-Meteo hourly values as UTC", () => {
    const time = parseUtcHour("2026-12-09T00:00");

    expect(time?.toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });

  it("keeps an explicit offset when one is present", () => {
    const time = parseUtcHour("2026-12-09T00:00:00+02:00");

    expect(time?.toISOString()).toBe("2026-12-08T22:00:00.000Z");
  });

  it("rejects missing or malformed values", () => {
    expect(parseUtcHour(undefined)).toBeNull();
    expect(parseUtcHour("")).toBeNull();
    expect(parseUtcHour("not-a-time")).toBeNull();
  });
});

describe("parseHourlyWeather", () => {
  it("converts rows and skips incomplete hours", () => {
    const parsed = parseHourlyWeather(response);

    expect(parsed).toHaveLength(2);
    expect(parsed[0].time.toISOString()).toBe("2026-12-09T00:00:00.000Z");
    expect(parsed[0].cloudCover).toBe(10);
    expect(parsed[0].visibilityKm).toBe(20);
    expect(parsed[1].time.toISOString()).toBe("2026-12-09T02:00:00.000Z");
    expect(parsed[1].visibilityKm).toBe(9);
  });

  it("returns an empty list when the payload has no hourly block", () => {
    expect(parseHourlyWeather({})).toEqual([]);
    expect(parseHourlyWeather({ hourly: { time: "nope" } })).toEqual([]);
  });
});

describe("getHourlyWeatherAt", () => {
  it("borrows the nearest hour", () => {
    const weather = getHourlyWeatherAt(
      samples,
      new Date("2026-12-09T00:50:00Z"),
    );

    expect(weather?.cloudCover).toBe(60);
  });

  it("returns null beyond the tolerance instead of extrapolating", () => {
    expect(
      getHourlyWeatherAt(samples, new Date("2026-12-09T05:00:00Z")),
    ).toBeNull();
  });

  it("returns null for an empty grid", () => {
    expect(getHourlyWeatherAt([], new Date())).toBeNull();
  });
});

describe("createHourlyWeatherProvider", () => {
  it("returns weather inside the grid and null outside it", () => {
    const provider = createHourlyWeatherProvider(samples);

    expect(provider(new Date("2026-12-09T00:10:00Z"))?.cloudCover).toBe(10);
    expect(provider(new Date("2026-12-10T00:10:00Z"))).toBeNull();
  });
});
