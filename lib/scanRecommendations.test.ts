import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { mergeReviewedHorizonMeasurements } from "@/lib/horizonScanIntegration";
import { assessLocalHorizon } from "@/lib/horizonVisibility";
import { buildObservingWindows } from "@/lib/observingWindows";
import {
  filterRecommendations,
  RECOMMENDATION_FILTERS,
} from "@/lib/recommendationCategories";
import {
  evaluateObservingReport,
  getObservingRecommendations,
} from "@/lib/recommendations";
import type {
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

const LOCATION: ObserverLocation = {
  latitude: 40.7128,
  longitude: -74.006,
  elevation: 10,
};

const DATE = new Date("2027-01-01T03:00:00Z");

const CLEAR_WEATHER = {
  cloudCover: 0,
  relativeHumidity: 50,
  windSpeedKmh: 5,
  temperatureC: 10,
  visibilityKm: 30,
};

const EMPTY: HorizonProfile = { points: [] };

function reportWith(horizon: HorizonProfile) {
  return evaluateObservingReport(
    astronomicalObjects,
    LOCATION,
    horizon,
    DATE,
    5,
    { weather: CLEAR_WEATHER },
  );
}

function andromedaAzimuth(): number {
  const report = reportWith(EMPTY);
  const andromeda = report.recommendations.find(
    (recommendation) => recommendation.object.id === "andromeda",
  )!;

  return andromeda.object.position.azimuth;
}

describe("approved scans reach the recommendation engine", () => {
  it("blocks a target when a reviewed scan records an obstruction", () => {
    const azimuth = andromedaAzimuth();
    const open = reportWith(EMPTY);
    const openAndromeda = open.recommendations.find(
      (recommendation) => recommendation.object.id === "andromeda",
    )!;
    const scanned = mergeReviewedHorizonMeasurements(
      EMPTY,
      [
        {
          azimuth,
          altitude: Math.min(
            89,
            openAndromeda.object.position.altitude + 5,
          ),
          quality: "good",
          uncertaintyDegrees: 1,
        },
      ],
      DATE,
    );
    const blocked = reportWith(scanned);
    const blockedAndromeda = blocked.recommendations.find(
      (recommendation) => recommendation.object.id === "andromeda",
    )!;

    expect(openAndromeda.observable).toBe(true);
    expect(blockedAndromeda.observable).toBe(false);
    expect(blockedAndromeda.visibilityStatus).toBe("blocked");
    expect(blockedAndromeda.localVisibility).toBe("blocked");
    expect(blockedAndromeda.score).toBe(0);
    expect(blockedAndromeda.horizon.hasHorizonData).toBe(true);
    expect(blockedAndromeda.horizon.confidence).toBe("medium");
    expect(
      getObservingRecommendations(
        astronomicalObjects,
        LOCATION,
        scanned,
        DATE,
        5,
        { weather: CLEAR_WEATHER },
      ).some((recommendation) => recommendation.object.id === "andromeda"),
    ).toBe(false);
  });

  it("updates immediately when the approved profile is replaced", () => {
    const azimuth = andromedaAzimuth();
    const open = reportWith(EMPTY);
    const altitude = open.recommendations.find(
      (recommendation) => recommendation.object.id === "andromeda",
    )!.object.position.altitude;
    const blocking = mergeReviewedHorizonMeasurements(
      EMPTY,
      [{ azimuth, altitude: Math.min(89, altitude + 5) }],
      DATE,
    );
    const cleared = mergeReviewedHorizonMeasurements(
      blocking,
      [{ azimuth, altitude: 0 }],
      DATE,
    );

    const blocked = reportWith(blocking).recommendations.find(
      (recommendation) => recommendation.object.id === "andromeda",
    )!;
    const reopened = reportWith(cleared).recommendations.find(
      (recommendation) => recommendation.object.id === "andromeda",
    )!;

    expect(blocked.visibilityStatus).toBe("blocked");
    expect(reopened.visibilityStatus).not.toBe("blocked");
    expect(reopened.observable).toBe(true);
  });

  it("keeps working with no scan and says the horizon is assumed clear", () => {
    const report = reportWith(EMPTY);

    expect(report.horizonCoverage.level).toBe("none");
    expect(report.horizonCoverage.summary).toContain("assumes a clear horizon");
    expect(
      report.recommendations.every(
        (recommendation) => recommendation.horizon.hasHorizonData === false,
      ),
    ).toBe(true);
    expect(
      report.recommendations.some((recommendation) => recommendation.observable),
    ).toBe(true);
  });

  it("marks wide-gap directions as low-confidence bounds", () => {
    const horizon: HorizonProfile = {
      points: [
        { azimuth: 0, altitude: 20 },
        { azimuth: 180, altitude: 20 },
      ],
    };
    const report = reportWith(horizon);
    const bounded = report.recommendations.filter(
      (recommendation) => recommendation.horizon.source === "bounded",
    );

    expect(report.horizonCoverage.level).toBe("partial");
    expect(report.horizonCoverage.boundedPercent).toBeGreaterThan(0);
    expect(bounded.length).toBeGreaterThan(0);
    expect(
      bounded.every(
        (recommendation) => recommendation.horizon.confidence === "low",
      ),
    ).toBe(true);
  });

  it("uses the profile that belongs to the active location", () => {
    const horizon: HorizonProfile = {
      points: [
        { azimuth: 0, altitude: 40 },
        { azimuth: 90, altitude: 40 },
        { azimuth: 180, altitude: 40 },
        { azimuth: 270, altitude: 40 },
      ],
    };
    const north = reportWith(horizon);
    const south = evaluateObservingReport(
      astronomicalObjects,
      { latitude: -33.86, longitude: 151.2, elevation: 10 },
      horizon,
      DATE,
      5,
      { weather: CLEAR_WEATHER },
    );
    const blockedIds = (report: typeof north) =>
      report.recommendations
        .filter((recommendation) => recommendation.localVisibility === "blocked")
        .map((recommendation) => recommendation.object.id)
        .sort();

    expect(blockedIds(north).length).toBeGreaterThan(0);
    expect(blockedIds(south).length).toBeGreaterThan(0);
    expect(blockedIds(north)).not.toEqual(blockedIds(south));
  });
});

describe("time-aware local visibility", () => {
  it("gives a currently blocked target a later observing window", () => {
    const open = reportWith(EMPTY);
    const rising = open.recommendations.find(
      (recommendation) =>
        recommendation.motion === "rising" &&
        recommendation.safetyWarning === null &&
        recommendation.object.position.altitude > 5 &&
        recommendation.object.position.altitude < 60,
    );

    expect(rising).toBeDefined();

    const azimuth = rising!.object.position.azimuth;
    const horizon: HorizonProfile = {
      points: [
        {
          azimuth,
          altitude: Math.min(89, rising!.object.position.altitude + 5),
        },
        { azimuth: (azimuth + 60) % 360, altitude: 0 },
      ],
    };
    const blockedReport = reportWith(horizon);
    const blocked = blockedReport.recommendations.find(
      (recommendation) => recommendation.object.id === rising!.object.id,
    )!;
    const windows = buildObservingWindows(
      astronomicalObjects,
      LOCATION,
      horizon,
      DATE,
      5,
      { weather: CLEAR_WEATHER, hours: 6 },
    );
    const window = windows.get(rising!.object.id) ?? null;

    expect(blocked.localVisibility).toBe("blocked");
    expect(blocked.observable).toBe(false);
    expect(window).not.toBeNull();
    expect(window!.startsNow).toBe(false);
    expect(window!.start.getTime()).toBeGreaterThan(DATE.getTime());

    const soon = filterRecommendations(
      blockedReport.recommendations,
      "soon",
      { windows },
    );
    const blockedOnly = filterRecommendations(
      blockedReport.recommendations,
      "blocked",
      { windows },
    );
    const visible = filterRecommendations(
      blockedReport.recommendations,
      "visible",
    );

    expect(soon.some((item) => item.object.id === rising!.object.id)).toBe(
      true,
    );
    expect(
      blockedOnly.some((item) => item.object.id === rising!.object.id),
    ).toBe(true);
    expect(visible.some((item) => item.object.id === rising!.object.id)).toBe(
      false,
    );
  });

  it("filters the single report without re-scoring", () => {
    const report = reportWith(EMPTY);
    const best = filterRecommendations(report.recommendations, "best");
    const visible = filterRecommendations(report.recommendations, "visible");
    const limited = filterRecommendations(report.recommendations, "visible", {
      limit: 2,
    });

    expect(best.every((item) => item.visibilityStatus === "favorable")).toBe(
      true,
    );
    expect(visible.every((item) => item.observable)).toBe(true);
    expect(visible.length).toBeGreaterThanOrEqual(best.length);
    expect(limited.length).toBeLessThanOrEqual(2);
    expect(RECOMMENDATION_FILTERS.map((filter) => filter.id)).toEqual([
      "best",
      "visible",
      "soon",
      "blocked",
    ]);
  });
});

describe("local horizon copy", () => {
  it("states the clearance with the actual direction", () => {
    const assessment = assessLocalHorizon(90, 30, {
      points: [
        { azimuth: 80, altitude: 10 },
        { azimuth: 100, altitude: 10 },
      ],
    });

    expect(assessment.summary).toContain("Visible: 20.0°");
    expect(assessment.summary).toContain("E");
  });
});
