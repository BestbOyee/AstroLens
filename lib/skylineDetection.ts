/**
 * Classification and fusion for skyline detection.
 *
 * Both detectors (SegFormer segmentation and the colour heuristic) produce a
 * candidate independently. The candidates are then combined so agreement
 * raises confidence, disagreement lowers it, and a failed detector is never
 * mistaken for an open sky.
 */

export type SkylineOutcome =
  | "detected"
  | "open-sky"
  | "uncertain"
  | "failed";

export type SkylineMethod =
  | "segformer"
  | "on-device-heuristic"
  | "hybrid";

export interface SkylineBoundaryPoint {
  xPercent: number;
  yPercent: number;
}

export interface SkylineCandidate {
  outcome: SkylineOutcome;
  method: SkylineMethod;
  /** Portion of the image below the detected boundary, 0–100. */
  obstructionPercent: number;
  /** Detected boundary position from the top of the image, 0–100. */
  skylineYPercent: number;
  confidencePercent: number;
  detectedColumnsPercent: number;
  boundaryProfile?: SkylineBoundaryPoint[];
}

const AGREEMENT_TOLERANCE_PERCENT = 12;
const DISAGREEMENT_TOLERANCE_PERCENT = 25;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clampConfidence(value: number): number {
  return Math.round(clamp(value, 0, 100));
}

function withConfidence(
  candidate: SkylineCandidate,
  confidencePercent: number,
): SkylineCandidate {
  return {
    ...candidate,
    confidencePercent: clampConfidence(confidencePercent),
  };
}

function evaluateDetectedAgreement(
  segmentation: SkylineCandidate,
  heuristic: SkylineCandidate,
): SkylineCandidate {
  const difference = Math.abs(
    segmentation.skylineYPercent - heuristic.skylineYPercent,
  );

  const stronger =
    segmentation.confidencePercent >= heuristic.confidencePercent
      ? segmentation
      : heuristic;

  if (difference <= AGREEMENT_TOLERANCE_PERCENT) {
    const totalConfidence =
      segmentation.confidencePercent + heuristic.confidencePercent;

    const skylineYPercent =
      totalConfidence > 0
        ? (segmentation.skylineYPercent *
            segmentation.confidencePercent +
            heuristic.skylineYPercent *
              heuristic.confidencePercent) /
          totalConfidence
        : (segmentation.skylineYPercent +
            heuristic.skylineYPercent) /
          2;

    const obstructionPercent = clamp(100 - skylineYPercent, 0, 100);

    if (obstructionPercent <= 2) {
      return {
        outcome: "open-sky",
        method: "hybrid",
        obstructionPercent: 0,
        skylineYPercent: 100,
        confidencePercent: clampConfidence(
          Math.max(
            segmentation.confidencePercent,
            heuristic.confidencePercent,
          ) + 8,
        ),
        detectedColumnsPercent: Math.max(
          segmentation.detectedColumnsPercent,
          heuristic.detectedColumnsPercent,
        ),
        boundaryProfile: stronger.boundaryProfile,
      };
    }

    return {
      outcome: "detected",
      method: "hybrid",
      obstructionPercent: Math.round(obstructionPercent),
      skylineYPercent: Math.round(skylineYPercent * 10) / 10,
      confidencePercent: clampConfidence(
        Math.max(
          segmentation.confidencePercent,
          heuristic.confidencePercent,
        ) + 8,
      ),
      detectedColumnsPercent: Math.round(
        Math.max(
          segmentation.detectedColumnsPercent,
          heuristic.detectedColumnsPercent,
        ),
      ),
      boundaryProfile: stronger.boundaryProfile,
    };
  }

  if (difference <= DISAGREEMENT_TOLERANCE_PERCENT) {
    const confidencePercent = clampConfidence(
      Math.min(
        segmentation.confidencePercent,
        heuristic.confidencePercent,
      ) - 10,
    );

    return {
      ...stronger,
      method: "hybrid",
      outcome: confidencePercent >= 60 ? "detected" : "uncertain",
      confidencePercent,
    };
  }

  return {
    ...stronger,
    method: "hybrid",
    outcome: "uncertain",
    confidencePercent: clampConfidence(
      Math.min(
        Math.min(
          segmentation.confidencePercent,
          heuristic.confidencePercent,
        ),
        35,
      ),
    ),
  };
}

function isUsable(candidate: SkylineCandidate): boolean {
  return (
    candidate.outcome === "detected" ||
    candidate.outcome === "open-sky"
  );
}

function failedResult(): SkylineCandidate {
  return {
    outcome: "failed",
    method: "hybrid",
    obstructionPercent: 0,
    skylineYPercent: 100,
    confidencePercent: 0,
    detectedColumnsPercent: 0,
  };
}

/**
 * Fuses the two detector candidates.
 *
 * - Both failed (or absent) → `failed`.
 * - Both agree on open sky → `open-sky`.
 * - Both detect a boundary within 12% of image height → `detected` (hybrid,
 *   confidence boosted by agreement).
 * - Detections 12–25% apart → strongest candidate, confidence reduced.
 * - Detections more than 25% apart → `uncertain`.
 * - Open sky vs a meaningful detected obstruction → `uncertain`.
 * - A failed detector never becomes open sky on its own; the other detector
 *   must have succeeded for a usable result to exist.
 */
export function combineSkylineCandidates(
  segmentation: SkylineCandidate | null,
  heuristic: SkylineCandidate | null,
): SkylineCandidate {
  const seg =
    segmentation && segmentation.outcome !== "failed"
      ? segmentation
      : null;
  const heur =
    heuristic && heuristic.outcome !== "failed" ? heuristic : null;

  if (seg === null && heur === null) {
    return failedResult();
  }

  if (seg === null || heur === null) {
    const only = (seg ?? heur)!;
    return withConfidence(only, only.confidencePercent);
  }

  if (seg.outcome === "open-sky" && heur.outcome === "open-sky") {
    return {
      outcome: "open-sky",
      method: "hybrid",
      obstructionPercent: 0,
      skylineYPercent: 100,
      confidencePercent: clampConfidence(
        Math.max(
          seg.confidencePercent,
          heur.confidencePercent,
        ) + 5,
      ),
      detectedColumnsPercent: Math.max(
        seg.detectedColumnsPercent,
        heur.detectedColumnsPercent,
      ),
      boundaryProfile:
        (seg.confidencePercent >= heur.confidencePercent
          ? seg
          : heur
        ).boundaryProfile,
    };
  }

  if (seg.outcome === "detected" && heur.outcome === "detected") {
    return evaluateDetectedAgreement(seg, heur);
  }

  if (isUsable(seg) && isUsable(heur)) {
    // One says open sky, the other detected an obstruction.
    const detected =
      seg.outcome === "detected" ? seg : heur;
    const openSky =
      seg.outcome === "open-sky" ? seg : heur;

    if (detected.obstructionPercent <= 5) {
      return {
        outcome: "open-sky",
        method: "hybrid",
        obstructionPercent: 0,
        skylineYPercent: 100,
        confidencePercent: clampConfidence(
          Math.min(
            detected.confidencePercent,
            openSky.confidencePercent,
          ),
        ),
        detectedColumnsPercent: detected.detectedColumnsPercent,
        boundaryProfile: detected.boundaryProfile,
      };
    }

    return {
      ...detected,
      method: "hybrid",
      outcome: "uncertain",
      confidencePercent: clampConfidence(
        Math.min(
          detected.confidencePercent,
          openSky.confidencePercent,
        ) * 0.7,
      ),
    };
  }

  if (isUsable(seg) || isUsable(heur)) {
    // One detector is usable and the other is uncertain; trust the usable one.
    const usable = isUsable(seg) ? seg : heur;
    return withConfidence(usable, usable.confidencePercent);
  }

  const stronger =
    seg.confidencePercent >= heur.confidencePercent ? seg : heur;

  return {
    ...stronger,
    method: "hybrid",
    outcome: "uncertain",
    confidencePercent: clampConfidence(
      Math.max(seg.confidencePercent, heur.confidencePercent),
    ),
  };
}
