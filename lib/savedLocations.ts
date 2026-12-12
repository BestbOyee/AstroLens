/**
 * Saved observing locations.
 *
 * Only sites the observer explicitly names are stored. Reads validate every
 * field, and a bad entry is dropped rather than rendered as a broken row.
 */

export const SAVED_LOCATIONS_LIMIT = 50;

export interface SavedLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  elevation: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isSavedLocation(value: unknown): value is SavedLocation {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.name === "string" &&
    value.name.trim().length > 0 &&
    typeof value.latitude === "number" &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    typeof value.longitude === "number" &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180 &&
    typeof value.elevation === "number" &&
    Number.isFinite(value.elevation)
  );
}

/** Drop malformed, duplicated, or excess entries from a stored array. */
export function parseSavedLocations(value: unknown): SavedLocation[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const locations: SavedLocation[] = [];

  for (const entry of value) {
    if (locations.length >= SAVED_LOCATIONS_LIMIT) break;
    if (!isSavedLocation(entry) || seen.has(entry.id)) continue;

    seen.add(entry.id);
    locations.push({
      id: entry.id,
      name: entry.name.trim(),
      latitude: entry.latitude,
      longitude: entry.longitude,
      elevation: entry.elevation,
    });
  }

  return locations;
}

/** Append a site, refusing to grow past the stored limit. */
export function addSavedLocation(
  locations: readonly SavedLocation[],
  saved: SavedLocation,
): SavedLocation[] {
  if (locations.length >= SAVED_LOCATIONS_LIMIT) return [...locations];

  return [
    ...locations.filter((location) => location.id !== saved.id),
    saved,
  ];
}

export function removeSavedLocation(
  locations: readonly SavedLocation[],
  id: string,
): SavedLocation[] {
  return locations.filter((location) => location.id !== id);
}
