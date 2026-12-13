/**
 * Bulk equatorial → horizontal conversion for fixed stars.
 *
 * `astronomy-engine` exposes the rotation matrix and the refraction model but
 * its `Horizon()` helper rebuilds both for every call. Building the J2000 →
 * horizontal rotation once and reusing it turns thousands of stars into one
 * matrix build plus a vector rotation each, which is what makes an 8,800-star
 * catalog affordable to reposition once a minute on a phone.
 *
 * Coordinates are J2000 (equinox and epoch). The engine's rotation applies
 * precession/nutation to the observation date; proper motion is applied here
 * from the catalog values before that rotation.
 */

import * as Astronomy from "astronomy-engine";

import type { ObserverLocation, SkyPosition } from "@/types/astronomy";

const JULIAN_DAY_MS = 86_400_000;
const JULIAN_YEAR_DAYS = 365.25;
/** J2000.0 epoch: 2000 January 1, 12:00 TT. */
const J2000_EPOCH_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const MAS_PER_YEAR_TO_RADIANS =
  (Math.PI / (180 * 3600)) / 1000;

export interface StarAstrometry {
  rightAscension: number; // hours, J2000
  declination: number; // degrees, J2000
  properMotionRaMasPerYear?: number;
  properMotionDecMasPerYear?: number;
}

function verifyLocation(location: ObserverLocation): void {
  if (
    !Number.isFinite(location.latitude) ||
    !Number.isFinite(location.longitude) ||
    Math.abs(location.latitude) > 90 ||
    Math.abs(location.longitude) > 360
  ) {
    throw new Error("Observer location must be a valid latitude and longitude.");
  }
}

/**
 * Applies catalog proper motion from J2000 to `date`. HYG's `pmra` is the
 * on-sky component, so the hour-angle change is divided by cos(declination);
 * near a pole that division is bounded rather than allowed to explode.
 */
function applyProperMotion(
  star: StarAstrometry,
  yearsSinceJ2000: number,
): { rightAscension: number; declination: number } {
  const pmRa = star.properMotionRaMasPerYear ?? 0;
  const pmDec = star.properMotionDecMasPerYear ?? 0;

  if (pmRa === 0 && pmDec === 0) {
    return {
      rightAscension: star.rightAscension,
      declination: star.declination,
    };
  }

  const cosDec = Math.max(
    0.01,
    Math.cos((star.declination * Math.PI) / 180),
  );
  const raDegrees =
    star.rightAscension * 15 +
    (pmRa * yearsSinceJ2000 * MAS_PER_YEAR_TO_RADIANS) /
      cosDec /
      (Math.PI / 180);
  const decDegrees =
    star.declination +
    (pmDec * yearsSinceJ2000 * MAS_PER_YEAR_TO_RADIANS) /
      (Math.PI / 180);

  return {
    rightAscension: ((((raDegrees / 15) % 24) + 24) % 24),
    declination: Math.max(-90, Math.min(90, decDegrees)),
  };
}

/**
 * Positions a batch of J2000 stars at one instant. Refraction matches
 * `Astronomy.Horizon(..., "normal")`, the model the rest of the app uses.
 */
export function getStarFieldPositions(
  stars: readonly StarAstrometry[],
  location: ObserverLocation,
  date: Date = new Date(),
): SkyPosition[] {
  verifyLocation(location);

  if (!Number.isFinite(date.getTime())) {
    throw new Error("Observation date must be valid.");
  }

  const observer = new Astronomy.Observer(
    location.latitude,
    location.longitude,
    location.elevation ?? 0,
  );
  const time = Astronomy.MakeTime(date);
  const rotation = Astronomy.Rotation_EQJ_HOR(date, observer);
  const yearsSinceJ2000 =
    (date.getTime() - J2000_EPOCH_MS) /
    JULIAN_DAY_MS /
    JULIAN_YEAR_DAYS;

  return stars.map((star) => {
    if (
      !Number.isFinite(star.rightAscension) ||
      star.rightAscension < 0 ||
      star.rightAscension >= 24 ||
      !Number.isFinite(star.declination) ||
      star.declination < -90 ||
      star.declination > 90
    ) {
      throw new Error("Star coordinates must be RA ∈ [0, 24) and Dec ∈ [-90, 90].");
    }

    const { rightAscension, declination } = applyProperMotion(
      star,
      yearsSinceJ2000,
    );
    const raRadians = rightAscension * 15 * (Math.PI / 180);
    const decRadians = declination * (Math.PI / 180);
    const cosDec = Math.cos(decRadians);
    const vector = new Astronomy.Vector(
      cosDec * Math.cos(raRadians),
      cosDec * Math.sin(raRadians),
      Math.sin(decRadians),
      time,
    );
    const horizontal = Astronomy.HorizonFromVector(
      Astronomy.RotateVector(rotation, vector),
      "normal",
    );

    return {
      altitude: horizontal.lat,
      azimuth: ((horizontal.lon % 360) + 360) % 360,
    };
  });
}

/** One J2000 coordinate, positioned through the same bulk path. */
export function getStarPosition(
  star: StarAstrometry,
  location: ObserverLocation,
  date: Date = new Date(),
): SkyPosition {
  return getStarFieldPositions([star], location, date)[0];
}
