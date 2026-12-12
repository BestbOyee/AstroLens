/**
 * Marker atlas plan for the 3D target layer.
 *
 * Every catalog marker is drawn as a point sprite from one atlas texture, so
 * the layer costs a single draw call regardless of catalog size. This module
 * owns only the layout: which symbol or phase disc each target needs and which
 * atlas cell it gets. Canvas drawing stays in the renderer.
 */

import type { SkyTarget } from "@/lib/skyScene";

export type MarkerSymbol =
  | "sun"
  | "planet"
  | "moon"
  | "galaxy"
  | "nebula"
  | "cluster"
  | "object";

export const MARKER_ATLAS_COLUMNS = 4;
/** Cell size in atlas pixels; symbols are drawn at 2× their 64 px canvas. */
export const MARKER_CELL_PIXELS = 128;

/** Phase buckets match the planet-disc cache so scrubbing time reuses cells. */
export const PHASE_BUCKETS = 24;

export interface MarkerSymbolCell {
  kind: "symbol";
  symbol: MarkerSymbol;
}

export interface MarkerDiscCell {
  kind: "disc";
  /** The Moon keeps an earthshine fill; planets use the dark unlit disc. */
  fill: "moon" | "planet";
  bucket: number;
  litSide: "left" | "right";
}

export type MarkerCell = MarkerSymbolCell | MarkerDiscCell;

export interface MarkerAtlasPlan {
  columns: number;
  rows: number;
  cells: MarkerCell[];
  /** Atlas cell index per target id, for the per-point cell attribute. */
  cellByTargetId: Record<string, number>;
}

/** True when the target carries the geometry needed for a phase disc. */
export function hasPhaseDisc(target: SkyTarget): boolean {
  return (
    target.phaseFraction !== undefined &&
    target.angularDiameterArcsec !== undefined
  );
}

/** Snapshot the phase into 24 steps so tiny time changes reuse an atlas cell. */
export function phaseBucket(fraction: number): number {
  return (
    Math.round(Math.min(1, Math.max(0, fraction)) * PHASE_BUCKETS) /
    PHASE_BUCKETS
  );
}

/**
 * The symbol for a target, or null when it is drawn as a phase disc. The Sun
 * gets its own symbol even though it has the type `star` in the catalog.
 */
export function markerSymbolForTarget(
  target: SkyTarget,
): MarkerSymbol | null {
  if (target.id === "sun") return "sun";
  if (hasPhaseDisc(target)) return null;

  switch (target.type) {
    case "planet":
      return "planet";
    case "moon":
      return "moon";
    case "galaxy":
      return "galaxy";
    case "nebula":
      return "nebula";
    case "cluster":
      return "cluster";
    default:
      return "object";
  }
}

function discKey(cell: MarkerDiscCell): string {
  return `${cell.fill}-${cell.bucket}-${cell.litSide}`;
}

/**
 * Assign one cell per symbol and per distinct phase-disc variant. Discs are
 * deduplicated across planets: two planets at the same bucket and lit side
 * share a cell because the drawn texture is identical.
 */
export function buildMarkerAtlasPlan(
  targets: readonly SkyTarget[],
): MarkerAtlasPlan {
  const cells: MarkerCell[] = [];
  const cellByTargetId: Record<string, number> = {};
  const symbolCells = new Map<MarkerSymbol, number>();
  const discCells = new Map<string, number>();

  for (const target of targets) {
    const symbol = markerSymbolForTarget(target);

    if (symbol) {
      let cell = symbolCells.get(symbol);

      if (cell === undefined) {
        cell = cells.length;
        cells.push({ kind: "symbol", symbol });
        symbolCells.set(symbol, cell);
      }

      cellByTargetId[target.id] = cell;
      continue;
    }

    const disc: MarkerDiscCell = {
      kind: "disc",
      fill: target.type === "moon" ? "moon" : "planet",
      bucket: phaseBucket(target.phaseFraction ?? 1),
      litSide: target.phaseLitSide ?? "right",
    };
    const key = discKey(disc);
    let cell = discCells.get(key);

    if (cell === undefined) {
      cell = cells.length;
      cells.push(disc);
      discCells.set(key, cell);
    }

    cellByTargetId[target.id] = cell;
  }

  return {
    columns: MARKER_ATLAS_COLUMNS,
    rows: Math.ceil(cells.length / MARKER_ATLAS_COLUMNS),
    cells,
    cellByTargetId,
  };
}

/**
 * Cache key for the drawn marker atlas. The scene rebuilds its target list
 * every minute, but the drawn cells usually stay identical; the renderer keeps
 * the texture when this signature is unchanged instead of redrawing and
 * re-uploading it on each scene refresh.
 */
export function markerAtlasSignature(plan: MarkerAtlasPlan): string {
  const cells = plan.cells.map((cell) =>
    cell.kind === "symbol"
      ? `s:${cell.symbol}`
      : `d:${cell.fill}:${cell.bucket}:${cell.litSide}`,
  );

  return [plan.columns, plan.rows, ...cells].join("|");
}
