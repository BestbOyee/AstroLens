// types/astronomy.ts

/**
 * Geographic location of the observer.
 */
export interface ObserverLocation {
  latitude: number;
  longitude: number;
  elevation?: number;
}

/**
 * Current position of an astronomical object in the sky.
 */
export interface SkyPosition {
  altitude: number;
  azimuth: number;
}

/**
 * Basic information about an astronomical object.
 */


export interface AstronomicalObject {
  id: string;
  name: string;
  type: "star" | "planet" | "galaxy" | "nebula" | "cluster" | "moon";
  magnitude?: number;
  /** Photometric band of `magnitude`; omitted only for solar-system objects. */
  magnitudeBand?: "V" | "B";
  description?: string;
  body?: string;
  bestViewingAltitude?: number;
  lightPollutionSensitivity?: number;
  /** IAU constellation name, when the object belongs to one. */
  constellation?: string;
  /** Established catalogue designations, e.g. ["M63", "NGC 5055"]. */
  catalogIds?: string[];
  /** Alternative names; they resolve to this same object. */
  aliases?: string[];
  /** Catalogue the record was imported from, for provenance display. */
  dataSource?: string;

  // Fixed equatorial coordinates for deep-sky objects.
  rightAscension?: number; // Hours, from 0 to 24
  declination?: number; // Degrees, from -90 to +90

  /**
   * Published apparent angular dimensions in arcminutes. Optional because
   * solar-system angular sizes vary and many catalog objects lack a reliable
   * measured extent.
   */
  angularWidthArcminutes?: number;
  angularHeightArcminutes?: number;
  /** Where the angular dimensions came from, for display and review. */
  angularSizeSource?: string;
}



/**
 * An astronomical object combined with its current
 * position in the observer's sky.
 */
export interface PositionedObject extends AstronomicalObject {
  position: SkyPosition;
  isAboveHorizon: boolean;
}

export type HorizonMeasurementMethod = "manual" | "scan";

export type HorizonMeasurementQuality = "good" | "fair" | "poor";

/**
 * Provenance for one horizon measurement.
 *
 * Interpolated altitudes never carry this metadata: only values the observer
 * recorded (manually or by accepting a scan) are measurements.
 */
export interface HorizonMeasurement {
  method: HorizonMeasurementMethod;
  /** ISO 8601 timestamp of the capture or manual entry. */
  measuredAt: string;
  /** True when the observer accepted the value during review. */
  reviewed: boolean;
  /** Capture quality class; scan measurements only. */
  quality?: HorizonMeasurementQuality;
  /**
   * Estimated uncertainty in degrees, derived from camera calibration and
   * capture quality. This is a heuristic bound, not a confidence interval.
   */
  uncertaintyDegrees?: number;
}

/**
 * A single point describing an obstruction on the
 * observer's physical horizon.
 *
 * Azimuth:
 * 0   = North
 * 90  = East
 * 180 = South
 * 270 = West
 *
 * Horizon altitude represents how many degrees above
 * the mathematical horizon an obstruction reaches.
 */
export interface HorizonPoint {
  azimuth: number;
  altitude: number;
  /** Absent on profiles stored before provenance was recorded. */
  measurement?: HorizonMeasurement;
}

/**
 * A complete horizon profile for the observer.
 */
export interface HorizonProfile {
  points: HorizonPoint[];
}

/**
 * Basic weather conditions relevant to observing.
 */
export interface WeatherConditions {
  cloudCover: number;
  /** Model visibility distance in kilometres, when the provider supplies it. */
  visibilityKm?: number;
  humidity: number;
  temperature?: number;
  windSpeedKmh?: number;
}

/**
 * Moon conditions that can affect astronomical visibility.
 */
export interface MoonConditions {
  altitude: number;
  azimuth: number;
  /** Illuminated fraction of the lunar disc, 0–1. */
  illumination: number;
  phase: string;
  /** Ecliptic phase angle in degrees, 0 = new, 180 = full. */
  phaseAngleDegrees: number;
}

export type TelescopeType =
  | "Refractor"
  | "Reflector"
  | "Dobsonian"
  | "Catadioptric";

/**
 * A representative telescope configuration. These are illustrative profiles,
 * not verified listings for specific commercial products.
 */
export interface Telescope {
  id: string;
  name: string;
  type: TelescopeType;
  apertureMm: number;
  focalLengthMm: number;
  mount: string;
  description: string;
  strengths: string[];
  representative: true;
}

/**
 * A representative eyepiece. Apparent field of view is an approximation used
 * only to estimate the true field; it is not a product specification.
 */
export interface Eyepiece {
  id: string;
  name: string;
  focalLengthMm: number;
  apparentFieldOfViewDegrees: number;
  representative: true;
}

/**
 * Result of AstroLens's visibility analysis.
 */
export interface VisibilityResult {
  visible: boolean;
  score: number;
  reasons: string[];
  altitude: number;
  azimuth: number;
}
export interface LightPollutionConditions {
  bortleClass: number;
}

export interface VisibilityProfile {
  magnitude: number;
  minimumUsefulAltitude: number;
  lightPollutionSensitivity: number;
}
