import type { Eyepiece, Telescope } from "@/types/astronomy";

/**
 * Representative visual telescope configurations.
 *
 * These are deliberately generic examples, not verified listings for specific
 * products. They exist to make equipment suitability explainable; actual
 * performance depends on optical quality, collimation, eyepieces, experience,
 * and sky conditions.
 */
export const TELESCOPES: Telescope[] = [
  {
    id: "starter-refractor",
    name: "Starter Refractor",
    type: "Refractor",
    apertureMm: 70,
    focalLengthMm: 400,
    mount: "Alt-azimuth",
    description:
      "A compact beginner telescope suited to the Moon, bright planets, and wide star fields.",
    strengths: ["Moon", "Bright planets", "Wide star fields"],
    representative: true,
  },
  {
    id: "classic-reflector",
    name: "Classic Reflector",
    type: "Reflector",
    apertureMm: 130,
    focalLengthMm: 650,
    mount: "Alt-azimuth",
    description:
      "A versatile telescope with more light-gathering ability for planets and brighter deep-sky objects.",
    strengths: ["Planets", "Star clusters", "Bright nebulae"],
    representative: true,
  },
  {
    id: "dobsonian-8",
    name: "8-inch Dobsonian",
    type: "Dobsonian",
    apertureMm: 203,
    focalLengthMm: 1200,
    mount: "Dobsonian",
    description:
      "A large-aperture visual telescope well suited to lunar, planetary, and deep-sky observing.",
    strengths: ["Galaxies", "Nebulae", "Globular clusters"],
    representative: true,
  },
  {
    id: "compact-catadioptric",
    name: "Compact Catadioptric",
    type: "Catadioptric",
    apertureMm: 127,
    focalLengthMm: 1500,
    mount: "Alt-azimuth",
    description:
      "A compact, long-focal-length telescope suited to detailed lunar and planetary viewing.",
    strengths: ["Moon", "Planets", "Double stars"],
    representative: true,
  },
];

/**
 * Representative eyepieces. A 52° apparent field is a common Plössl-like
 * approximation; the true field depends on the actual eyepiece design.
 */
export const EYEPIECES: Eyepiece[] = [
  {
    id: "eyepiece-32",
    name: "32 mm wide-field",
    focalLengthMm: 32,
    apparentFieldOfViewDegrees: 52,
    representative: true,
  },
  {
    id: "eyepiece-25",
    name: "25 mm",
    focalLengthMm: 25,
    apparentFieldOfViewDegrees: 52,
    representative: true,
  },
  {
    id: "eyepiece-10",
    name: "10 mm",
    focalLengthMm: 10,
    apparentFieldOfViewDegrees: 52,
    representative: true,
  },
];

export const DEFAULT_TELESCOPE_ID: string | null = null;
export const DEFAULT_EYEPIECE_ID = "eyepiece-25";

export function getTelescope(id: string | null): Telescope | null {
  if (!id) return null;

  return TELESCOPES.find((telescope) => telescope.id === id) ?? null;
}

export function getEyepiece(id: string | null): Eyepiece | null {
  if (!id) return null;

  return EYEPIECES.find((eyepiece) => eyepiece.id === id) ?? null;
}

export function isKnownTelescopeId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    TELESCOPES.some((telescope) => telescope.id === value)
  );
}

export function isKnownEyepieceId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    EYEPIECES.some((eyepiece) => eyepiece.id === value)
  );
}

/** Magnification = telescope focal length / eyepiece focal length. */
export function getMagnification(
  telescope: Telescope,
  eyepiece: Eyepiece,
): number {
  return telescope.focalLengthMm / eyepiece.focalLengthMm;
}

/**
 * Estimate true field of view from the eyepiece's apparent field and the
 * resulting magnification. This is an approximation, not a measured field.
 */
export function getTrueFieldOfViewDegrees(
  telescope: Telescope,
  eyepiece: Eyepiece,
): number {
  return eyepiece.apparentFieldOfViewDegrees / getMagnification(
    telescope,
    eyepiece,
  );
}
