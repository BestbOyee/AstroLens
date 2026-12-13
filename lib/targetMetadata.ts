import type { AstronomicalObject } from "@/types/astronomy";
import type { AngularSizeUnit } from "@/lib/appSettings";
import { formatAngularSize } from "@/lib/units";

export function isExtendedObject(
  object: AstronomicalObject,
): boolean {
  return (
    object.type === "galaxy" ||
    object.type === "nebula" ||
    object.type === "cluster"
  );
}

/**
 * Objects whose light is spread smoothly over their area. Star clusters are
 * excluded: they arrive as resolved stars, so an average over the whole
 * cluster does not describe how well they stand out from a bright sky.
 */
export function isDiffuseObject(
  object: AstronomicalObject,
): boolean {
  return object.type === "galaxy" || object.type === "nebula";
}

/** Largest published angular dimension in arcminutes, when available. */
export function getAngularSizeArcminutes(
  object: AstronomicalObject,
): number | null {
  const width = object.angularWidthArcminutes;
  const height = object.angularHeightArcminutes;

  if (
    width === undefined &&
    height === undefined
  ) {
    return null;
  }
  if (
    (width !== undefined && (!Number.isFinite(width) || width <= 0)) ||
    (height !== undefined && (!Number.isFinite(height) || height <= 0))
  ) {
    return null;
  }

  return Math.max(width ?? 0, height ?? 0);
}

/**
 * Mean surface brightness in visual magnitudes per square arcsecond.
 *
 * Derived from integrated magnitude and the published angular dimensions for
 * an equivalent uniform ellipse:
 *   SB = m + 2.5·log10(area in arcsec²)
 *
 * This is an average over the whole object, not its peak surface brightness.
 * Irregular objects and bright cores can look very different.
 */
export function getMeanSurfaceBrightness(
  object: AstronomicalObject,
): number | null {
  if (
    object.magnitude === undefined ||
    !Number.isFinite(object.magnitude) ||
    object.angularWidthArcminutes === undefined ||
    object.angularHeightArcminutes === undefined
  ) {
    return null;
  }

  const widthArcseconds = object.angularWidthArcminutes * 60;
  const heightArcseconds = object.angularHeightArcminutes * 60;

  if (widthArcseconds <= 0 || heightArcseconds <= 0) {
    return null;
  }

  const areaArcsecondsSquared =
    Math.PI * (widthArcseconds / 2) * (heightArcseconds / 2);

  return object.magnitude + 2.5 * Math.log10(areaArcsecondsSquared);
}

/** A short, provenance-aware angular-size label for recommendation cards. */
export function describeAngularSize(
  object: AstronomicalObject,
  unit: AngularSizeUnit = "auto",
): string | null {
  const width = object.angularWidthArcminutes;
  const height = object.angularHeightArcminutes;

  if (width === undefined && height === undefined) return null;

  if (
    width !== undefined &&
    height !== undefined &&
    Math.abs(width - height) >= 1
  ) {
    return `${formatAngularSize(width, unit)} × ${formatAngularSize(height, unit)}`;
  }

  return formatAngularSize(width ?? height ?? 0, unit);
}
