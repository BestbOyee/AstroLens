/**
 * Equatorial reference grid for the horizontal dome.
 *
 * The grid is generated in J2000 right ascension and declination, then rotated
 * to the observer's horizon with the same `Rotation_EQJ_HOR` and refraction
 * model as the star field. It is a reference overlay only: no catalog record
 * is created and no coordinate is stored in horizontal form.
 */

import * as Astronomy from "astronomy-engine";

import type { ObserverLocation, SkyPosition } from "@/types/astronomy";

export interface EquatorialGridSegment {
  from: SkyPosition;
  to: SkyPosition;
}

const RA_STEP_HOURS = 2;
const DEC_SAMPLE_DEGREES = 2;
const DEC_LINE_STEP_DEGREES = 30;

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

function toHorizontal(
  rotation: Astronomy.RotationMatrix,
  time: Astronomy.AstroTime,
  rightAscensionHours: number,
  declinationDegrees: number,
): SkyPosition {
  const raRadians = rightAscensionHours * 15 * (Math.PI / 180);
  const decRadians = declinationDegrees * (Math.PI / 180);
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
}

export function buildEquatorialGrid(
  location: ObserverLocation,
  date: Date = new Date(),
): EquatorialGridSegment[] {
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
  const segments: EquatorialGridSegment[] = [];

  // Meridians: one per two hours of right ascension.
  for (
    let ra = 0;
    ra < 24;
    ra += RA_STEP_HOURS
  ) {
    let previous: SkyPosition | null = null;

    for (let dec = -80; dec <= 80; dec += DEC_SAMPLE_DEGREES) {
      const point = toHorizontal(rotation, time, ra, dec);

      if (previous) segments.push({ from: previous, to: point });
      previous = point;
    }
  }

  // Parallels: declination circles every 30°, sampled around the sky.
  for (
    let dec = -60;
    dec <= 60;
    dec += DEC_LINE_STEP_DEGREES
  ) {
    let previous: SkyPosition | null = null;

    for (let ra = 0; ra <= 24; ra += RA_STEP_HOURS) {
      const point = toHorizontal(rotation, time, ra % 24, dec);

      if (previous) segments.push({ from: previous, to: point });
      previous = point;
    }
  }

  return segments;
}
