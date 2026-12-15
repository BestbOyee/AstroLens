/**
 * Screen-space label collision resolution for the 3D dome.
 *
 * Labels keep a fixed size in CSS pixels, so two names can land on the same
 * spot when the camera is wide or objects sit close together. This resolves
 * overlaps greedily: pinned labels (the current selection) always stay, then
 * labels are placed from highest priority to lowest, and a later label is
 * dropped when its padded rectangle touches one already placed. It is a
 * display choice only; no star, target, or name is removed from the catalog.
 */

export interface ScreenLabelInput {
  id: string;
  /** Label centre in CSS pixels from the top-left of the viewport. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Higher values win when two labels overlap. */
  priority: number;
  /** Pinned labels always stay visible, such as the selected object. */
  pinned?: boolean;
  /** Ineligible labels are skipped and do not block other labels. */
  visible?: boolean;
}

export interface ScreenRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const LABEL_COLLISION_PADDING_PX = 2;

/** Layer priorities; pinned labels beat every layer. */
export const LABEL_PRIORITY = {
  target: 300,
  star: 200,
  constellation: 100,
} as const;

export const PINNED_LABEL_PRIORITY = 1000;

function labelRect(
  label: ScreenLabelInput,
  padding: number,
): ScreenRect {
  const halfWidth = Math.max(0, label.width) / 2 + padding;
  const halfHeight = Math.max(0, label.height) / 2 + padding;

  return {
    left: label.x - halfWidth,
    right: label.x + halfWidth,
    top: label.y - halfHeight,
    bottom: label.y + halfHeight,
  };
}

export function rectsOverlap(a: ScreenRect, b: ScreenRect): boolean {
  return (
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top
  );
}

/**
 * Return the ids of labels that stay visible. Input order is the tie-breaker
 * for equal priority, so the result is deterministic.
 */
export function resolveLabelCollisions(
  labels: readonly ScreenLabelInput[],
  paddingPx: number = LABEL_COLLISION_PADDING_PX,
): Set<string> {
  const padding = Number.isFinite(paddingPx) ? Math.max(0, paddingPx) : 0;
  const eligible = labels
    .map((label, index) => ({ label, index }))
    .filter(
      ({ label }) =>
        label.visible !== false &&
        Number.isFinite(label.x) &&
        Number.isFinite(label.y) &&
        Number.isFinite(label.width) &&
        Number.isFinite(label.height),
    );

  eligible.sort((a, b) => {
    const aPinned = a.label.pinned === true ? 1 : 0;
    const bPinned = b.label.pinned === true ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;

    const priorityA = Number.isFinite(a.label.priority)
      ? a.label.priority
      : 0;
    const priorityB = Number.isFinite(b.label.priority)
      ? b.label.priority
      : 0;
    if (priorityA !== priorityB) return priorityB - priorityA;

    return a.index - b.index;
  });

  const acceptedIds = new Set<string>();
  const acceptedRects: ScreenRect[] = [];

  for (const { label } of eligible) {
    const rect = labelRect(label, padding);
    const blocked = acceptedRects.some((accepted) =>
      rectsOverlap(rect, accepted),
    );

    if (blocked) continue;

    acceptedRects.push(rect);
    acceptedIds.add(label.id);
  }

  return acceptedIds;
}
