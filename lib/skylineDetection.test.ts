import { describe, expect, it } from "vitest";

import {
  combineSkylineCandidates,
  type SkylineCandidate,
} from "@/lib/skylineDetection";

function candidate(
  overrides: Partial<SkylineCandidate> = {},
): SkylineCandidate {
  return {
    outcome: "detected",
    method: "segformer",
    obstructionPercent: 30,
    skylineYPercent: 70,
    confidencePercent: 80,
    detectedColumnsPercent: 80,
    ...overrides,
  };
}

describe("combineSkylineCandidates", () => {
  it("reports failure when both detectors fail, never open sky", () => {
    const result = combineSkylineCandidates(null, null);

    expect(result.outcome).toBe("failed");
    expect(result.obstructionPercent).toBe(0);
    expect(result.skylineYPercent).toBe(100);

    expect(
      combineSkylineCandidates(null, candidate({ outcome: "failed" }))
        .outcome,
    ).toBe("failed");
  });

  it("uses the surviving detector when the other fails", () => {
    const openSky = combineSkylineCandidates(
      null,
      candidate({ outcome: "open-sky", method: "on-device-heuristic" }),
    );

    expect(openSky.outcome).toBe("open-sky");

    const detected = combineSkylineCandidates(
      candidate({ outcome: "failed" }),
      candidate({ method: "on-device-heuristic" }),
    );

    expect(detected.outcome).toBe("detected");
    expect(detected.method).toBe("on-device-heuristic");
  });

  it("confirms open sky when both detectors agree", () => {
    const result = combineSkylineCandidates(
      candidate({ outcome: "open-sky", confidencePercent: 90 }),
      candidate({ outcome: "open-sky", confidencePercent: 85 }),
    );

    expect(result.outcome).toBe("open-sky");
    expect(result.method).toBe("hybrid");
    expect(result.obstructionPercent).toBe(0);
    expect(result.confidencePercent).toBeGreaterThan(85);
  });

  it("boosts confidence when detections agree within tolerance", () => {
    const result = combineSkylineCandidates(
      candidate({ skylineYPercent: 70, confidencePercent: 80 }),
      candidate({
        skylineYPercent: 72,
        confidencePercent: 90,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("detected");
    expect(result.method).toBe("hybrid");
    expect(result.skylineYPercent).toBeGreaterThan(69);
    expect(result.skylineYPercent).toBeLessThan(73);
    expect(result.confidencePercent).toBeGreaterThan(90);
  });

  it("reduces confidence for a moderate disagreement", () => {
    const result = combineSkylineCandidates(
      candidate({ skylineYPercent: 70, confidencePercent: 90 }),
      candidate({
        skylineYPercent: 50,
        confidencePercent: 85,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("detected");
    expect(result.method).toBe("hybrid");
    expect(result.confidencePercent).toBeLessThanOrEqual(75);
  });

  it("flags a severe disagreement as uncertain", () => {
    const result = combineSkylineCandidates(
      candidate({ skylineYPercent: 80, confidencePercent: 95 }),
      candidate({
        skylineYPercent: 20,
        confidencePercent: 95,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("uncertain");
    expect(result.confidencePercent).toBeLessThanOrEqual(35);
  });

  it("marks open sky versus a real obstruction as uncertain", () => {
    const result = combineSkylineCandidates(
      candidate({ outcome: "open-sky", confidencePercent: 95 }),
      candidate({
        outcome: "detected",
        obstructionPercent: 40,
        confidencePercent: 85,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("uncertain");
    expect(result.method).toBe("hybrid");
  });

  it("accepts open sky and a negligible obstruction together", () => {
    const result = combineSkylineCandidates(
      candidate({ outcome: "open-sky", confidencePercent: 90 }),
      candidate({
        outcome: "detected",
        obstructionPercent: 2,
        confidencePercent: 80,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("open-sky");
    expect(result.obstructionPercent).toBe(0);
  });

  it("trusts a usable detection over an uncertain one", () => {
    const result = combineSkylineCandidates(
      candidate({ outcome: "detected", confidencePercent: 70 }),
      candidate({
        outcome: "uncertain",
        confidencePercent: 20,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("detected");
    expect(result.method).toBe("segformer");
    expect(result.confidencePercent).toBe(70);
  });

  it("reports uncertain when both detectors are uncertain", () => {
    const result = combineSkylineCandidates(
      candidate({ outcome: "uncertain", confidencePercent: 25 }),
      candidate({
        outcome: "uncertain",
        confidencePercent: 40,
        method: "on-device-heuristic",
      }),
    );

    expect(result.outcome).toBe("uncertain");
    expect(result.method).toBe("hybrid");
    expect(result.confidencePercent).toBe(40);
  });

  it("clamps confidence to 0–100", () => {
    const result = combineSkylineCandidates(
      candidate({ outcome: "open-sky", confidencePercent: 140 }),
      candidate({ outcome: "open-sky", confidencePercent: 140 }),
    );

    expect(result.confidencePercent).toBe(100);
  });
});
