import {
  ecfToLookAngles,
  eciToEcf,
  gstime,
  jday,
  propagate,
  sunPos,
  twoline2satrec,
  type SatRec,
} from "satellite.js";

import { getSunConditions } from "@/lib/observingConditions";
import type { ObserverLocation } from "@/types/astronomy";

/**
 * Satellite passes from real TLEs propagated with SGP4.
 *
 * The TLE is fetched from a public CORS-enabled mirror at runtime; pass times
 * are recomputed in the browser for the selected location. SGP4 accuracy
 * degrades as the element set ages, so the page shows the epoch and age and
 * never presents a pass as exact.
 */

export interface TrackedSatellite {
  noradId: number;
  name: string;
  category: string;
}

export const TRACKED_SATELLITES: TrackedSatellite[] = [
  { noradId: 25544, name: "ISS (ZARYA)", category: "Space station" },
  { noradId: 48274, name: "CSS (TIANHE)", category: "Space station" },
  { noradId: 20580, name: "Hubble Space Telescope", category: "Telescope" },
  { noradId: 33591, name: "NOAA 19", category: "Weather satellite" },
  { noradId: 25994, name: "Terra", category: "Earth observation" },
];

export const TLE_API_BASE = "https://tle.ivanstanojevic.me/api/tle";

const AU_KM = 149_597_870.7;
const EARTH_RADIUS_KM = 6378.137;
const DAY_MS = 86_400_000;

export interface TleRecord {
  noradId: number;
  name: string;
  line1: string;
  line2: string;
  epoch: Date;
  fetchedAt: Date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" && value !== null && !Array.isArray(value)
  );
}

/** Epoch from TLE columns 19–32 (two-digit year + fractional day of year). */
export function parseTleEpoch(line1: string): Date | null {
  if (line1.length < 32) return null;

  const twoDigitYear = Number(line1.slice(18, 20));
  const dayOfYear = Number(line1.slice(20, 32));

  if (
    !Number.isInteger(twoDigitYear) ||
    !Number.isFinite(dayOfYear) ||
    dayOfYear < 1 ||
    dayOfYear > 367
  ) {
    return null;
  }

  const year = twoDigitYear < 57 ? 2000 + twoDigitYear : 1900 + twoDigitYear;
  const epoch = new Date(
    Date.UTC(year, 0, 1) + (dayOfYear - 1) * DAY_MS,
  );

  return Number.isFinite(epoch.getTime()) ? epoch : null;
}

/** Validate the TLE mirror's JSON and keep only well-formed matching lines. */
export function parseTleRecord(
  raw: unknown,
  fetchedAt: Date = new Date(),
): TleRecord | null {
  if (!isRecord(raw)) return null;

  const line1 = raw.line1;
  const line2 = raw.line2;

  if (
    typeof line1 !== "string" ||
    typeof line2 !== "string" ||
    line1.length < 69 ||
    line2.length < 69 ||
    !line1.startsWith("1 ") ||
    !line2.startsWith("2 ")
  ) {
    return null;
  }

  const firstId = Number(line1.slice(2, 7).trim());
  const secondId = Number(line2.slice(2, 7).trim());

  if (
    !Number.isInteger(firstId) ||
    firstId <= 0 ||
    firstId !== secondId
  ) {
    return null;
  }

  const epoch = parseTleEpoch(line1);
  if (!epoch) return null;

  return {
    noradId: firstId,
    name:
      typeof raw.name === "string" && raw.name.trim().length > 0
        ? raw.name.trim()
        : `Satellite ${firstId}`,
    line1,
    line2,
    epoch,
    fetchedAt,
  };
}

export function createSatRec(record: TleRecord): SatRec | null {
  try {
    const satrec = twoline2satrec(record.line1, record.line2);

    return satrec.error === 0 ? satrec : null;
  } catch {
    return null;
  }
}

export function tleAgeDays(record: TleRecord, now: Date): number {
  return (now.getTime() - record.epoch.getTime()) / DAY_MS;
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

function degrees(radiansValue: number): number {
  return (radiansValue * 180) / Math.PI;
}

export interface SatelliteLook {
  altitude: number;
  azimuth: number;
  rangeKm: number;
  sunlit: boolean;
}

/** Cylindrical Earth-shadow test; ignores the penumbra. */
function isSunlit(
  position: { x: number; y: number; z: number },
  date: Date,
): boolean {
  const jd = jday(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
    date.getUTCSeconds(),
  );
  // satellite.js 6 returns the Sun vector as [x, y, z] in astronomical units.
  const sun = sunPos(jd).rsun;
  const sx = sun[0] * AU_KM;
  const sy = sun[1] * AU_KM;
  const sz = sun[2] * AU_KM;
  const sunLength = Math.sqrt(sx * sx + sy * sy + sz * sz);

  if (sunLength === 0) return true;

  const along = (position.x * sx + position.y * sy + position.z * sz) / sunLength;
  const perpendicularSquared =
    position.x * position.x +
    position.y * position.y +
    position.z * position.z -
    along * along;

  return !(
    along < 0 &&
    perpendicularSquared < EARTH_RADIUS_KM * EARTH_RADIUS_KM
  );
}

export function getSatelliteLook(
  satrec: SatRec,
  location: ObserverLocation,
  date: Date,
): SatelliteLook | null {
  const state = propagate(satrec, date);
  if (!state) return null;

  const gmst = gstime(date);
  const ecf = eciToEcf(state.position, gmst);
  const look = ecfToLookAngles(
    {
      longitude: radians(location.longitude),
      latitude: radians(location.latitude),
      height: (location.elevation ?? 0) / 1000,
    },
    ecf,
  );

  return {
    altitude: degrees(look.elevation),
    azimuth: ((degrees(look.azimuth) % 360) + 360) % 360,
    rangeKm: look.rangeSat,
    sunlit: isSunlit(state.position, date),
  };
}

export interface SatellitePass {
  id: string;
  satelliteName: string;
  noradId: number;
  start: Date;
  peak: Date;
  end: Date;
  maxElevation: number;
  startAzimuth: number;
  peakAzimuth: number;
  endAzimuth: number;
  durationSeconds: number;
  peakRangeKm: number;
  /** Satellite in sunlight and the observer's sky dark enough to see it. */
  visible: boolean;
  sunlit: boolean;
  observerSunAltitude: number;
}

export interface PredictPassesOptions {
  days?: number;
  /** Ignore passes whose peak stays below this elevation. */
  minElevation?: number;
  /** Sampling step; rise and set times are accurate to roughly this. */
  stepSeconds?: number;
  maxPasses?: number;
}

/**
 * Keep only passes that have not ended yet.
 *
 * A prediction window that starts at the beginning of the local day still
 * contains passes that finished hours ago. Those must never be labelled as the
 * next visible pass, so the page filters them out against the current clock.
 */
export function filterUpcomingPasses(
  passes: readonly SatellitePass[],
  now: Date,
): SatellitePass[] {
  const cutoff = now.getTime();

  if (!Number.isFinite(cutoff)) return [...passes];

  return passes.filter((pass) => pass.end.getTime() > cutoff);
}

/**
 * Predict passes over a window. Every candidate is sampled, then the peak is
 * refined with ten-second steps so the reported maximum elevation is not just
 * the best one-minute sample.
 */
export function predictPasses(
  record: TleRecord,
  location: ObserverLocation,
  from: Date,
  options: PredictPassesOptions = {},
): SatellitePass[] {
  const satrec = createSatRec(record);
  if (!satrec) return [];

  const days = Math.max(0.25, Math.min(7, options.days ?? 3));
  const minElevation = options.minElevation ?? 10;
  const stepMs = Math.max(10, options.stepSeconds ?? 60) * 1000;
  const endMs = from.getTime() + days * DAY_MS;
  const passes: SatellitePass[] = [];

  let active: {
    start: Date;
    startAzimuth: number;
    maxElevation: number;
    peak: Date;
    peakAzimuth: number;
    peakRangeKm: number;
    sunlit: boolean;
  } | null = null;
  let previous: SatelliteLook | null = null;

  for (let time = from.getTime(); time <= endMs; time += stepMs) {
    const date = new Date(time);
    const look = getSatelliteLook(satrec, location, date);

    if (!look) continue;

    if (!active && look.altitude > 0) {
      active = {
        start: date,
        startAzimuth: look.azimuth,
        maxElevation: look.altitude,
        peak: date,
        peakAzimuth: look.azimuth,
        peakRangeKm: look.rangeKm,
        sunlit: look.sunlit,
      };
    } else if (active) {
      if (look.altitude > active.maxElevation) {
        active.maxElevation = look.altitude;
        active.peak = date;
        active.peakAzimuth = look.azimuth;
        active.peakRangeKm = look.rangeKm;
        active.sunlit = look.sunlit;
      }

      if (look.altitude <= 0) {
        const refined = refinePeak(
          satrec,
          location,
          active.peak,
          stepMs,
        );

        if (refined) {
          active.maxElevation = refined.altitude;
          active.peak = refined.date;
          active.peakAzimuth = refined.azimuth;
          active.peakRangeKm = refined.rangeKm;
          active.sunlit = refined.sunlit;
        }

        const pass = finalizePass({
          record,
          location,
          active,
          end: date,
          endAzimuth: previous?.azimuth ?? look.azimuth,
          minElevation,
        });

        if (pass) passes.push(pass);
        active = null;

        if (options.maxPasses && passes.length >= options.maxPasses) break;
      }
    }

    previous = look;
  }

  // A pass that has not set by the window end has no reliable peak yet; it is
  // left for the next window rather than reported with an edge value.
  return passes.sort(
    (left, right) => left.start.getTime() - right.start.getTime(),
  );
}

function refinePeak(
  satrec: SatRec,
  location: ObserverLocation,
  peak: Date,
  windowMs: number,
): { date: Date; altitude: number; azimuth: number; rangeKm: number; sunlit: boolean } | null {
  let best: {
    date: Date;
    altitude: number;
    azimuth: number;
    rangeKm: number;
    sunlit: boolean;
  } | null = null;

  for (let offset = -windowMs; offset <= windowMs; offset += 10_000) {
    const date = new Date(peak.getTime() + offset);
    const look = getSatelliteLook(satrec, location, date);

    if (!look || look.altitude <= 0) continue;

    if (!best || look.altitude > best.altitude) {
      best = {
        date,
        altitude: look.altitude,
        azimuth: look.azimuth,
        rangeKm: look.rangeKm,
        sunlit: look.sunlit,
      };
    }
  }

  return best;
}

function finalizePass({
  record,
  location,
  active,
  end,
  endAzimuth,
  minElevation,
}: {
  record: TleRecord;
  location: ObserverLocation;
  active: {
    start: Date;
    startAzimuth: number;
    maxElevation: number;
    peak: Date;
    peakAzimuth: number;
    peakRangeKm: number;
    sunlit: boolean;
  };
  end: Date;
  endAzimuth: number;
  minElevation: number;
}): SatellitePass | null {
  if (active.maxElevation < minElevation) return null;

  const observerSunAltitude = getSunConditions(
    location,
    active.peak,
  ).altitude;
  const visible =
    active.sunlit && observerSunAltitude <= -6 && active.maxElevation >= 10;

  return {
    id: `${record.noradId}-${active.start.toISOString()}`,
    satelliteName: record.name,
    noradId: record.noradId,
    start: active.start,
    peak: active.peak,
    end,
    maxElevation: active.maxElevation,
    startAzimuth: active.startAzimuth,
    peakAzimuth: active.peakAzimuth,
    endAzimuth,
    durationSeconds: Math.max(
      0,
      Math.round((end.getTime() - active.start.getTime()) / 1000),
    ),
    peakRangeKm: active.peakRangeKm,
    visible,
    sunlit: active.sunlit,
    observerSunAltitude,
  };
}

export async function fetchTle(
  noradId: number,
  signal?: AbortSignal,
): Promise<TleRecord> {
  const response = await fetch(`${TLE_API_BASE}/${noradId}`, { signal });

  if (!response.ok) {
    throw new Error(`TLE request failed (${response.status}).`);
  }

  const record = parseTleRecord(await response.json());

  if (!record) {
    throw new Error("The TLE response was not a valid element set.");
  }

  return record;
}
