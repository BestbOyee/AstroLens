/**
 * Saved observing list.
 *
 * Only object ids and a save timestamp are stored. Scores, visibility, and
 * explanations are always recomputed from the current conditions, so a saved
 * target never carries a stale recommendation.
 */

export const SAVED_TARGET_LIMIT = 50;

export interface SavedTarget {
  id: string;
  /** Epoch milliseconds when the target was saved; 0 when unknown. */
  savedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate a stored list against the catalog. Unknown ids, duplicates, and
 * malformed entries are dropped instead of being rendered as broken rows.
 */
export function parseSavedTargets(
  value: unknown,
  knownIds: ReadonlySet<string>,
): SavedTarget[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const targets: SavedTarget[] = [];

  for (const entry of value) {
    if (targets.length >= SAVED_TARGET_LIMIT) break;
    if (!isRecord(entry)) continue;

    const { id, savedAt } = entry;
    if (typeof id !== "string" || !knownIds.has(id) || seen.has(id)) continue;

    seen.add(id);
    targets.push({
      id,
      savedAt:
        typeof savedAt === "number" && Number.isFinite(savedAt) && savedAt > 0
          ? savedAt
          : 0,
    });
  }

  return targets;
}

export function isSavedTarget(
  targets: readonly SavedTarget[],
  id: string,
): boolean {
  return targets.some((target) => target.id === id);
}

/**
 * Add the target to the front of the list, or remove it when already saved.
 * Adding past the limit drops the oldest entry rather than silently failing.
 */
export function toggleSavedTarget(
  targets: readonly SavedTarget[],
  id: string,
  now: number = Date.now(),
): SavedTarget[] {
  if (isSavedTarget(targets, id)) {
    return targets.filter((target) => target.id !== id);
  }

  return [{ id, savedAt: now }, ...targets].slice(0, SAVED_TARGET_LIMIT);
}

export function removeSavedTarget(
  targets: readonly SavedTarget[],
  id: string,
): SavedTarget[] {
  return targets.filter((target) => target.id !== id);
}
