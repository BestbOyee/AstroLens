import { describe, expect, it } from "vitest";
import * as Astronomy from "astronomy-engine";

import { STAR_CATALOG } from "@/lib/starCatalog";
import {
  getStarFieldPositions,
  getStarPosition,
  type StarAstrometry,
} from "@/lib/starField";

const location = { latitude: 40.7128, longitude: -74.006, elevation: 10 };
const date = new Date("2026-12-13T03:00:00Z");

/** Independent path: precess J2000 to date, then let the engine do Horizon(). */
function referencePosition(star: StarAstrometry) {
  const observer = new Astronomy.Observer(
    location.latitude,
    location.longitude,
    location.elevation,
  );
  const ra = (star.rightAscension * 15 * Math.PI) / 180;
  const dec = (star.declination * Math.PI) / 180;
  const cosDec = Math.cos(dec);
  const time = Astronomy.MakeTime(date);
  const vector = new Astronomy.Vector(
    cosDec * Math.cos(ra),
    cosDec * Math.sin(ra),
    Math.sin(dec),
    time,
  );
  const ofDate = Astronomy.SphereFromVector(
    Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(date), vector),
  );
  const horizontal = Astronomy.Horizon(
    date,
    observer,
    ofDate.lon / 15,
    ofDate.lat,
    "normal",
  );

  return { altitude: horizontal.altitude, azimuth: horizontal.azimuth };
}

describe("getStarFieldPositions", () => {
  it("matches the astronomy-engine precession-plus-horizon path", () => {
    const samples: StarAstrometry[] = [
      { rightAscension: 18.615649, declination: 38.783689 }, // Vega
      { rightAscension: 6.752477, declination: -16.716116 }, // Sirius
      { rightAscension: 2.530304, declination: 89.264109 }, // Polaris
      { rightAscension: 0.5, declination: -60 },
      { rightAscension: 12.1, declination: 0.2 },
    ];
    const positions = getStarFieldPositions(samples, location, date);

    samples.forEach((star, index) => {
      const expected = referencePosition(star);

      expect(positions[index].altitude).toBeCloseTo(expected.altitude, 6);
      expect(positions[index].azimuth).toBeCloseTo(
        ((expected.azimuth % 360) + 360) % 360,
        6,
      );
    });
  });

  it("applies catalog proper motion, not just precession", () => {
    const cygni = STAR_CATALOG.find((star) => star.name === "61 Cygni");

    expect(cygni).toBeDefined();
    expect(Math.abs(cygni!.properMotionRaMasPerYear ?? 0)).toBeGreaterThan(
      3000,
    );

    const withMotion = getStarPosition(
      {
        rightAscension: cygni!.rightAscension,
        declination: cygni!.declination,
        properMotionRaMasPerYear: cygni!.properMotionRaMasPerYear,
        properMotionDecMasPerYear: cygni!.properMotionDecMasPerYear,
      },
      location,
      date,
    );
    const withoutMotion = getStarPosition(
      {
        rightAscension: cygni!.rightAscension,
        declination: cygni!.declination,
      },
      location,
      date,
    );

    // 27 years at ~4.2 arcsec/year is roughly 0.03°, far above rounding.
    expect(
      Math.abs(withMotion.altitude - withoutMotion.altitude) +
        Math.abs(withMotion.azimuth - withoutMotion.azimuth),
    ).toBeGreaterThan(0.02);
  });

  it("positions an entire catalog batch in one pass", () => {
    const positions = getStarFieldPositions(STAR_CATALOG, location, date);

    expect(positions).toHaveLength(STAR_CATALOG.length);

    for (const position of positions) {
      expect(position.altitude).toBeGreaterThanOrEqual(-90);
      expect(position.altitude).toBeLessThanOrEqual(90);
      expect(position.azimuth).toBeGreaterThanOrEqual(0);
      expect(position.azimuth).toBeLessThan(360);
    }
  });

  it("rejects invalid input instead of inventing a position", () => {
    expect(() =>
      getStarFieldPositions(
        [{ rightAscension: 24, declination: 0 }],
        location,
        date,
      ),
    ).toThrow(/Right ascension|RA/);
    expect(() =>
      getStarFieldPositions(
        [{ rightAscension: 1, declination: 91 }],
        location,
        date,
      ),
    ).toThrow(/Declination|Dec/);
    expect(() =>
      getStarFieldPositions(
        [{ rightAscension: 1, declination: 0 }],
        { latitude: 91, longitude: 0 },
        date,
      ),
    ).toThrow(/latitude/i);
    expect(() =>
      getStarFieldPositions(
        [{ rightAscension: 1, declination: 0 }],
        location,
        new Date(Number.NaN),
      ),
    ).toThrow(/date/i);
  });
});
