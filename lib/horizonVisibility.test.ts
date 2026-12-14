import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { buildHorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import {
  assessLocalHorizon,
  assessLocalHorizonFromValues,
  buildObstructionCrossings,
  classifyLocalVisibility,
  describeObstructionCrossings,
  findObjectObstructionCrossings,
  getLocalVisibilityLabel,
  summarizeHorizonCoverage,
} from "@/lib/horizonVisibility";
import { evaluateObservingReport } from "@/lib/recommendations";
import type {
  HorizonPoint,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

const LOCATION: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const DATE = new Date("2026-10-10T02:00:00Z");

function point(azimuth: number, altitude: number): HorizonPoint {
  return { azimuth, altitude };
}

function profile(...points: HorizonPoint[]): HorizonProfile {
  return { points };
}

function sectorProfile(altitude: number): HorizonProfile {
  return profile(
    ...Array.from({ length: 24 }, (_, index) =>
      point(index * 15, altitude),
    ),
  );
}

describe("horizon coverage", () => {
  it("reports no measurements instead of confirmed open sky", () => {
    const coverage = summarizeHorizonCoverage(profile());

    expect(coverage.level).toBe("none");
    expect(coverage.hasMeasurements).toBe(false);
    expect(coverage.unknownPercent).toBe(100);
    expect(coverage.summary).toContain("assumes a clear horizon");
  });

  it("treats a full 24-direction scan as surveyed", () => {
    const coverage = summarizeHorizonCoverage(sectorProfile(12));

    expect(coverage.level).toBe("surveyed");
    expect(coverage.measuredDirections).toBe(24);
    expect(coverage.boundedPercent).toBe(0);
    expect(coverage.largestGapDegrees).toBe(15);
    expect(coverage.summary).toContain("24 measured directions");
  });

  it("flags wide gaps as inferred from the higher neighbour", () => {
    const coverage = summarizeHorizonCoverage(
      profile(point(0, 10), point(120, 8), point(240, 6)),
    );

    expect(coverage.level).toBe("partial");
    expect(coverage.boundedPercent).toBeGreaterThan(0);
    expect(coverage.summary).toContain("wider than 45°");
  });

  it("does not call a single measurement a survey", () => {
    const coverage = summarizeHorizonCoverage(profile(point(90, 20)));

    expect(coverage.level).toBe("partial");
    expect(coverage.summary).toContain("applied in every direction");
  });

  it("measures gaps across the 0°/360° boundary", () => {
    const twoPoints = summarizeHorizonCoverage(
      profile(point(350, 5), point(10, 5)),
    );
    const quarters = summarizeHorizonCoverage(
      profile(point(0, 5), point(90, 5), point(180, 5), point(270, 5)),
    );

    // Two points 20° apart leave the rest of the circle unmeasured.
    expect(twoPoints.largestGapDegrees).toBe(340);
    expect(quarters.largestGapDegrees).toBe(90);
  });
});

describe("local horizon assessment", () => {
  it("keeps the mathematical horizon distinct from an obstruction", () => {
    const below = assessLocalHorizon(90, -2, profile());
    const blocked = assessLocalHorizon(
      90,
      10,
      profile(point(0, 20), point(180, 20)),
    );

    expect(below.state).toBe("below-mathematical-horizon");
    expect(below.obstructionAltitude).toBe(0);
    expect(blocked.state).toBe("blocked");
    expect(blocked.obstructionAltitude).toBe(20);
  });

  it("uses an exact measured direction with high confidence", () => {
    const assessment = assessLocalHorizon(
      80,
      10,
      profile(point(80, 20), point(100, 0)),
    );

    expect(assessment.source).toBe("measured");
    expect(assessment.confidence).toBe("high");
    expect(assessment.state).toBe("blocked");
    expect(assessment.summary).toContain("20.0°");
  });

  it("labels interpolation between measurements as medium confidence", () => {
    const assessment = assessLocalHorizon(
      90,
      10,
      profile(point(80, 20), point(100, 0)),
    );

    expect(assessment.source).toBe("interpolated");
    expect(assessment.confidence).toBe("medium");
    expect(assessment.obstructionAltitude).toBeCloseTo(10, 6);
    expect(assessment.summary).toContain("interpolated");
  });

  it("labels a wide-gap bound as low confidence", () => {
    const assessment = assessLocalHorizon(
      90,
      20,
      profile(point(0, 30), point(180, 30)),
    );

    expect(assessment.source).toBe("bounded");
    expect(assessment.conservative).toBe(true);
    expect(assessment.confidence).toBe("low");
    expect(assessment.state).toBe("blocked");
    expect(assessment.summary).toContain("wider than 45°");
  });

  it("keeps a small clearance marginal instead of ideal", () => {
    const assessment = assessLocalHorizon(
      90,
      13,
      profile(point(0, 10), point(180, 10)),
    );

    expect(assessment.state).toBe("marginal");
    expect(assessment.clearanceDegrees).toBeCloseTo(3, 6);
    expect(assessment.summary).toContain("Too close");
  });

  it("doubles the margin where the profile is only a wide-gap bound", () => {
    const bounded = assessLocalHorizon(
      90,
      16,
      profile(point(0, 10), point(180, 10)),
    );
    const interpolated = assessLocalHorizon(
      90,
      16,
      profile(point(80, 10), point(100, 10)),
    );

    expect(bounded.state).toBe("marginal");
    expect(interpolated.state).toBe("clear");
  });

  it("interpolates across the 0°/360° boundary", () => {
    const assessment = assessLocalHorizon(
      0,
      10,
      profile(point(350, 4), point(10, 8)),
    );

    expect(assessment.source).toBe("interpolated");
    expect(assessment.obstructionAltitude).toBeCloseTo(6, 6);
    expect(assessment.azimuth).toBe(0);
  });

  it("assumes a clear horizon when no scan exists, and says so", () => {
    const assessment = assessLocalHorizon(45, 30, profile());

    expect(assessment.state).toBe("clear");
    expect(assessment.hasHorizonData).toBe(false);
    expect(assessment.confidence).toBe("unknown");
    expect(assessment.summary).toContain("No horizon scan is saved");
    expect(assessment.direction).toBe("NE");
  });

  it("classifies from precomputed values for legacy callers", () => {
    const assessment = assessLocalHorizonFromValues(12, 18);

    expect(assessment.state).toBe("blocked");
    expect(assessment.source).toBe("constant");
    expect(assessment.confidence).toBe("medium");
  });

  it("exposes stable labels for each state", () => {
    expect(getLocalVisibilityLabel("blocked")).toBe("Blocked by horizon");
    expect(getLocalVisibilityLabel("marginal")).toBe("Near horizon edge");
    expect(classifyLocalVisibility(10, 10)).toBe("blocked");
  });
});

describe("local obstruction crossings", () => {
  const horizon = profile(point(90, 10));

  it("finds when a rising target clears the obstruction", () => {
    const crossings = buildObstructionCrossings({
      positionAt: (date) => {
        const minutes = (date.getTime() - DATE.getTime()) / 60_000;
        return { altitude: -10 + (40 * minutes) / 360, azimuth: 90 };
      },
      date: DATE,
      horizon,
      hours: 6,
      stepMinutes: 10,
    });

    expect(crossings.clearNow).toBe(false);
    expect(crossings.clearsAt).not.toBeNull();
    // The 180-minute sample sits exactly on the obstruction, so the first
    // strictly clear sample is the next one.
    expect(
      (crossings.clearsAt!.getTime() - DATE.getTime()) / 60_000,
    ).toBe(190);
    expect(crossings.clearsDirection).toBe("E");
    expect(crossings.peakAltitude).toBeCloseTo(30, 6);
  });

  it("finds when a setting target drops behind the obstruction", () => {
    const crossings = buildObstructionCrossings({
      positionAt: (date) => {
        const minutes = (date.getTime() - DATE.getTime()) / 60_000;
        return { altitude: 20 - (25 * minutes) / 360, azimuth: 90 };
      },
      date: DATE,
      horizon,
      hours: 6,
      stepMinutes: 10,
    });

    expect(crossings.clearNow).toBe(true);
    expect(crossings.clearsAt).toBeNull();
    expect(
      (crossings.blockedAgainAt!.getTime() - DATE.getTime()) / 60_000,
    ).toBe(150);
    expect(crossings.setsAt).toBeNull();
  });

  it("reports a set time when there is no obstruction", () => {
    const crossings = buildObstructionCrossings({
      positionAt: (date) => {
        const minutes = (date.getTime() - DATE.getTime()) / 60_000;
        return { altitude: 20 - (25 * minutes) / 360, azimuth: 90 };
      },
      date: DATE,
      horizon: profile(),
      hours: 6,
      stepMinutes: 10,
    });

    expect(crossings.blockedAgainAt).toBeNull();
    expect(crossings.setsAt).not.toBeNull();
  });

  it("says a blocked target stays blocked for the whole window", () => {
    const crossings = buildObstructionCrossings({
      positionAt: () => ({ altitude: 5, azimuth: 90 }),
      date: DATE,
      horizon,
      hours: 6,
      stepMinutes: 10,
    });

    expect(crossings.clearsAt).toBeNull();
    expect(describeObstructionCrossings(crossings, DATE)).toContain(
      "Stays behind your local horizon",
    );
  });

  it("describes a later clearing with the direction and an approximate time", () => {
    const crossings = buildObstructionCrossings({
      positionAt: (date) => {
        const minutes = (date.getTime() - DATE.getTime()) / 60_000;
        return { altitude: -10 + (40 * minutes) / 360, azimuth: 90 };
      },
      date: DATE,
      horizon,
      hours: 6,
      stepMinutes: 10,
    });

    expect(describeObstructionCrossings(crossings, DATE)).toContain(
      "Clears your local horizon (E) around",
    );
  });

  it("wraps a catalog object through the same obstruction lookup", () => {
    const andromeda = astronomicalObjects.find(
      (object) => object.id === "andromeda",
    )!;
    const open = findObjectObstructionCrossings(
      andromeda,
      LOCATION,
      profile(),
      DATE,
    );
    const walled = findObjectObstructionCrossings(
      andromeda,
      LOCATION,
      profile(point(0, 90)),
      DATE,
    );

    expect(open.clearNow).toBe(true);
    expect(walled.clearNow).toBe(false);
    expect(walled.clearsAt).toBeNull();
  });
});

describe("planetarium and recommendation consistency", () => {
  it("draws the same obstruction the engine uses at every sampled azimuth", () => {
    const horizon = profile(
      point(0, 12),
      point(90, 4),
      point(180, 25),
      point(270, 8),
    );
    const silhouette = buildHorizonSilhouette(horizon);

    for (const sample of silhouette.samples) {
      const assessment = assessLocalHorizon(
        sample.azimuth,
        45,
        horizon,
      );

      expect(assessment.obstructionAltitude).toBeCloseTo(
        sample.altitude,
        6,
      );
      expect(assessment.source).toBe(sample.source);
    }
  });

  it("marks the same objects blocked in the report and the silhouette", () => {
    const horizon = profile(
      point(0, 40),
      point(90, 40),
      point(180, 40),
      point(270, 40),
    );
    const report = evaluateObservingReport(
      astronomicalObjects,
      LOCATION,
      horizon,
      DATE,
      5,
    );
    const silhouette = buildHorizonSilhouette(horizon);
    const blocked = report.recommendations.filter(
      (recommendation) => recommendation.localVisibility === "blocked",
    );

    expect(blocked.length).toBeGreaterThan(0);

    for (const recommendation of blocked) {
      const sample = silhouette.samples.find(
        (entry) =>
          Math.abs(entry.azimuth - recommendation.object.position.azimuth) <
          1.5,
      );

      expect(sample).toBeDefined();
      expect(sample!.altitude).toBeGreaterThanOrEqual(
        recommendation.object.position.altitude,
      );
    }
  });
});
