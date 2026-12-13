import { describe, expect, it } from "vitest";

import {
  elevationToMetres,
  formatAperture,
  formatAngularSize,
  formatDistance,
  formatElevation,
  formatTemperature,
  formatWindSpeed,
  lightYearsToParsecs,
  metresToElevation,
  parsecsToLightYears,
} from "@/lib/units";

describe("display units", () => {
  it("converts parsecs and light-years without changing the stored value", () => {
    expect(parsecsToLightYears(1)).toBeCloseTo(3.26156, 4);
    expect(lightYearsToParsecs(3.26156)).toBeCloseTo(1, 4);
    expect(formatDistance(1, "ly")).toBe("3.3 ly");
    expect(formatDistance(1, "pc")).toBe("1.0 pc");
    expect(formatDistance(1000, "pc")).toBe("1000 pc");
  });

  it("formats aperture in millimetres or inches", () => {
    expect(formatAperture(203, "mm")).toBe("203 mm");
    expect(formatAperture(203, "in")).toBe("8.0 in");
  });

  it("round-trips elevation between metres and feet", () => {
    expect(formatElevation(100, "m")).toBe("100 m");
    expect(formatElevation(100, "ft")).toBe("328 ft");
    expect(metresToElevation(100, "ft")).toBeCloseTo(328.08, 2);
    expect(elevationToMetres(328.08, "ft")).toBeCloseTo(100, 2);
  });

  it("formats temperature and wind speed", () => {
    expect(formatTemperature(0, "c")).toBe("0.0 °C");
    expect(formatTemperature(0, "f")).toBe("32.0 °F");
    expect(formatWindSpeed(10, "kmh")).toBe("10.0 km/h");
    expect(formatWindSpeed(10, "mph")).toBe("6.2 mph");
    expect(formatWindSpeed(10, "ms")).toBe("2.8 m/s");
  });

  it("formats angular sizes in the requested unit", () => {
    expect(formatAngularSize(90, "auto")).toBe("1.50°");
    expect(formatAngularSize(90, "deg")).toBe("1.50°");
    expect(formatAngularSize(90, "arcmin")).toBe("90.0′");
    expect(formatAngularSize(90, "arcsec")).toBe("5400″");
    expect(formatAngularSize(0.5, "auto")).toBe("30″");
  });

  it("returns an em dash for unavailable values", () => {
    expect(formatDistance(Number.NaN, "ly")).toBe("—");
    expect(formatAngularSize(0, "auto")).toBe("—");
    expect(formatTemperature(Number.NaN, "c")).toBe("—");
  });
});
