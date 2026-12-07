/**
 * Sector prioritisation for the guided 24-sector horizon scan.
 *
 * The scanner should not simply point at the first empty sector. It should
 * prefer directions with no usable capture, then directions whose detection
 * is uncertain or whose capture quality is poor, choosing the nearest one in
 * the clockwise direction the sweep already follows.
 *
 * This module is pure and has no React or DOM dependency.
 */

import type { SkylineOutcome } from "@/lib/skylineDetection";

export const DEFAULT_SECTOR_COUNT = 24;
export const DEFAULT_SECTOR_SIZE_DEGREES = 15;

export type ScanSectorIssue =
  | "missing"
  | "failed"
  | "uncertain"
  | "low-quality";

/** Minimal frame shape needed for guidance; HorizonScanFrame is assignable. */
export interface ScanFrameSummary {
  azimuth: number;
  obstruction?: {
    outcome: SkylineOutcome;
  } | null;
  quality?: {
    status: "good" | "fair" | "poor";
    recaptureRecommended: boolean;
  } | null;
}

export interface ScanSectorAssessment {
  sector: number;
  /** Centre of the sector, degrees clockwise from north. */
  azimuth: number;
  captured: boolean;
  pendingAnalysis: boolean;
  issue: ScanSectorIssue | null;
  /** Higher values are more urgent; 0 means no action needed. */
  priority: number;
}

const ISSUE_PRIORITY: Record<ScanSectorIssue, number> = {
  // A failed detection carries no usable measurement, so it is treated like
  // an empty sector. Both must be resolved before the scan is complete.
  missing: 4,
  failed: 4,
  uncertain: 2,
  "low-quality": 1,
};

function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

/**
 * The single reason a sector still needs a capture, or null when it is either
 * ready or waiting for analysis. A frame without an obstruction result is
 * pending analysis and must not be recaptured yet.
 */
export function sectorIssue(
  frame: ScanFrameSummary | null | undefined,
): ScanSectorIssue | null {
  if (!frame) return "missing";
  if (!frame.obstruction) return null;

  if (frame.obstruction.outcome === "failed") return "failed";
  if (frame.obstruction.outcome === "uncertain") return "uncertain";

  if (
    frame.quality?.recaptureRecommended ||
    frame.quality?.status === "poor"
  ) {
    return "low-quality";
  }

  return null;
}

/**
 * Assesses every sector in the sweep.
 *
 * `frames` may contain several captures for one sector; the last valid one
 * wins, matching the scanner's replacement behaviour.
 */
export function assessScanSectors(
  frames: readonly ScanFrameSummary[],
  sectorCount: number = DEFAULT_SECTOR_COUNT,
  sectorSizeDegrees: number = DEFAULT_SECTOR_SIZE_DEGREES,
): ScanSectorAssessment[] {
  const safeSectorCount =
    Number.isInteger(sectorCount) && sectorCount > 0
      ? sectorCount
      : DEFAULT_SECTOR_COUNT;
  const safeSectorSize =
    Number.isFinite(sectorSizeDegrees) && sectorSizeDegrees > 0
      ? sectorSizeDegrees
      : DEFAULT_SECTOR_SIZE_DEGREES;

  const framesBySector = new Map<number, ScanFrameSummary>();

  for (const frame of frames) {
    if (!Number.isFinite(frame.azimuth)) continue;

    const sector =
      Math.floor(normalizeAzimuth(frame.azimuth) / safeSectorSize) %
      safeSectorCount;

    framesBySector.set(sector, frame);
  }

  return Array.from({ length: safeSectorCount }, (_, sector) => {
    const frame = framesBySector.get(sector);
    const issue = sectorIssue(frame);

    return {
      sector,
      azimuth: sector * safeSectorSize + safeSectorSize / 2,
      captured: Boolean(frame),
      pendingAnalysis: Boolean(frame && !frame.obstruction),
      issue,
      priority: issue === null ? 0 : ISSUE_PRIORITY[issue],
    };
  });
}

/** Clockwise angular distance from one azimuth to another, 0–360. */
export function clockwiseDistanceDegrees(
  fromAzimuth: number,
  toAzimuth: number,
): number {
  return (
    (normalizeAzimuth(toAzimuth) - normalizeAzimuth(fromAzimuth) + 360) %
    360
  );
}

export interface GuidedSectorInput {
  assessments: readonly ScanSectorAssessment[];
  currentAzimuth?: number | null;
  currentSector?: number | null;
  selectedSector?: number | null;
}

/**
 * Chooses the next sector to guide the observer toward.
 *
 * 1. An explicitly selected sector always wins.
 * 2. Among the most urgent issue tier, the current sector wins if it is in
 *    that tier.
 * 3. Otherwise the nearest sector in that tier clockwise from the current
 *    heading is chosen (lowest sector index when there is no heading).
 *
 * Returns null when every sector is captured and analyzed without issues.
 */
export function selectGuidedSector({
  assessments,
  currentAzimuth = null,
  currentSector = null,
  selectedSector = null,
}: GuidedSectorInput): number | null {
  if (selectedSector !== null) return selectedSector;

  const candidates = assessments.filter(
    (assessment) => assessment.issue !== null,
  );

  if (candidates.length === 0) return null;

  const topPriority = Math.max(
    ...candidates.map((assessment) => assessment.priority),
  );
  const tier = candidates.filter(
    (assessment) => assessment.priority === topPriority,
  );

  if (
    currentSector !== null &&
    tier.some((assessment) => assessment.sector === currentSector)
  ) {
    return currentSector;
  }

  if (
    currentAzimuth === null ||
    !Number.isFinite(currentAzimuth)
  ) {
    return Math.min(...tier.map((assessment) => assessment.sector));
  }

  return tier
    .slice()
    .sort((a, b) => {
      const distanceA = clockwiseDistanceDegrees(
        currentAzimuth,
        a.azimuth,
      );
      const distanceB = clockwiseDistanceDegrees(
        currentAzimuth,
        b.azimuth,
      );

      return distanceA - distanceB || a.sector - b.sector;
    })[0].sector;
}
