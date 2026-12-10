import * as Astronomy from "astronomy-engine";

import { getHorizonAltitude } from "@/lib/horizon";
import {
  getMoonConditions,
  getSunConditions,
  type WeatherInput,
} from "@/lib/observingConditions";
import type { HorizonProfile, ObserverLocation } from "@/types/astronomy";

/**
 * Astronomical event calendar.
 *
 * Meteor showers come from a small static catalog of major annual showers.
 * Eclipses, oppositions, conjunctions, and elongations are computed with
 * astronomy-engine for the observer's location and the requested date range.
 * Visibility is always local: an event that happens while the target is below
 * the horizon is reported as not visible here, not as a worldwide event.
 */

export type EventKind =
  | "meteor-shower"
  | "lunar-eclipse"
  | "solar-eclipse"
  | "opposition"
  | "conjunction"
  | "elongation";

export type EventRating =
  | "excellent"
  | "good"
  | "fair"
  | "poor"
  | "not-visible";

export interface EventVisibility {
  rating: EventRating;
  visible: boolean;
  summary: string;
  altitude: number | null;
  moonIllumination: number | null;
  moonSeparation: number | null;
  cloudCover: number | null;
}

export interface AstronomyEvent {
  id: string;
  kind: EventKind;
  title: string;
  time: Date;
  description: string;
  facts: string[];
  safety: string | null;
  visibility: EventVisibility;
  /** Meteor radiant, when the event has one. */
  radiant: {
    ra: number;
    dec: number;
    altitude: number;
    azimuth: number;
  } | null;
  /** Catalog object to open in the 3D sky, when applicable. */
  skyTargetId: string | null;
}

export interface MeteorShower {
  id: string;
  name: string;
  peakMonth: number;
  peakDay: number;
  /** Idealized zenithal hourly rate. */
  zhr: number;
  /** J2000 right ascension in sidereal hours. */
  radiantRa: number;
  /** J2000 declination in degrees. */
  radiantDec: number;
  parent: string;
  active: string;
}

export const METEOR_SHOWERS: MeteorShower[] = [
  {
    id: "quadrantids",
    name: "Quadrantids",
    peakMonth: 1,
    peakDay: 3,
    zhr: 110,
    radiantRa: 15.3,
    radiantDec: 49,
    parent: "2003 EH1",
    active: "Dec 28 – Jan 12",
  },
  {
    id: "lyrids",
    name: "Lyrids",
    peakMonth: 4,
    peakDay: 22,
    zhr: 18,
    radiantRa: 18.1,
    radiantDec: 34,
    parent: "Comet Thatcher",
    active: "Apr 16 – Apr 25",
  },
  {
    id: "eta-aquariids",
    name: "Eta Aquariids",
    peakMonth: 5,
    peakDay: 6,
    zhr: 50,
    radiantRa: 22.5,
    radiantDec: -1,
    parent: "Comet Halley",
    active: "Apr 19 – May 28",
  },
  {
    id: "delta-aquariids",
    name: "Delta Aquariids",
    peakMonth: 7,
    peakDay: 30,
    zhr: 25,
    radiantRa: 22.7,
    radiantDec: -16,
    parent: "96P/Machholz",
    active: "Jul 12 – Aug 23",
  },
  {
    id: "perseids",
    name: "Perseids",
    peakMonth: 8,
    peakDay: 12,
    zhr: 100,
    radiantRa: 3.1,
    radiantDec: 58,
    parent: "Comet Swift–Tuttle",
    active: "Jul 17 – Aug 24",
  },
  {
    id: "orionids",
    name: "Orionids",
    peakMonth: 10,
    peakDay: 21,
    zhr: 20,
    radiantRa: 6.3,
    radiantDec: 16,
    parent: "Comet Halley",
    active: "Oct 2 – Nov 7",
  },
  {
    id: "southern-taurids",
    name: "Southern Taurids",
    peakMonth: 11,
    peakDay: 5,
    zhr: 5,
    radiantRa: 3.5,
    radiantDec: 15,
    parent: "Comet Encke",
    active: "Sep 10 – Nov 20",
  },
  {
    id: "northern-taurids",
    name: "Northern Taurids",
    peakMonth: 11,
    peakDay: 12,
    zhr: 5,
    radiantRa: 3.9,
    radiantDec: 22,
    parent: "Comet Encke",
    active: "Oct 20 – Dec 10",
  },
  {
    id: "leonids",
    name: "Leonids",
    peakMonth: 11,
    peakDay: 17,
    zhr: 15,
    radiantRa: 10.2,
    radiantDec: 22,
    parent: "Comet Tempel–Tuttle",
    active: "Nov 6 – Nov 30",
  },
  {
    id: "geminids",
    name: "Geminids",
    peakMonth: 12,
    peakDay: 14,
    zhr: 150,
    radiantRa: 7.5,
    radiantDec: 32,
    parent: "3200 Phaethon",
    active: "Dec 4 – Dec 17",
  },
  {
    id: "ursids",
    name: "Ursids",
    peakMonth: 12,
    peakDay: 22,
    zhr: 10,
    radiantRa: 14.3,
    radiantDec: 76,
    parent: "8P/Tuttle",
    active: "Dec 17 – Dec 26",
  },
];

const OUTER_PLANETS: { body: Astronomy.Body; name: string; id: string }[] = [
  { body: Astronomy.Body.Mars, name: "Mars", id: "mars" },
  { body: Astronomy.Body.Jupiter, name: "Jupiter", id: "jupiter" },
  { body: Astronomy.Body.Saturn, name: "Saturn", id: "saturn" },
];

const INNER_PLANETS: { body: Astronomy.Body; name: string; id: string }[] = [
  { body: Astronomy.Body.Mercury, name: "Mercury", id: "mercury" },
  { body: Astronomy.Body.Venus, name: "Venus", id: "venus" },
];

const CONJUNCTION_PLANETS: { body: Astronomy.Body; name: string; id: string }[] =
  [
    { body: Astronomy.Body.Mercury, name: "Mercury", id: "mercury" },
    { body: Astronomy.Body.Venus, name: "Venus", id: "venus" },
    { body: Astronomy.Body.Mars, name: "Mars", id: "mars" },
    { body: Astronomy.Body.Jupiter, name: "Jupiter", id: "jupiter" },
    { body: Astronomy.Body.Saturn, name: "Saturn", id: "saturn" },
  ];

const SOLAR_SAFETY =
  "Never look at the Sun without a certified solar filter. Unfiltered sunlight can cause permanent eye damage, and ordinary sunglasses or stacked filters are not safe.";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function observerFor(location: ObserverLocation): Astronomy.Observer {
  return new Astronomy.Observer(
    location.latitude,
    location.longitude,
    location.elevation ?? 0,
  );
}

/** Angular separation in degrees between two J2000 equatorial positions. */
export function separationDegrees(
  ra1: number,
  dec1: number,
  ra2: number,
  dec2: number,
): number {
  const toRad = Math.PI / 180;
  const cosSeparation =
    Math.sin(dec1 * toRad) * Math.sin(dec2 * toRad) +
    Math.cos(dec1 * toRad) *
      Math.cos(dec2 * toRad) *
      Math.cos((ra1 - ra2) * 15 * toRad);

  return (Math.acos(clamp(cosSeparation, -1, 1)) * 180) / Math.PI;
}

function horizonFor(
  time: Date,
  location: ObserverLocation,
  ra: number,
  dec: number,
): Astronomy.HorizontalCoordinates {
  return Astronomy.Horizon(time, observerFor(location), ra, dec);
}

/** Altitude above the user's measured horizon, or the geometric altitude. */
function clearAltitude(
  altitude: number,
  azimuth: number,
  horizon?: HorizonProfile,
): number {
  if (!horizon || horizon.points.length === 0) return altitude;

  return altitude - getHorizonAltitude(azimuth, horizon);
}

function moonAt(time: Date, location: ObserverLocation) {
  const observer = observerFor(location);
  const equator = Astronomy.Equator(
    Astronomy.Body.Moon,
    time,
    observer,
    false,
    true,
  );
  const conditions = getMoonConditions(location, time);

  return {
    ra: equator.ra,
    dec: equator.dec,
    illumination: conditions.illumination,
    altitude: conditions.altitude,
    azimuth: conditions.azimuth,
  };
}

function rateNightSky(
  altitude: number,
  moonIllumination: number,
  moonSeparation: number,
  cloudCover: number | null,
): { rating: EventRating; visible: boolean; score: number } {
  if (altitude <= 0) {
    return { rating: "not-visible", visible: false, score: 0 };
  }

  const altitudeFactor = clamp(altitude / 45, 0, 1);
  const separationFactor = clamp(moonSeparation / 90, 0, 1);
  const moonFactor = 1 - 0.75 * moonIllumination * (1 - separationFactor);
  const cloudFactor = 1 - 0.85 * ((cloudCover ?? 0) / 100);
  const score = altitudeFactor * moonFactor * cloudFactor;

  const rating: EventRating =
    score >= 0.75
      ? "excellent"
      : score >= 0.55
        ? "good"
        : score >= 0.35
          ? "fair"
          : "poor";

  return { rating, visible: true, score };
}

export function ratePointEvent(
  altitude: number,
  cloudCover: number | null,
  sunAltitude: number | null = null,
): { rating: EventRating; visible: boolean } {
  if (altitude <= 0) {
    return { rating: "not-visible", visible: false };
  }

  // The target is above the horizon, but a bright sky makes the event
  // unobservable at that exact moment even though the geometry is favourable.
  if (sunAltitude !== null && sunAltitude > -6) {
    return { rating: "poor", visible: true };
  }

  const score =
    clamp(altitude / 40, 0, 1) * (1 - 0.85 * ((cloudCover ?? 0) / 100));

  return {
    rating:
      score >= 0.75
        ? "excellent"
        : score >= 0.55
          ? "good"
          : score >= 0.35
            ? "fair"
            : "poor",
    visible: true,
  };
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function evaluateMeteorShower(
  shower: MeteorShower,
  year: number,
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
  weatherAt?: (time: Date) => WeatherInput | null | undefined,
): AstronomyEvent {
  const peak = new Date(year, shower.peakMonth - 1, shower.peakDay, 22, 0, 0, 0);

  let best:
    | {
        time: Date;
        altitude: number;
        azimuth: number;
        illumination: number;
        separation: number;
        cloudCover: number | null;
        score: number;
      }
    | null = null;

  for (let offset = -3; offset <= 9; offset += 1) {
    const time = new Date(peak.getTime() + offset * 3_600_000);
    const sun = getSunConditions(location, time);
    if (sun.altitude > -12) continue;

    const radiant = horizonFor(
      time,
      location,
      shower.radiantRa,
      shower.radiantDec,
    );
    const clear = clearAltitude(radiant.altitude, radiant.azimuth, horizon);
    if (clear <= 0) continue;

    const moon = moonAt(time, location);
    const separation = separationDegrees(
      shower.radiantRa,
      shower.radiantDec,
      moon.ra,
      moon.dec,
    );
    const cloudCover = weatherAt?.(time)?.cloudCover ?? null;
    const { score } = rateNightSky(
      clear,
      moon.illumination,
      separation,
      cloudCover,
    );

    if (!best || score > best.score) {
      best = {
        time,
        altitude: clear,
        azimuth: radiant.azimuth,
        illumination: moon.illumination,
        separation,
        cloudCover,
        score,
      };
    }
  }

  const time = best?.time ?? peak;
  const altitude = best?.altitude ?? 0;
  const illumination = best?.illumination ?? 0;
  const separation = best?.separation ?? 0;
  const cloudCover = best?.cloudCover ?? null;
  const { rating, visible } = best
    ? rateNightSky(altitude, illumination, separation, cloudCover)
    : { rating: "not-visible" as EventRating, visible: false };

  const summary = visible
    ? `Radiant ${altitude.toFixed(0)}° up at ${formatTime(time)}; Moon ${(illumination * 100).toFixed(0)}% and ${separation.toFixed(0)}° away${cloudCover === null ? "" : `; ${cloudCover.toFixed(0)}% cloud`}.`
    : "The radiant does not rise while the sky is dark at your location on the peak night.";

  return {
    id: `meteor-${shower.id}-${year}`,
    kind: "meteor-shower",
    title: `${shower.name} peak`,
    time,
    description: `${shower.name} peak around ${formatDate(peak)}. ${shower.active} activity, with an idealized ZHR of ${shower.zhr}. ZHR is not a local count: actual rates depend on the radiant altitude, moonlight, weather, and light pollution.`,
    facts: [
      `ZHR ${shower.zhr} (idealized)`,
      `Radiant RA ${shower.radiantRa}h · Dec ${shower.radiantDec}°`,
      `Parent body ${shower.parent}`,
    ],
    safety: null,
    visibility: {
      rating,
      visible,
      summary,
      altitude: best?.altitude ?? null,
      moonIllumination: illumination,
      moonSeparation: separation,
      cloudCover,
    },
    radiant: best
      ? {
          ra: shower.radiantRa,
          dec: shower.radiantDec,
          altitude: best.altitude,
          azimuth: best.azimuth,
        }
      : null,
    skyTargetId: null,
  };
}

function findLunarEclipses(
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
  from: Date,
  end: Date,
  weatherAt?: (time: Date) => WeatherInput | null | undefined,
): AstronomyEvent[] {
  const events: AstronomyEvent[] = [];
  let current: Astronomy.LunarEclipseInfo;

  try {
    current = Astronomy.SearchLunarEclipse(from);
  } catch {
    return events;
  }

  for (let guard = 0; guard < 12; guard += 1) {
    const time = current.peak.date;
    if (time > end) break;

    const moon = moonAt(time, location);
    const altitude = clearAltitude(moon.altitude, moon.azimuth, horizon);
    const halfPenumbraMs = current.sd_penum * 60_000;
    const beginMoon = moonAt(
      new Date(time.getTime() - halfPenumbraMs),
      location,
    );
    const endMoon = moonAt(
      new Date(time.getTime() + halfPenumbraMs),
      location,
    );
    const beginAltitude = clearAltitude(
      beginMoon.altitude,
      beginMoon.azimuth,
      horizon,
    );
    const endAltitude = clearAltitude(
      endMoon.altitude,
      endMoon.azimuth,
      horizon,
    );
    const bestAltitude = Math.max(altitude, beginAltitude, endAltitude);
    const cloudCover = weatherAt?.(time)?.cloudCover ?? null;
    const { rating } = ratePointEvent(bestAltitude, cloudCover);
    const visible = bestAltitude > 0;
    const risesDuring = beginAltitude <= 0 && endAltitude > 0;
    const setsDuring = beginAltitude > 0 && endAltitude <= 0;
    const durationMinutes = Math.round(current.sd_penum * 2);
    const totalityMinutes = Math.round(current.sd_total * 2);
    const kindLabel =
      current.kind === "total"
        ? "Total lunar eclipse"
        : current.kind === "partial"
          ? "Partial lunar eclipse"
          : "Penumbral lunar eclipse";

    events.push({
      id: `lunar-eclipse-${time.toISOString().slice(0, 10)}`,
      kind: "lunar-eclipse",
      title: kindLabel,
      time,
      description: `${kindLabel} peaking at ${formatTime(time)}. ${!visible ? "The Moon is below your horizon for the whole eclipse." : risesDuring ? "The Moon rises during the eclipse." : setsDuring ? "The Moon sets during the eclipse." : `The Moon is ${altitude.toFixed(0)}° above your horizon at peak.`}`,
      facts: [
        `Peak ${formatDate(time)} ${formatTime(time)}`,
        `Penumbral phase ${durationMinutes} min`,
        totalityMinutes > 0 ? `Totality ${totalityMinutes} min` : "No totality",
        `Obscuration ${(current.obscuration * 100).toFixed(0)}%`,
      ],
      safety: null,
      visibility: {
        rating,
        visible,
        summary: !visible
          ? "The Moon stays below your horizon for this eclipse, so it is not visible from your location."
          : risesDuring
            ? `The Moon rises during the eclipse; the visible part starts at moonrise${cloudCover === null ? "" : ` with ${cloudCover.toFixed(0)}% cloud`}.`
            : setsDuring
              ? `The Moon sets during the eclipse; the visible part ends at moonset${cloudCover === null ? "" : ` with ${cloudCover.toFixed(0)}% cloud`}.`
              : `Moon ${altitude.toFixed(0)}° up at peak${cloudCover === null ? "" : `; ${cloudCover.toFixed(0)}% cloud`}.`,
        altitude,
        moonIllumination: moon.illumination,
        moonSeparation: null,
        cloudCover,
      },
      radiant: null,
      skyTargetId: "moon",
    });

    current = Astronomy.NextLunarEclipse(current.peak);
  }

  return events;
}

function sunClearAltitude(
  time: Date,
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
): number {
  const equator = Astronomy.Equator(
    Astronomy.Body.Sun,
    time,
    observerFor(location),
    false,
    true,
  );
  const position = horizonFor(time, location, equator.ra, equator.dec);

  return clearAltitude(position.altitude, position.azimuth, horizon);
}

function findLocalSolarEclipses(
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
  from: Date,
  end: Date,
  weatherAt?: (time: Date) => WeatherInput | null | undefined,
): AstronomyEvent[] {
  const events: AstronomyEvent[] = [];
  const observer = observerFor(location);
  let current: Astronomy.LocalSolarEclipseInfo;

  try {
    current = Astronomy.SearchLocalSolarEclipse(from, observer);
  } catch {
    return events;
  }

  for (let guard = 0; guard < 6; guard += 1) {
    const time = current.peak.time.date;
    if (time > end) break;

    const altitude = sunClearAltitude(time, location, horizon);
    const beginAltitude = sunClearAltitude(
      current.partial_begin.time.date,
      location,
      horizon,
    );
    const endAltitude = sunClearAltitude(
      current.partial_end.time.date,
      location,
      horizon,
    );
    const bestAltitude = Math.max(altitude, beginAltitude, endAltitude);
    const cloudCover = weatherAt?.(time)?.cloudCover ?? null;
    const { rating } = ratePointEvent(bestAltitude, cloudCover);
    const visible = bestAltitude > 0;
    const risesDuring = beginAltitude <= 0 && endAltitude > 0;
    const setsDuring = beginAltitude > 0 && endAltitude <= 0;
    const kindLabel =
      current.kind === "total"
        ? "Total solar eclipse"
        : current.kind === "annular"
          ? "Annular solar eclipse"
          : "Partial solar eclipse";

    events.push({
      id: `solar-eclipse-${time.toISOString().slice(0, 10)}`,
      kind: "solar-eclipse",
      title: kindLabel,
      time,
      description: `${kindLabel} with maximum at ${formatTime(time)}. ${!visible ? "The Sun is below your horizon for the whole eclipse." : risesDuring ? "The Sun rises during the eclipse." : setsDuring ? "The Sun sets during the eclipse." : `The Sun is ${altitude.toFixed(0)}° above your horizon at maximum.`}`,
      facts: [
        `Maximum ${formatDate(time)} ${formatTime(time)}`,
        `Obscuration ${(current.obscuration * 100).toFixed(0)}%`,
        `Partial phase begins ${formatTime(current.partial_begin.time.date)}`,
        `Partial phase ends ${formatTime(current.partial_end.time.date)}`,
      ],
      safety: SOLAR_SAFETY,
      visibility: {
        rating,
        visible,
        summary: !visible
          ? "The Sun stays below your horizon for this eclipse, so it is not visible from your location."
          : risesDuring
            ? `The Sun rises during the eclipse; the partial phase is visible from sunrise. Use a certified solar filter.${cloudCover === null ? "" : ` ${cloudCover.toFixed(0)}% cloud.`}`
            : setsDuring
              ? `The Sun sets during the eclipse; the partial phase is visible until sunset. Use a certified solar filter.${cloudCover === null ? "" : ` ${cloudCover.toFixed(0)}% cloud.`}`
              : `Sun ${altitude.toFixed(0)}° up at maximum${cloudCover === null ? "" : `; ${cloudCover.toFixed(0)}% cloud`}. Use a certified solar filter.`,
        altitude,
        moonIllumination: null,
        moonSeparation: null,
        cloudCover,
      },
      radiant: null,
      skyTargetId: "sun",
    });

    current = Astronomy.NextLocalSolarEclipse(current.peak.time, observer);
  }

  return events;
}

function findOppositions(
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
  from: Date,
  end: Date,
  weatherAt?: (time: Date) => WeatherInput | null | undefined,
): AstronomyEvent[] {
  const events: AstronomyEvent[] = [];

  for (const planet of OUTER_PLANETS) {
    let time = Astronomy.SearchRelativeLongitude(planet.body, 0, from);

    for (let guard = 0; guard < 3; guard += 1) {
      if (time.date > end) break;

      const eventTime = time.date;
      const equator = Astronomy.Equator(
        planet.body,
        eventTime,
        observerFor(location),
        false,
        true,
      );
      const position = horizonFor(
        eventTime,
        location,
        equator.ra,
        equator.dec,
      );
      const altitude = clearAltitude(
        position.altitude,
        position.azimuth,
        horizon,
      );
      const cloudCover = weatherAt?.(eventTime)?.cloudCover ?? null;
      const sunAltitude = getSunConditions(location, eventTime).altitude;
      const { rating, visible } = ratePointEvent(
        altitude,
        cloudCover,
        sunAltitude,
      );
      const sunNote =
        sunAltitude > -6
          ? " The Sun is above civil twilight at the event time, so observe after dark."
          : "";

      events.push({
        id: `opposition-${planet.id}-${eventTime.toISOString().slice(0, 10)}`,
        kind: "opposition",
        title: `${planet.name} at opposition`,
        time: eventTime,
        description: `${planet.name} is opposite the Sun and at its closest and brightest for this apparition. It rises near sunset and is visible for most of the night.`,
        facts: [
          `Opposition ${formatDate(eventTime)} ${formatTime(eventTime)}`,
          `Altitude ${altitude.toFixed(0)}° at the event time`,
        ],
        safety: null,
        visibility: {
          rating,
          visible,
          summary: visible
            ? `${planet.name} is ${altitude.toFixed(0)}° up at the event time${cloudCover === null ? "" : `; ${cloudCover.toFixed(0)}% cloud`}.${sunNote}`
            : `${planet.name} is below your horizon at the exact event time; check the surrounding nights.`,
          altitude,
          moonIllumination: null,
          moonSeparation: null,
          cloudCover,
        },
        radiant: null,
        skyTargetId: planet.id,
      });

      time = Astronomy.SearchRelativeLongitude(
        planet.body,
        0,
        new Date(eventTime.getTime() + 20 * 86_400_000),
      );
    }
  }

  return events;
}

function planetVector(body: Astronomy.Body, time: Date): Astronomy.Vector {
  return Astronomy.GeoVector(body, time, true);
}

function pairSeparation(
  left: Astronomy.Body,
  right: Astronomy.Body,
  time: Date,
): number {
  return Astronomy.AngleBetween(
    planetVector(left, time),
    planetVector(right, time),
  );
}

function refineMinimum(
  left: Astronomy.Body,
  right: Astronomy.Body,
  lowMs: number,
  highMs: number,
): Date {
  let low = lowMs;
  let high = highMs;

  for (let iteration = 0; iteration < 40; iteration += 1) {
    const first = low + (high - low) / 3;
    const second = high - (high - low) / 3;

    if (
      pairSeparation(left, right, new Date(first)) <
      pairSeparation(left, right, new Date(second))
    ) {
      high = second;
    } else {
      low = first;
    }
  }

  return new Date((low + high) / 2);
}

function findConjunctions(
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
  from: Date,
  end: Date,
  weatherAt?: (time: Date) => WeatherInput | null | undefined,
): AstronomyEvent[] {
  const events: AstronomyEvent[] = [];
  const dayMs = 86_400_000;
  const threshold = 5;

  for (let leftIndex = 0; leftIndex < CONJUNCTION_PLANETS.length; leftIndex += 1) {
    for (
      let rightIndex = leftIndex + 1;
      rightIndex < CONJUNCTION_PLANETS.length;
      rightIndex += 1
    ) {
      const left = CONJUNCTION_PLANETS[leftIndex];
      const right = CONJUNCTION_PLANETS[rightIndex];

      let previous = pairSeparation(left.body, right.body, from);
      let previousPrevious = previous;

      for (
        let time = from.getTime() + dayMs;
        time <= end.getTime();
        time += dayMs
      ) {
        const current = pairSeparation(left.body, right.body, new Date(time));

        if (
          previous < previousPrevious &&
          previous < current &&
          previous < threshold
        ) {
          const eventTime = refineMinimum(
            left.body,
            right.body,
            time - 2 * dayMs,
            time,
          );
          const separation = pairSeparation(left.body, right.body, eventTime);
          const leftEq = Astronomy.Equator(
            left.body,
            eventTime,
            observerFor(location),
            false,
            true,
          );
          const rightEq = Astronomy.Equator(
            right.body,
            eventTime,
            observerFor(location),
            false,
            true,
          );
          const leftHorizon = horizonFor(
            eventTime,
            location,
            leftEq.ra,
            leftEq.dec,
          );
          const rightHorizon = horizonFor(
            eventTime,
            location,
            rightEq.ra,
            rightEq.dec,
          );
          const leftAltitude = clearAltitude(
            leftHorizon.altitude,
            leftHorizon.azimuth,
            horizon,
          );
          const rightAltitude = clearAltitude(
            rightHorizon.altitude,
            rightHorizon.azimuth,
            horizon,
          );
          const altitude = Math.min(leftAltitude, rightAltitude);
          const cloudCover = weatherAt?.(eventTime)?.cloudCover ?? null;
          const sunAltitude = getSunConditions(location, eventTime).altitude;
          const { rating, visible } = ratePointEvent(
            altitude,
            cloudCover,
            sunAltitude,
          );
          const sunNote =
            sunAltitude > -6
              ? " The Sun is above civil twilight at the event time, so observe after dark."
              : "";

          events.push({
            id: `conjunction-${left.id}-${right.id}-${eventTime.toISOString().slice(0, 10)}`,
            kind: "conjunction",
            title: `${left.name}–${right.name} conjunction`,
            time: eventTime,
            description: `${left.name} and ${right.name} appear ${separation.toFixed(1)}° apart in the sky. A separation under about 5° fits both in a typical low-power field.`,
            facts: [
              `Separation ${separation.toFixed(1)}°`,
              `${left.name} ${leftAltitude.toFixed(0)}° · ${right.name} ${rightAltitude.toFixed(0)}° at the event time`,
            ],
            safety: null,
            visibility: {
              rating,
              visible,
              summary: visible
                ? `Both planets are above your horizon at the event time${cloudCover === null ? "" : `; ${cloudCover.toFixed(0)}% cloud`}.${sunNote}`
                : "At least one planet is below your horizon at the exact event time; check the surrounding evenings.",
              altitude,
              moonIllumination: null,
              moonSeparation: null,
              cloudCover,
            },
            radiant: null,
            skyTargetId: left.id,
          });
        }

        previousPrevious = previous;
        previous = current;
      }
    }
  }

  return events;
}

function findMaxElongations(
  location: ObserverLocation,
  horizon: HorizonProfile | undefined,
  from: Date,
  end: Date,
  weatherAt?: (time: Date) => WeatherInput | null | undefined,
): AstronomyEvent[] {
  const events: AstronomyEvent[] = [];

  for (const planet of INNER_PLANETS) {
    let event = Astronomy.SearchMaxElongation(planet.body, from);

    for (let guard = 0; guard < 4; guard += 1) {
      const eventTime = event.time.date;
      if (eventTime > end) break;

      const equator = Astronomy.Equator(
        planet.body,
        eventTime,
        observerFor(location),
        false,
        true,
      );
      const position = horizonFor(
        eventTime,
        location,
        equator.ra,
        equator.dec,
      );
      const altitude = clearAltitude(
        position.altitude,
        position.azimuth,
        horizon,
      );
      const cloudCover = weatherAt?.(eventTime)?.cloudCover ?? null;
      const sunAltitude = getSunConditions(location, eventTime).altitude;
      const { rating, visible } = ratePointEvent(
        altitude,
        cloudCover,
        sunAltitude,
      );
      const sunNote =
        sunAltitude > -6
          ? " The Sun is above civil twilight at the event time, so observe after dark."
          : "";

      events.push({
        id: `elongation-${planet.id}-${eventTime.toISOString().slice(0, 10)}`,
        kind: "elongation",
        title: `${planet.name} at greatest elongation`,
        time: eventTime,
        description: `${planet.name} reaches its greatest angular separation from the Sun (${event.elongation.toFixed(0)}°) and is best placed for ${event.visibility} viewing.`,
        facts: [
          `Elongation ${event.elongation.toFixed(0)}°`,
          `Visible in the ${event.visibility} sky`,
          `Altitude ${altitude.toFixed(0)}° at the event time`,
        ],
        safety: null,
        visibility: {
          rating,
          visible,
          summary: visible
            ? `${planet.name} is ${altitude.toFixed(0)}° up at the event time${cloudCover === null ? "" : `; ${cloudCover.toFixed(0)}% cloud`}.${sunNote}`
            : `${planet.name} is below your horizon at the exact event time; look near the relevant twilight.`,
          altitude,
          moonIllumination: null,
          moonSeparation: null,
          cloudCover,
        },
        radiant: null,
        skyTargetId: planet.id,
      });

      event = Astronomy.SearchMaxElongation(
        planet.body,
        new Date(eventTime.getTime() + 20 * 86_400_000),
      );
    }
  }

  return events;
}

export interface EventCalendarOptions {
  /** How many months ahead to search. */
  months?: number;
  /** Measured horizon profile; events below it are not counted as visible. */
  horizon?: HorizonProfile;
  /** Hourly weather lookup, typically the Open-Meteo forecast. */
  weatherAt?: (time: Date) => WeatherInput | null | undefined;
}

/**
 * Build the event calendar for one location.
 *
 * Meteor showers are evaluated for each year in the range; eclipses and
 * planetary events are computed directly. Everything is sorted by time.
 */
export function buildEventCalendar(
  location: ObserverLocation,
  from: Date,
  options: EventCalendarOptions = {},
): AstronomyEvent[] {
  const months = clamp(options.months ?? 12, 1, 36);
  const end = new Date(from.getTime() + months * 30.44 * 86_400_000);
  const events: AstronomyEvent[] = [];

  for (
    let year = from.getFullYear();
    year <= end.getFullYear();
    year += 1
  ) {
    for (const shower of METEOR_SHOWERS) {
      const event = evaluateMeteorShower(
        shower,
        year,
        location,
        options.horizon,
        options.weatherAt,
      );

      if (event.time >= from && event.time <= end) {
        events.push(event);
      }
    }
  }

  events.push(
    ...findLunarEclipses(
      location,
      options.horizon,
      from,
      end,
      options.weatherAt,
    ),
  );
  events.push(
    ...findLocalSolarEclipses(
      location,
      options.horizon,
      from,
      end,
      options.weatherAt,
    ),
  );
  events.push(
    ...findOppositions(
      location,
      options.horizon,
      from,
      end,
      options.weatherAt,
    ),
  );
  events.push(
    ...findConjunctions(
      location,
      options.horizon,
      from,
      end,
      options.weatherAt,
    ),
  );
  events.push(
    ...findMaxElongations(
      location,
      options.horizon,
      from,
      end,
      options.weatherAt,
    ),
  );

  return events.sort((left, right) => left.time.getTime() - right.time.getTime());
}
