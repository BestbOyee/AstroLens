import * as Astronomy from "astronomy-engine";

import { getMagnification, getTrueFieldOfViewDegrees } from "@/data/telescopes";
import { ratePointEvent, type EventRating } from "@/lib/astronomyEvents";
import type { ObservingGear } from "@/lib/equipmentGear";
import { getHorizonAltitude } from "@/lib/horizon";
import { getMoonConditions, getSunConditions } from "@/lib/observingConditions";
import type {
  Eyepiece,
  HorizonProfile,
  ObserverLocation,
  Telescope,
} from "@/types/astronomy";

/**
 * Planetary observation mode.
 *
 * Everything here is computed from astronomy-engine for the selected location:
 * apparent angular diameter from the physical radius and the current
 * geocentric distance, phase from the illumination geometry, and rise, transit,
 * and set from the same observer. Equipment advice uses the representative
 * telescope and eyepiece profiles, never product-specific claims.
 */

export interface PlanetDefinition {
  /** Catalog id, also used by `/sky/3d?target=`. */
  id: string;
  body: Astronomy.Body;
  name: string;
  /** Equatorial radius in kilometres (IAU mean values). */
  radiusKm: number;
  description: string;
}

export const PLANETS: PlanetDefinition[] = [
  {
    id: "mercury",
    body: Astronomy.Body.Mercury,
    name: "Mercury",
    radiusKm: 2439.7,
    description:
      "The smallest planet and the fastest, never far from the Sun. Its phase changes quickly and it is best caught in twilight.",
  },
  {
    id: "venus",
    body: Astronomy.Body.Venus,
    name: "Venus",
    radiusKm: 6051.8,
    description:
      "A cloud-covered world that shows phases like the Moon and is brightest as a crescent near inferior conjunction.",
  },
  {
    id: "mars",
    body: Astronomy.Body.Mars,
    name: "Mars",
    radiusKm: 3389.5,
    description:
      "A small disc that grows substantially around opposition, when surface markings and polar caps become visible.",
  },
  {
    id: "jupiter",
    body: Astronomy.Body.Jupiter,
    name: "Jupiter",
    radiusKm: 69911,
    description:
      "The largest planet, with cloud belts and the four Galilean moons visible in almost any telescope.",
  },
  {
    id: "saturn",
    body: Astronomy.Body.Saturn,
    name: "Saturn",
    radiusKm: 58232,
    description:
      "Its ring system dominates the view; the ring tilt changes slowly over the planet's 29-year orbit.",
  },
  {
    id: "uranus",
    body: Astronomy.Body.Uranus,
    name: "Uranus",
    radiusKm: 25559,
    description:
      "A tipped ice giant with an almost featureless disc; its 98° axial tilt gives it seasons unlike any other planet's.",
  },
  {
    id: "neptune",
    body: Astronomy.Body.Neptune,
    name: "Neptune",
    radiusKm: 24764,
    description:
      "A distant ice giant with a small blue disc and the fastest winds measured in the solar system.",
  },
];

/**
 * Phase and size summary shared by the sky views for a phase-lit body.
 */
export interface SkyDiscSummary {
  angularDiameterArcsec: number;
  phaseFraction: number;
  phaseName: string;
  litSide: "left" | "right";
}

/**
 * Light-weight phase and size summary for the sky views. It deliberately skips
 * rise/set and weather searches so scene rebuilds stay cheap.
 */
export function getPlanetDiscSummary(
  planetId: string,
  date: Date,
): SkyDiscSummary | null {
  const planet = PLANETS.find((entry) => entry.id === planetId);
  if (!planet) return null;

  const illumination = Astronomy.Illumination(planet.body, date);
  const elongation = Astronomy.Elongation(planet.body, date);

  return {
    angularDiameterArcsec: getAngularDiameterArcsec(
      planet.radiusKm,
      illumination.geo_dist,
    ),
    phaseFraction: illumination.phase_fraction,
    phaseName: getPhaseName(
      illumination.phase_fraction,
      elongation.visibility,
    ),
    litSide: elongation.visibility === "morning" ? "left" : "right",
  };
}

/** Mean lunar radius in kilometres (IAU). */
const MOON_RADIUS_KM = 1737.4;

/**
 * The Moon's real phase and apparent size for the sky views. The illuminated
 * fraction and phase name come from the same lunar conditions as the report,
 * and the diameter from the geocentric distance. The lit limb is a drawn
 * convention for a northern, non-mirrored view: waxing (phase angle < 180°)
 * is lit on the right, waning on the left.
 */
export function getMoonDiscSummary(
  location: ObserverLocation,
  date: Date,
): SkyDiscSummary {
  const moon = getMoonConditions(location, date);
  const illumination = Astronomy.Illumination(Astronomy.Body.Moon, date);

  return {
    angularDiameterArcsec: getAngularDiameterArcsec(
      MOON_RADIUS_KM,
      illumination.geo_dist,
    ),
    phaseFraction: moon.illumination,
    phaseName: moon.phase,
    litSide: moon.phaseAngleDegrees < 180 ? "right" : "left",
  };
}

export interface PlanetaryEventSummary {
  title: string;
  time: Date;
}

/** Next opposition (outer planets) or greatest elongation (inner planets). */
export function getNextPlanetaryEvent(
  planetId: string,
  from: Date,
): PlanetaryEventSummary | null {
  const planet = PLANETS.find((entry) => entry.id === planetId);
  if (!planet) return null;

  try {
    if (planet.id === "mercury" || planet.id === "venus") {
      const event = Astronomy.SearchMaxElongation(planet.body, from);

      return {
        title: `${planet.name} at greatest elongation`,
        time: event.time.date,
      };
    }

    const time = Astronomy.SearchRelativeLongitude(planet.body, 0, from);

    return { title: `${planet.name} at opposition`, time: time.date };
  } catch {
    return null;
  }
}

const AU_KM = 149_597_870.7;
const ARCSEC_PER_RADIAN = 206_264.8;

export interface PlanetSnapshot {
  id: string;
  name: string;
  description: string;
  time: Date;
  altitude: number;
  azimuth: number;
  /** Altitude above the measured horizon, or the geometric altitude. */
  clearAltitude: number;
  aboveHorizon: boolean;
  distanceAu: number;
  angularDiameterArcsec: number;
  magnitude: number;
  phaseFraction: number;
  phaseAngleDegrees: number;
  phaseName: string;
  /** Saturn ring tilt in degrees, otherwise null. */
  ringTilt: number | null;
  elongationDegrees: number;
  elongationVisibility: string;
  rise: Date | null;
  transit: Date | null;
  set: Date | null;
  transitAltitude: number | null;
  sunAltitude: number;
  moonIllumination: number;
  moonSeparation: number;
  cloudCover: number | null;
  rating: EventRating;
  visible: boolean;
  summary: string;
}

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

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function separationDegrees(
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

/** Phase label from the illuminated fraction and morning/evening visibility. */
export function getPhaseName(
  fraction: number,
  elongationVisibility: string,
): string {
  if (fraction >= 0.98) return "Full";
  if (fraction <= 0.02) return "New";

  const direction =
    elongationVisibility === "evening"
      ? "Waxing"
      : elongationVisibility === "morning"
        ? "Waning"
        : "";

  const shape =
    fraction < 0.45 ? "crescent" : fraction < 0.55 ? "quarter" : "gibbous";

  return direction ? `${direction} ${shape}` : shape;
}

/**
 * Angular diameter in arcseconds from the physical diameter and distance.
 * The small-angle form is accurate to well under an arcsecond at planetary
 * distances.
 */
export function getAngularDiameterArcsec(
  radiusKm: number,
  distanceAu: number,
): number {
  if (!Number.isFinite(distanceAu) || distanceAu <= 0) return 0;

  return (2 * radiusKm) / (distanceAu * AU_KM) * ARCSEC_PER_RADIAN;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getPlanetSnapshot(
  planet: PlanetDefinition,
  location: ObserverLocation,
  date: Date,
  horizon?: HorizonProfile,
  cloudCover: number | null = null,
): PlanetSnapshot {
  const observer = observerFor(location);
  const illumination = Astronomy.Illumination(planet.body, date);
  const equator = Astronomy.Equator(planet.body, date, observer, false, true);
  const position = Astronomy.Horizon(date, observer, equator.ra, equator.dec);
  const elongation = Astronomy.Elongation(planet.body, date);
  const sun = getSunConditions(location, date);
  const moon = getMoonConditions(location, date);
  const moonEquator = Astronomy.Equator(
    Astronomy.Body.Moon,
    date,
    observer,
    false,
    true,
  );

  const clearAltitude =
    position.altitude -
    (horizon && horizon.points.length > 0
      ? getHorizonAltitude(position.azimuth, horizon)
      : 0);

  const dayStart = startOfLocalDay(date);
  let rise: Date | null = null;
  let set: Date | null = null;
  let transit: Date | null = null;
  let transitAltitude: number | null = null;

  try {
    rise = Astronomy.SearchRiseSet(planet.body, observer, 1, dayStart, 2)?.date ?? null;
    set = Astronomy.SearchRiseSet(planet.body, observer, -1, dayStart, 2)?.date ?? null;
    const hourAngle = Astronomy.SearchHourAngle(planet.body, observer, 0, dayStart);
    transit = hourAngle.time.date;
    transitAltitude = hourAngle.hor.altitude;
  } catch {
    // A body that neither rises nor sets in the search window stays null.
  }

  const angularDiameterArcsec = getAngularDiameterArcsec(
    planet.radiusKm,
    illumination.geo_dist,
  );
  const moonSeparation = separationDegrees(
    equator.ra,
    equator.dec,
    moonEquator.ra,
    moonEquator.dec,
  );
  const { rating, visible } = ratePointEvent(clearAltitude, cloudCover);

  const summary = visible
    ? `${planet.name} is ${clearAltitude.toFixed(0)}° above your horizon at ${formatTime(date)}, ${angularDiameterArcsec.toFixed(1)}″ across, ${(illumination.phase_fraction * 100).toFixed(0)}% illuminated${cloudCover === null ? "" : `, with ${cloudCover.toFixed(0)}% cloud`}.`
    : `${planet.name} is below your horizon or your measured skyline at ${formatTime(date)}.`;

  return {
    id: planet.id,
    name: planet.name,
    description: planet.description,
    time: date,
    altitude: position.altitude,
    azimuth: position.azimuth,
    clearAltitude,
    aboveHorizon: position.altitude > 0,
    distanceAu: illumination.geo_dist,
    angularDiameterArcsec,
    magnitude: illumination.mag,
    phaseFraction: illumination.phase_fraction,
    phaseAngleDegrees: illumination.phase_angle,
    phaseName: getPhaseName(
      illumination.phase_fraction,
      elongation.visibility,
    ),
    ringTilt: illumination.ring_tilt ?? null,
    elongationDegrees: elongation.elongation,
    elongationVisibility: elongation.visibility,
    rise,
    transit,
    set,
    transitAltitude,
    sunAltitude: sun.altitude,
    moonIllumination: moon.illumination,
    moonSeparation,
    cloudCover,
    rating,
    visible,
    summary,
  };
}

export interface PlanetaryEquipmentAdvice {
  available: boolean;
  telescopeName: string | null;
  eyepieceName: string | null;
  magnification: number | null;
  trueFieldOfViewDegrees: number | null;
  exitPupilMm: number | null;
  planetAngularSizeArcmin: number | null;
  /** Planet diameter as a fraction of the true field. */
  planetFractionOfField: number | null;
  recommendedMinMagnification: number;
  recommendedMaxMagnification: number;
  summary: string;
  notes: string[];
}

export function buildPlanetaryEquipmentAdvice(
  snapshot: PlanetSnapshot,
  telescope: Telescope | null,
  eyepiece: Eyepiece | null,
  /** The active saved setup; it wins over the representative profiles. */
  gear: ObservingGear | null = null,
): PlanetaryEquipmentAdvice {
  const planetArcmin = snapshot.angularDiameterArcsec / 60;
  const visual = gear?.visual ?? null;
  const apertureMm = visual?.apertureMm ?? telescope?.apertureMm ?? null;
  const recommendedMin = apertureMm
    ? Math.max(20, Math.round(apertureMm * 0.8))
    : 20;
  const recommendedMax = apertureMm
    ? Math.min(400, Math.round(apertureMm * 2))
    : 200;
  // An active setup is authoritative: if it has no eyepiece, say so instead of
  // substituting a representative profile the observer did not choose.
  const telescopeName = gear
    ? (gear.telescope?.name ?? null)
    : (telescope?.name ?? null);
  const eyepieceName = gear
    ? (gear.eyepiece?.name ?? null)
    : (eyepiece?.name ?? null);
  const magnification = gear
    ? (visual?.magnification ?? null)
    : telescope && eyepiece
      ? getMagnification(telescope, eyepiece)
      : null;
  const trueFieldDegrees = gear
    ? (visual?.trueFieldDegrees ?? null)
    : telescope && eyepiece
      ? getTrueFieldOfViewDegrees(telescope, eyepiece)
      : null;
  const exitPupilMm = gear
    ? (visual?.exitPupilMm ?? null)
    : telescope && eyepiece
      ? eyepiece.focalLengthMm /
        (telescope.focalLengthMm / telescope.apertureMm)
      : null;

  if (!telescopeName || !eyepieceName || magnification === null || trueFieldDegrees === null || exitPupilMm === null) {
    const summary = gear
      ? gear.telescope && !gear.eyepiece
        ? `${gear.telescope.name} has no eyepiece in this setup, so magnification and field are unknown. Add an eyepiece in Equipment to see framing advice.`
        : gear.eyepiece && !gear.telescope
          ? `${gear.eyepiece.name} has no telescope in this setup, so there is no magnification to show. Add a telescope in Equipment to see framing advice.`
          : "The active setup has no complete visual train, so there is no magnification or field to show. Add a telescope and eyepiece in Equipment."
      : "Choose a telescope and eyepiece in Settings to see framing and magnification advice.";

    return {
      available: false,
      telescopeName,
      eyepieceName,
      magnification,
      trueFieldOfViewDegrees: trueFieldDegrees,
      exitPupilMm,
      planetAngularSizeArcmin: planetArcmin,
      planetFractionOfField: null,
      recommendedMinMagnification: recommendedMin,
      recommendedMaxMagnification: recommendedMax,
      summary,
      notes: [],
    };
  }

  const planetFraction = planetArcmin / (trueFieldDegrees * 60);
  const notes: string[] = [];

  if (magnification < recommendedMin) {
    notes.push(
      `${magnification.toFixed(0)}× is below the ${recommendedMin}–${recommendedMax}× range that usually shows the most planetary detail with this aperture; try a shorter eyepiece.`,
    );
  } else if (magnification > recommendedMax) {
    notes.push(
      `${magnification.toFixed(0)}× exceeds the practical ${recommendedMax}× ceiling for this aperture, so the image will be dim and soft.`,
    );
  } else {
    notes.push(
      `${magnification.toFixed(0)}× sits inside the useful ${recommendedMin}–${recommendedMax}× range for this aperture.`,
    );
  }

  if (exitPupilMm < 0.5) {
    notes.push(
      `The ${exitPupilMm.toFixed(2)} mm exit pupil is very small; fine detail will be dim and eye floaters more noticeable.`,
    );
  }

  if (planetFraction > 0.9) {
    notes.push(
      "The planet nearly fills or overflows this eyepiece's field; use a shorter focal length or a wider eyepiece to keep the whole disc in view.",
    );
  } else if (planetFraction < 0.05) {
    notes.push(
      `The disc covers only ${(planetFraction * 100).toFixed(1)}% of the field, so the planet will look small at this power.`,
    );
  }

  if (snapshot.ringTilt !== null) {
    const tilt = Math.abs(snapshot.ringTilt);

    notes.push(
      tilt > 20
        ? `Saturn's rings are tilted ${snapshot.ringTilt.toFixed(0)}° from edge-on and are well presented.`
        : tilt > 5
          ? `Saturn's rings are tilted ${snapshot.ringTilt.toFixed(0)}° from edge-on, a moderately open view.`
          : `Saturn's rings are nearly edge-on (${snapshot.ringTilt.toFixed(1)}°), so they appear as a thin line across the planet.`,
    );
  }

  if (snapshot.id === "mercury" || snapshot.id === "venus") {
    notes.push(
      `At ${snapshot.elongationDegrees.toFixed(0)}° from the Sun and ${snapshot.elongationVisibility}, observe in twilight while the planet is highest and the sky still provides some contrast.`,
    );
  }

  if (snapshot.id === "mars") {
    notes.push(
      `Mars is ${snapshot.angularDiameterArcsec.toFixed(1)}″ across; surface detail needs steady air and the highest usable magnification.`,
    );
  }

  if (snapshot.id === "jupiter") {
    notes.push(
      "The four Galilean moons are usually visible at low power; their positions change from night to night.",
    );
  }

  return {
    available: true,
    telescopeName,
    eyepieceName,
    magnification,
    trueFieldOfViewDegrees: trueFieldDegrees,
    exitPupilMm,
    planetAngularSizeArcmin: planetArcmin,
    planetFractionOfField: planetFraction,
    recommendedMinMagnification: recommendedMin,
    recommendedMaxMagnification: recommendedMax,
    summary: `${telescopeName} with the ${eyepieceName}: ${magnification.toFixed(0)}×, ${(trueFieldDegrees * 60).toFixed(1)}′ true field, ${exitPupilMm.toFixed(2)} mm exit pupil.`,
    notes,
  };
}

/**
 * SVG path for the illuminated part of a body's disc, assuming the view is not
 * mirror-reversed. `litSide` is schematic: evening (waxing) bodies are drawn
 * lit on the right.
 */
export function buildPhasePath(
  fraction: number,
  litSide: "left" | "right",
): string {
  const illuminated = clamp(fraction, 0, 1);
  const k = Math.abs(2 * illuminated - 1);
  const side = litSide === "right" ? 1 : -1;
  const radius = 50;
  const center = 50;
  const steps = 48;
  const commands: string[] = [];

  for (let index = 0; index <= steps; index += 1) {
    const angle = -Math.PI / 2 + (index / steps) * Math.PI;
    const x = center + side * radius * Math.cos(angle);
    const y = center + radius * Math.sin(angle);
    commands.push(
      `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`,
    );
  }

  const bulge = illuminated >= 0.5 ? -1 : 1;

  for (let index = steps; index >= 0; index -= 1) {
    const angle = -Math.PI / 2 + (index / steps) * Math.PI;
    const x = center + side * bulge * k * radius * Math.cos(angle);
    const y = center + radius * Math.sin(angle);
    commands.push(`L${x.toFixed(2)} ${y.toFixed(2)}`);
  }

  commands.push("Z");

  return commands.join(" ");
}
