import { describe, expect, it } from "vitest";
import {
  candidateBoundary,
  evaluateBoundaryAccuracy,
  interpolateBoundaryY,
  parseAccuracyDataset,
  summarizeAccuracy,
  summarizeAltitudeAccuracy,
} from "./horizonAccuracy";

const flat = (yPercent: number) => [
  { xPercent: 0, yPercent },
  { xPercent: 100, yPercent },
];

describe("accuracy boundary interpolation", () => {
  it("interpolates between two annotated points", () => {
    const points = [
      { xPercent: 0, yPercent: 20 },
      { xPercent: 100, yPercent: 60 },
    ];

    expect(interpolateBoundaryY(points, 50)).toBeCloseTo(40, 6);
  });

  it("interpolates across uneven spacing", () => {
    const points = [
      { xPercent: 0, yPercent: 10 },
      { xPercent: 20, yPercent: 30 },
      { xPercent: 100, yPercent: 30 },
    ];

    expect(interpolateBoundaryY(points, 10)).toBeCloseTo(20, 6);
    expect(interpolateBoundaryY(points, 60)).toBeCloseTo(30, 6);
  });

  it("extends the nearest endpoint outside the annotated range", () => {
    const points = [
      { xPercent: 20, yPercent: 35 },
      { xPercent: 80, yPercent: 45 },
    ];

    expect(interpolateBoundaryY(points, 0)).toBe(35);
    expect(interpolateBoundaryY(points, 100)).toBe(45);
  });

  it("treats a single point as a flat boundary and an empty list as unknown", () => {
    expect(
      interpolateBoundaryY([{ xPercent: 40, yPercent: 55 }], 10),
    ).toBe(55);
    expect(interpolateBoundaryY([], 10)).toBeNull();
  });
});

describe("accuracy boundary scoring", () => {
  it("scores an exact match as zero error", () => {
    const accuracy = evaluateBoundaryAccuracy(
      { outcome: "detected", boundaryProfile: flat(40) },
      flat(40),
    );

    expect(accuracy).not.toBeNull();
    expect(accuracy!.meanAbsoluteErrorPercent).toBe(0);
    expect(accuracy!.p90ErrorPercent).toBe(0);
    expect(accuracy!.maxAbsoluteErrorPercent).toBe(0);
    expect(accuracy!.signedBiasPercent).toBe(0);
    expect(accuracy!.falseObstructionPercent).toBe(0);
    expect(accuracy!.missedObstructionPercent).toBe(0);
    expect(accuracy!.sampledColumns).toBe(101);
  });

  it("reports a constant low estimate as missed obstruction", () => {
    const accuracy = evaluateBoundaryAccuracy(
      { outcome: "detected", boundaryProfile: flat(50) },
      flat(40),
    )!;

    expect(accuracy.meanAbsoluteErrorPercent).toBeCloseTo(10, 6);
    expect(accuracy.signedBiasPercent).toBeCloseTo(10, 6);
    expect(accuracy.missedObstructionPercent).toBeCloseTo(
      (10 / 60) * 100,
      6,
    );
    expect(accuracy.falseObstructionPercent).toBeCloseTo(0, 6);
  });

  it("reports a constant high estimate as false obstruction", () => {
    const accuracy = evaluateBoundaryAccuracy(
      { outcome: "detected", boundaryProfile: flat(30) },
      flat(40),
    )!;

    expect(accuracy.meanAbsoluteErrorPercent).toBeCloseTo(10, 6);
    expect(accuracy.signedBiasPercent).toBeCloseTo(-10, 6);
    expect(accuracy.falseObstructionPercent).toBeCloseTo(
      (10 / 40) * 100,
      6,
    );
    expect(accuracy.missedObstructionPercent).toBeCloseTo(0, 6);
  });

  it("scores per-column errors so an uneven skyline is penalised locally", () => {
    const accuracy = evaluateBoundaryAccuracy(
      {
        outcome: "detected",
        boundaryProfile: [
          { xPercent: 0, yPercent: 40 },
          { xPercent: 50, yPercent: 40 },
          { xPercent: 100, yPercent: 80 },
        ],
      },
      [
        { xPercent: 0, yPercent: 40 },
        { xPercent: 50, yPercent: 40 },
        { xPercent: 100, yPercent: 40 },
      ],
    )!;

    // Fifty-one columns are exact and fifty ramp from 0.8 to 40, so the 90th
    // percentile falls on the 40th ramp step.
    expect(accuracy.meanAbsoluteErrorPercent).toBeGreaterThan(9);
    expect(accuracy.meanAbsoluteErrorPercent).toBeLessThan(11);
    expect(accuracy.p90ErrorPercent).toBeCloseTo(32, 0);
    expect(accuracy.maxAbsoluteErrorPercent).toBeCloseTo(40, 6);
  });

  it("treats an open-sky result as a boundary at the bottom of the frame", () => {
    const accuracy = evaluateBoundaryAccuracy(
      { outcome: "open-sky" },
      flat(70),
    )!;

    expect(accuracy.meanAbsoluteErrorPercent).toBeCloseTo(30, 6);
    expect(accuracy.missedObstructionPercent).toBeCloseTo(100, 6);
    expect(accuracy.falseObstructionPercent).toBeCloseTo(0, 6);
  });

  it("returns null when detection failed or no boundary is usable", () => {
    expect(
      evaluateBoundaryAccuracy({ outcome: "failed" }, flat(40)),
    ).toBeNull();
    expect(
      evaluateBoundaryAccuracy({ outcome: "uncertain" }, flat(40)),
    ).toBeNull();
  });

  it("builds a flat boundary from a single detected point", () => {
    const boundary = candidateBoundary({
      outcome: "uncertain",
      boundaryProfile: [{ xPercent: 30, yPercent: 60 }],
    });

    expect(boundary).toEqual([
      { xPercent: 0, yPercent: 60 },
      { xPercent: 100, yPercent: 60 },
    ]);
  });
});

describe("accuracy summary", () => {
  it("pools per-column errors and reports the failure rate", () => {
    const perfect = evaluateBoundaryAccuracy(
      { outcome: "detected", boundaryProfile: flat(40) },
      flat(40),
    );
    const offset = evaluateBoundaryAccuracy(
      { outcome: "detected", boundaryProfile: flat(50) },
      flat(40),
    );

    const summary = summarizeAccuracy([
      { outcome: "detected", accuracy: perfect },
      { outcome: "detected", accuracy: offset },
      { outcome: "failed", accuracy: null },
      { outcome: "open-sky", accuracy: null },
    ]);

    expect(summary.labeledImages).toBe(4);
    expect(summary.evaluatedImages).toBe(2);
    expect(summary.failedImages).toBe(2);
    expect(summary.detectionFailurePercent).toBe(50);
    expect(summary.outcomeCounts).toEqual({
      detected: 2,
      "open-sky": 1,
      uncertain: 0,
      failed: 1,
    });
    expect(summary.meanAbsoluteErrorPercent).toBeCloseTo(5, 6);
    expect(summary.maxAbsoluteErrorPercent).toBeCloseTo(10, 6);
    expect(summary.signedBiasPercent).toBeCloseTo(5, 6);
  });

  it("returns null metrics when nothing could be scored", () => {
    const summary = summarizeAccuracy([
      { outcome: "failed", accuracy: null },
    ]);

    expect(summary.meanAbsoluteErrorPercent).toBeNull();
    expect(summary.p90ErrorPercent).toBeNull();
    expect(summary.falseObstructionPercent).toBeNull();
    expect(summary.detectionFailurePercent).toBe(100);
  });

  it("scores altitude errors in degrees against a reference", () => {
    const summary = summarizeAltitudeAccuracy([
      { referenceDegrees: 10, measuredDegrees: 12 },
      { referenceDegrees: 20, measuredDegrees: 17 },
      { referenceDegrees: 5, measuredDegrees: 6 },
    ]);

    expect(summary.sampleCount).toBe(3);
    expect(summary.meanAbsoluteErrorDegrees).toBeCloseTo(2, 6);
    expect(summary.signedBiasDegrees).toBeCloseTo(0, 6);
    expect(summary.maxAbsoluteErrorDegrees).toBeCloseTo(3, 6);
  });

  it("handles an empty altitude sample", () => {
    const summary = summarizeAltitudeAccuracy([]);

    expect(summary.sampleCount).toBe(0);
    expect(summary.meanAbsoluteErrorDegrees).toBeNull();
    expect(summary.p90ErrorDegrees).toBeNull();
  });
});

describe("accuracy dataset validation", () => {
  const validEntry = {
    id: "trees-1",
    file: "trees-buildings.jpg",
    condition: "mixed",
    annotation: flat(45),
  };

  it("accepts a well-formed dataset", () => {
    const dataset = parseAccuracyDataset({
      version: 1,
      entries: [
        validEntry,
        {
          id: "unlabeled",
          file: "sunset.jpg",
          condition: "sunset-low-light",
          annotation: null,
        },
      ],
    });

    expect(dataset.entries).toHaveLength(2);
    expect(dataset.entries[0].annotation).toHaveLength(2);
    expect(dataset.entries[1].annotation).toBeNull();
  });

  it("accepts altitude pairs and notes", () => {
    const dataset = parseAccuracyDataset({
      version: 1,
      entries: [
        {
          ...validEntry,
          referenceAltitudeDegrees: 12.5,
          measuredAltitudeDegrees: 13.1,
          notes: "rooftop edge",
        },
      ],
    });

    expect(dataset.entries[0].referenceAltitudeDegrees).toBe(12.5);
    expect(dataset.entries[0].measuredAltitudeDegrees).toBe(13.1);
    expect(dataset.entries[0].notes).toBe("rooftop edge");
  });

  it("rejects the wrong version", () => {
    expect(() =>
      parseAccuracyDataset({ version: 2, entries: [] }),
    ).toThrow(/version must be 1/);
  });

  it("rejects duplicate ids", () => {
    expect(() =>
      parseAccuracyDataset({
        version: 1,
        entries: [validEntry, validEntry],
      }),
    ).toThrow(/duplicated/);
  });

  it("rejects unknown conditions", () => {
    expect(() =>
      parseAccuracyDataset({
        version: 1,
        entries: [{ ...validEntry, condition: "hail" }],
      }),
    ).toThrow(/condition must be one of/);
  });

  it("rejects annotations that are unsorted or out of range", () => {
    expect(() =>
      parseAccuracyDataset({
        version: 1,
        entries: [
          {
            ...validEntry,
            annotation: [
              { xPercent: 60, yPercent: 30 },
              { xPercent: 20, yPercent: 40 },
            ],
          },
        ],
      }),
    ).toThrow(/sorted/);

    expect(() =>
      parseAccuracyDataset({
        version: 1,
        entries: [
          {
            ...validEntry,
            annotation: [
              { xPercent: 0, yPercent: 120 },
              { xPercent: 100, yPercent: 40 },
            ],
          },
        ],
      }),
    ).toThrow(/between 0 and 100/);
  });

  it("rejects a single-point annotation", () => {
    expect(() =>
      parseAccuracyDataset({
        version: 1,
        entries: [
          {
            ...validEntry,
            annotation: [{ xPercent: 50, yPercent: 40 }],
          },
        ],
      }),
    ).toThrow(/at least two points/);
  });

  it("rejects an app altitude without a physical reference", () => {
    expect(() =>
      parseAccuracyDataset({
        version: 1,
        entries: [{ ...validEntry, measuredAltitudeDegrees: 14 }],
      }),
    ).toThrow(/needs referenceAltitudeDegrees/);
  });
});
