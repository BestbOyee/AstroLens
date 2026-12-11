/**
 * Name search and camera focus helpers for the 3D dome.
 *
 * The dome's catalog markers are pointer-only, so this module backs a
 * keyboard-reachable finder: it filters the catalog objects and named stars
 * already visible above the observer's mathematical horizon and gives the
 * view angles needed to centre one. It does not calculate positions or add
 * objects; callers pass `SkyTarget` entries derived from the shared scene.
 */

import {
  clampViewPitch,
  normalizeAzimuth,
  type HorizontalPosition,
} from "@/lib/skyCoordinates";
import type { SkyTarget } from "@/lib/skyScene";

export interface SkyViewAngles {
  yaw: number;
  pitch: number;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Lower is better: exact, whole-name prefix, word-start, then any substring.
 * Returns -1 when the name does not contain the query.
 */
function rankName(name: string, query: string): number {
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (` ${name}`.includes(` ${query}`)) return 2;
  if (name.includes(query)) return 3;

  return -1;
}

/**
 * Filters targets by name, case- and accent-insensitively. Results are ordered
 * by match quality, then alphabetically so the list is stable between renders.
 */
export function searchSkyTargets(
  targets: readonly SkyTarget[],
  query: string,
  limit: number = 5,
): SkyTarget[] {
  const normalizedQuery = normalizeSearchText(query);

  if (normalizedQuery.length === 0) return [];

  const safeLimit = Number.isFinite(limit)
    ? Math.max(0, Math.floor(limit))
    : 0;

  if (safeLimit === 0) return [];

  const ranked: { target: SkyTarget; rank: number; name: string }[] = [];

  for (const target of targets) {
    const name = normalizeSearchText(target.name);
    const rank = rankName(name, normalizedQuery);

    if (rank !== -1) ranked.push({ target, rank, name });
  }

  return ranked
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.name.localeCompare(right.name) ||
        left.target.id.localeCompare(right.target.id),
    )
    .slice(0, safeLimit)
    .map((entry) => entry.target);
}

/**
 * Yaw and pitch that place a target at the centre of the dome. Pitch uses the
 * same ±90° clamp as dragging; the camera quaternion stays defined at the
 * poles, so a zenith target can be centred exactly.
 */
export function focusViewOnTarget({
  altitude,
  azimuth,
}: HorizontalPosition): SkyViewAngles {
  if (!Number.isFinite(altitude) || !Number.isFinite(azimuth)) {
    throw new Error("Target altitude and azimuth must be finite numbers.");
  }

  return {
    yaw: normalizeAzimuth(azimuth),
    pitch: clampViewPitch(altitude),
  };
}
