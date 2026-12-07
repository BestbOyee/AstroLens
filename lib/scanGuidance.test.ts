import { describe, expect, it } from "vitest";

import {
  assessScanSectors,
  clockwiseDistanceDegrees,
  sectorIssue,
  selectGuidedSector,
  type ScanFrameSummary,
  type ScanSectorAssessment,
} from "@/lib/scanGuidance";

function frame(
  overrides: Partial<ScanFrameSummary> = {},
): ScanFrameSummary {
  return {
    azimuth: 0,
    obstruction: { outcome: "detected" },
    quality: { status: "good", recaptureRecommended: false },
    ...overrides,
  };
}

function assessments(
  issues: Partial<Record<number, ScanSectorAssessment["issue"]>>,
  overrides: Partial<ScanSectorAssessment> = {},
): ScanSectorAssessment[] {
  return Array.from({ length: 24 }, (_, sector) => {
    const issue = issues[sector] ?? null;
    const priority =
      issue === "missing" || issue === "failed"
        ? 4
        : issue === "uncertain"
          ? 2
          : issue === "low-quality"
            ? 1
            : 0;

    return {
      sector,
      azimuth: sector * 15 + 7.5,
      captured: issue !== "missing",
      pendingAnalysis: false,
      issue,
      priority,
      ...overrides,
    };
  });
}

describe("sectorIssue", () => {
  it("treats an uncaptured sector as missing", () => {
    expect(sectorIssue(undefined)).toBe("missing");
    expect(sectorIssue(null)).toBe("missing");
  });

  it("does not flag a frame that is still being analyzed", () => {
    expect(sectorIssue(frame({ obstruction: null }))).toBeNull();
    expect(
      sectorIssue(frame({ obstruction: undefined, quality: null })),
    ).toBeNull();
  });

  it("flags failed and uncertain detections", () => {
    expect(
      sectorIssue(frame({ obstruction: { outcome: "failed" } })),
    ).toBe("failed");
    expect(
      sectorIssue(frame({ obstruction: { outcome: "uncertain" } })),
    ).toBe("uncertain");
  });

  it("flags poor capture quality independently of detection outcome", () => {
    expect(
      sectorIssue(
        frame({
          quality: { status: "poor", recaptureRecommended: true },
        }),
      ),
    ).toBe("low-quality");

    expect(
      sectorIssue(
        frame({
          obstruction: { outcome: "open-sky" },
          quality: { status: "fair", recaptureRecommended: true },
        }),
      ),
    ).toBe("low-quality");
  });

  it("accepts usable captures from good or fair quality", () => {
    expect(sectorIssue(frame())).toBeNull();
    expect(
      sectorIssue(
        frame({
          obstruction: { outcome: "open-sky" },
          quality: { status: "fair", recaptureRecommended: false },
        }),
      ),
    ).toBeNull();
  });
});

describe("assessScanSectors", () => {
  it("returns every sector in order when nothing is captured", () => {
    const result = assessScanSectors([]);

    expect(result).toHaveLength(24);
    expect(result[0].sector).toBe(0);
    expect(result[0].azimuth).toBe(7.5);
    expect(result[23].azimuth).toBe(352.5);
    expect(result.every((item) => item.issue === "missing")).toBe(true);
    expect(result.every((item) => item.priority === 4)).toBe(true);
  });

  it("maps azimuths to sectors, including wraparound", () => {
    const result = assessScanSectors([
      frame({ azimuth: 0 }),
      frame({ azimuth: 359 }),
      frame({ azimuth: 74 }),
    ]);

    expect(result.filter((item) => item.captured)).toHaveLength(3);
    expect(result[0].captured).toBe(true);
    expect(result[23].captured).toBe(true);
    expect(result[4].captured).toBe(true);
    expect(result[4].azimuth).toBe(67.5);
    expect(result[1].issue).toBe("missing");
  });

  it("marks an unanalyzed capture as pending, not as an issue", () => {
    const result = assessScanSectors([
      frame({ azimuth: 30, obstruction: null, quality: null }),
    ]);

    expect(result[2].captured).toBe(true);
    expect(result[2].pendingAnalysis).toBe(true);
    expect(result[2].issue).toBeNull();
    expect(result[2].priority).toBe(0);
  });

  it("keeps the last frame for a sector", () => {
    const result = assessScanSectors([
      frame({ azimuth: 30, obstruction: { outcome: "failed" } }),
      frame({ azimuth: 31, obstruction: { outcome: "detected" } }),
    ]);

    expect(result[2].issue).toBeNull();
  });

  it("supports a custom sector count and size", () => {
    const result = assessScanSectors([], 8, 45);

    expect(result).toHaveLength(8);
    expect(result[1].azimuth).toBe(67.5);
  });
});

describe("clockwiseDistanceDegrees", () => {
  it("measures only the clockwise path", () => {
    expect(clockwiseDistanceDegrees(350, 10)).toBeCloseTo(20, 6);
    expect(clockwiseDistanceDegrees(10, 350)).toBeCloseTo(340, 6);
    expect(clockwiseDistanceDegrees(0, 0)).toBeCloseTo(0, 6);
  });
});

describe("selectGuidedSector", () => {
  it("keeps an explicitly selected sector", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 0: "missing" }),
        selectedSector: 12,
      }),
    ).toBe(12);
  });

  it("returns null when nothing needs attention", () => {
    expect(
      selectGuidedSector({ assessments: assessments({}) }),
    ).toBeNull();
  });

  it("prefers the current sector when it is in the top priority tier", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 4: "missing", 5: "missing" }),
        currentAzimuth: 60,
        currentSector: 5,
      }),
    ).toBe(5);
  });

  it("picks the nearest missing sector clockwise", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 5: "missing", 6: "missing" }),
        currentAzimuth: 80,
        currentSector: 5,
      }),
    ).toBe(5);
  });

  it("wraps across north when choosing clockwise", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 23: "missing" }),
        currentAzimuth: 350,
        currentSector: 23,
      }),
    ).toBe(23);

    expect(
      selectGuidedSector({
        assessments: assessments({ 23: "missing" }),
        currentAzimuth: 10,
        currentSector: 0,
      }),
    ).toBe(23);
  });

  it("prioritises missing sectors over uncertain ones, regardless of distance", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 0: "uncertain", 20: "missing" }),
        currentAzimuth: 0,
        currentSector: 0,
      }),
    ).toBe(20);
  });

  it("treats failed sectors as urgent as missing ones", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 2: "missing", 3: "failed" }),
        currentAzimuth: 30,
        currentSector: 8,
      }),
    ).toBe(2);
  });

  it("prefers uncertain sectors over low-quality ones", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({
          1: "low-quality",
          10: "uncertain",
        }),
        currentAzimuth: 0,
        currentSector: 1,
      }),
    ).toBe(10);
  });

  it("falls back to a low-quality sector when nothing else is flagged", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 1: "low-quality" }),
        currentAzimuth: 0,
        currentSector: 1,
      }),
    ).toBe(1);
  });

  it("ignores pending captures", () => {
    const pending = assessments({}).map((assessment) =>
      assessment.sector === 0
        ? {
            ...assessment,
            captured: true,
            pendingAnalysis: true,
          }
        : assessment,
    );

    expect(
      selectGuidedSector({
        assessments: pending,
        currentAzimuth: 0,
        currentSector: 0,
      }),
    ).toBeNull();
  });

  it("uses the lowest sector when there is no heading", () => {
    expect(
      selectGuidedSector({
        assessments: assessments({ 8: "missing", 3: "missing" }),
      }),
    ).toBe(3);
  });
});
