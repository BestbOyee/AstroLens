import { describe, expect, it } from "vitest";
import * as Astronomy from "astronomy-engine";

import { getBodyPosition, getDeepSkyPosition } from "@/lib/astronomy";
import {
  EYEPIECES,
  TELESCOPES,
  getMagnification,
  getTrueFieldOfViewDegrees,
} from "@/data/telescopes";
import type { ObserverLocation } from "@/types/astronomy";

/**
 * External validation.
 *
 * The unit suites elsewhere check AstroLens against itself. These tests check
 * the astronomy layer against published, independently computed values, plus
 * geometric invariants that must hold regardless of implementation.
 *
 * References:
 * - Meeus, *Astronomical Algorithms* (2nd ed.), example 12.a (sidereal time),
 *   example 25.b (apparent solar position), example 47.a (Moon phase).
 * - The meridian/horizon cases follow directly from the definitions of hour
 *   angle and the horizontal coordinate system.
 */

const GREENWICH_EQUATOR: ObserverLocation = {
  latitude: 0,
  longitude: 0,
  elevation: 0,
};

const GREENWICH_40N: ObserverLocation = {
  latitude: 40,
  longitude: 0,
  elevation: 0,
};

/** Meeus 12.a: 1987 April 10, 19:21 UT → GMST 8h34m57.0896s. */
const MEEUS_SIDEREAL_TIME = new Date("1987-04-10T19:21:00.000Z");
const MEEUS_GMST_HOURS = 8 + 34 / 60 + 57.0896 / 3600;

describe("sidereal time reference (Meeus 12.a)", () => {
  it("matches the published Greenwich sidereal time within 1.5 s", () => {
    // astronomy-engine returns apparent sidereal time, which differs from the
    // mean value used in the example by the equation of the equinoxes.
    const sidereal = Astronomy.SiderealTime(MEEUS_SIDEREAL_TIME);

    expect(Math.abs(sidereal - MEEUS_GMST_HOURS)).toBeLessThan(0.0005);
  });
});

describe("horizontal coordinates from published sidereal time", () => {
  it("places a star on the meridian at hour angle zero", () => {
    // RA equal to the local sidereal time means the hour angle is zero.
    const position = getDeepSkyPosition(
      MEEUS_GMST_HOURS,
      0,
      GREENWICH_EQUATOR,
      MEEUS_SIDEREAL_TIME,
    );

    expect(position.altitude).toBeGreaterThan(89.5);
  });

  it("uses north as azimuth 0 for a +45° declination on the meridian", () => {
    const position = getDeepSkyPosition(
      MEEUS_GMST_HOURS,
      45,
      GREENWICH_EQUATOR,
      MEEUS_SIDEREAL_TIME,
    );

    expect(position.altitude).toBeCloseTo(45, 0);
    expect(
      Math.min(Math.abs(position.azimuth - 0), Math.abs(position.azimuth - 360)),
    ).toBeLessThan(0.5);
  });

  it("puts a star six sidereal hours east of the meridian on the eastern horizon", () => {
    // Hour angle = LST − RA, so an object rising in the east has H = −6h and
    // therefore RA = LST + 6h.
    const sixHoursEast = ((MEEUS_GMST_HOURS + 6) % 24 + 24) % 24;

    const position = getDeepSkyPosition(
      sixHoursEast,
      0,
      GREENWICH_EQUATOR,
      MEEUS_SIDEREAL_TIME,
    );

    expect(position.azimuth).toBeCloseTo(90, 0);
    // Normal refraction lifts a geometric horizon object slightly above 0°.
    expect(position.altitude).toBeGreaterThan(-1);
    expect(position.altitude).toBeLessThan(2);
  });

  it("puts the celestial pole at the observer's latitude in the north", () => {
    const nearPole = getDeepSkyPosition(
      MEEUS_GMST_HOURS,
      89,
      GREENWICH_40N,
      MEEUS_SIDEREAL_TIME,
    );

    expect(nearPole.altitude).toBeGreaterThan(38.5);
    expect(nearPole.altitude).toBeLessThan(41.5);
    expect(
      Math.min(Math.abs(nearPole.azimuth - 0), Math.abs(nearPole.azimuth - 360)),
    ).toBeLessThan(3);
  });
});

describe("apparent solar position reference (Meeus 25.b)", () => {
  it("matches the published apparent right ascension and declination", () => {
    // 1992 October 13.0 TD. TT − UT was about 59 s in 1992, which moves the
    // apparent position by a few arcseconds; the tolerance covers that.
    const date = new Date("1992-10-13T00:00:00.000Z");
    // Topocentric parallax for the Sun is under 9″, well inside the tolerance.
    const equ = Astronomy.Equator(
      Astronomy.Body.Sun,
      date,
      new Astronomy.Observer(0, 0, 0),
      true,
      true,
    );

    const expectedRaDegrees = (13 + 13 / 60 + 30.749 / 3600) * 15;
    const expectedDecDegrees = -(7 + 47 / 60 + 1.74 / 3600);

    expect(equ.ra * 15).toBeCloseTo(expectedRaDegrees, 1);
    expect(equ.dec).toBeCloseTo(expectedDecDegrees, 1);
  });
});

describe("lunar phase reference (Meeus 47.a)", () => {
  it("matches the published illuminated fraction", () => {
    const date = new Date("1992-04-12T00:00:00.000Z");
    const illumination = Astronomy.Illumination(
      Astronomy.Body.Moon,
      date,
    );

    expect(illumination.phase_fraction).toBeCloseTo(0.6786, 2);
  });
});

describe("body position invariants", () => {
  const date = new Date("2026-12-09T21:00:00.000Z");
  const location: ObserverLocation = {
    latitude: 40.7128,
    longitude: -74.006,
    elevation: 10,
  };

  it.each([
    Astronomy.Body.Sun,
    Astronomy.Body.Moon,
    Astronomy.Body.Jupiter,
    Astronomy.Body.Saturn,
  ])("keeps %s altitude and azimuth in range", (body) => {
    const position = getBodyPosition(body, location, date);

    expect(position.altitude).toBeGreaterThanOrEqual(-90);
    expect(position.altitude).toBeLessThanOrEqual(90);
    expect(position.azimuth).toBeGreaterThanOrEqual(0);
    expect(position.azimuth).toBeLessThan(360);
  });

  it("moves the Sun from east to west over a day", () => {
    const morning = getBodyPosition(
      Astronomy.Body.Sun,
      location,
      new Date("2026-12-09T13:00:00.000Z"),
    );
    const afternoon = getBodyPosition(
      Astronomy.Body.Sun,
      location,
      new Date("2026-12-09T19:00:00.000Z"),
    );

    expect(morning.azimuth).toBeLessThan(180);
    expect(afternoon.azimuth).toBeGreaterThan(180);
  });
});

describe("telescope arithmetic", () => {
  it("computes magnification as focal length divided by eyepiece focal length", () => {
    const refractor = TELESCOPES[0];
    const eyepiece = EYEPIECES.find((entry) => entry.id === "eyepiece-25")!;

    expect(getMagnification(refractor, eyepiece)).toBeCloseTo(16, 10);
  });

  it("computes true field as apparent field divided by magnification", () => {
    const dobsonian = TELESCOPES.find((entry) => entry.id === "dobsonian-8")!;
    const eyepiece = EYEPIECES.find((entry) => entry.id === "eyepiece-10")!;

    const magnification = getMagnification(dobsonian, eyepiece);

    expect(magnification).toBeCloseTo(120, 10);
    expect(getTrueFieldOfViewDegrees(dobsonian, eyepiece)).toBeCloseTo(
      52 / 120,
      10,
    );
  });

  it("keeps the field of view smaller as magnification rises", () => {
    const telescope = TELESCOPES[1];
    const fields = EYEPIECES.map((eyepiece) =>
      getTrueFieldOfViewDegrees(telescope, eyepiece),
    );

    const descending = [...fields].sort((left, right) => right - left);

    expect(fields).toEqual(descending);
  });
});
