/**
 * Text-atlas plan for the 3D catalog-object labels.
 *
 * Before this plan each target name was its own sprite, so every visible label
 * was a separate draw call. The renderer now draws every name from one atlas
 * texture in one instanced quad field; this module owns only the shelf packing
 * and the normalized cell rectangles. Text measurement and canvas drawing stay
 * in the renderer, because both need a browser canvas.
 */

export interface LabelAtlasEntry {
  /** Stable key for the label, e.g. the target name. */
  key: string;
  /** Measured text width in atlas pixels, including the outline padding. */
  widthPx: number;
  heightPx: number;
}

export interface LabelAtlasCell {
  key: string;
  /** Cell rectangle in atlas pixels. */
  x: number;
  y: number;
  widthPx: number;
  heightPx: number;
  /** Normalized rectangle for the shader, with v growing down the canvas. */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface LabelAtlasPlan {
  atlasWidth: number;
  atlasHeight: number;
  cells: LabelAtlasCell[];
  cellByKey: Record<string, LabelAtlasCell>;
}

/** Widest atlas row before cells wrap, in pixels. */
export const LABEL_ATLAS_MAX_WIDTH_PX = 1024;
/** Transparent gutter between cells so linear filtering cannot bleed text. */
export const LABEL_ATLAS_GAP_PX = 6;

function usableEntries(entries: readonly LabelAtlasEntry[]): LabelAtlasEntry[] {
  const seen = new Set<string>();
  const usable: LabelAtlasEntry[] = [];

  for (const entry of entries) {
    if (seen.has(entry.key)) continue;
    if (
      !Number.isFinite(entry.widthPx) ||
      !Number.isFinite(entry.heightPx) ||
      entry.widthPx <= 0 ||
      entry.heightPx <= 0
    ) {
      continue;
    }

    seen.add(entry.key);
    usable.push({
      key: entry.key,
      widthPx: Math.ceil(entry.widthPx),
      heightPx: Math.ceil(entry.heightPx),
    });
  }

  return usable;
}

/**
 * Shelf-pack the labels into rows no wider than `maxWidthPx`. A label wider
 * than that budget keeps its own row and is never clipped: names are short, and
 * silently truncating one would misreport the object.
 */
export function planLabelAtlas(
  entries: readonly LabelAtlasEntry[],
  {
    maxWidthPx = LABEL_ATLAS_MAX_WIDTH_PX,
    gapPx = LABEL_ATLAS_GAP_PX,
  }: { maxWidthPx?: number; gapPx?: number } = {},
): LabelAtlasPlan {
  const usable = usableEntries(entries);
  const budget = Math.max(1, maxWidthPx);
  const gap = Math.max(0, gapPx);

  const placed: Omit<LabelAtlasCell, "u0" | "v0" | "u1" | "v1">[] = [];
  let cursorX = 0;
  let rowY = 0;
  let rowHeight = 0;
  let atlasWidth = 0;

  for (const entry of usable) {
    if (cursorX > 0 && cursorX + entry.widthPx > budget) {
      rowY += rowHeight + gap;
      cursorX = 0;
      rowHeight = 0;
    }

    placed.push({
      key: entry.key,
      x: cursorX,
      y: rowY,
      widthPx: entry.widthPx,
      heightPx: entry.heightPx,
    });

    cursorX += entry.widthPx + gap;
    rowHeight = Math.max(rowHeight, entry.heightPx);
    atlasWidth = Math.max(atlasWidth, cursorX - gap);
  }

  const atlasHeight = placed.length > 0 ? rowY + rowHeight : 0;
  const safeWidth = Math.max(1, atlasWidth);
  const safeHeight = Math.max(1, atlasHeight);

  const cells: LabelAtlasCell[] = placed.map((cell) => ({
    ...cell,
    u0: cell.x / safeWidth,
    v0: cell.y / safeHeight,
    u1: (cell.x + cell.widthPx) / safeWidth,
    v1: (cell.y + cell.heightPx) / safeHeight,
  }));

  const cellByKey: Record<string, LabelAtlasCell> = {};
  for (const cell of cells) cellByKey[cell.key] = cell;

  return {
    atlasWidth,
    atlasHeight,
    cells,
    cellByKey,
  };
}

/**
 * Cache key for the drawn atlas. Measured sizes are part of it, so a font or
 * device-metric change cannot reuse a stale texture.
 */
export function labelAtlasSignature(
  entries: readonly LabelAtlasEntry[],
): string {
  return usableEntries(entries)
    .map((entry) => `${entry.key}:${entry.widthPx}x${entry.heightPx}`)
    .join("|");
}
