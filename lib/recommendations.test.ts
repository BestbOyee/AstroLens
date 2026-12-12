
import { describe, it, expect } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import { EYEPIECES, TELESCOPES } from "@/data/telescopes";
import {
  evaluateObservingReport,
  getObservingRecommendations,
} from "@/lib/recommendations";
import { buildRecommendationCategories } from "@/lib/recommendationCategories";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

describe("getObservingRecommendations", () => {
  const location: ObserverLocation = {
    latitude: 40.7128,
    longitude: -74.006,
    elevation: 10,
  };

  const horizon: HorizonProfile = {
    points: [],
  };

  const fixedDate = new Date("2026-10-10T02:00:00Z");

  const objects: AstronomicalObject[] = [
    {
      id: "mars",
      name: "Mars",
      type: "planet",
      body: "Mars",
      bestViewingAltitude: 10,
      lightPollutionSensitivity: 0.25,
    },
    {
      id: "andromeda",
      name: "Andromeda Galaxy",
      type: "galaxy",
      rightAscension: 0.712,
      declination: 41.27,
      bestViewingAltitude: 25,
      lightPollutionSensitivity: 1,
    },
  ];

  it("returns recommendations in descending score order", () => {
    const results = getObservingRecommendations(
      objects,
      location,
      horizon,
      fixedDate,
      6
    );

    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].score).toBeGreaterThanOrEqual(
        results[i].score
      );
    }
  });

  it("only recommends objects above the horizon", () => {
    const results = getObservingRecommendations(
      objects,
      location,
      horizon,
      fixedDate,
      6
    );

    for (const result of results) {
      expect(result.object.position.altitude).toBeGreaterThan(0);
    }
  });

  it("returns a reasons array for every recommendation", () => {
    const results = getObservingRecommendations(
      objects,
      location,
      horizon,
      fixedDate,
      6
    );

    for (const result of results) {
      expect(Array.isArray(result.reasons)).toBe(true);
      expect(result.reasons.length).toBeGreaterThan(0);
    }
  });

  it("returns an empty array when the catalog is empty", () => {
    const results = getObservingRecommendations(
      [],
      location,
      horizon,
      fixedDate,
      6
    );

    expect(results).toEqual([]);
  });
});

describe("single observing report", () => {
  const location: ObserverLocation = {
    latitude: 40.7128,
    longitude: -74.006,
    elevation: 10,
  };
  const horizon: HorizonProfile = { points: [] };
  const date = new Date("2027-01-01T03:00:00Z");
  const clearWeather = {
    cloudCover: 0,
    relativeHumidity: 50,
    windSpeedKmh: 5,
    temperatureC: 10,
    visibilityKm: 30,
  };
  const cloudyWeather = {
    ...clearWeather,
    cloudCover: 90,
  };
  const eyepiece = EYEPIECES.find(
    (entry) => entry.id === "eyepiece-25",
  )!;
  const starter = TELESCOPES.find(
    (entry) => entry.id === "starter-refractor",
  )!;
  const dobsonian = TELESCOPES.find(
    (entry) => entry.id === "dobsonian-8",
  )!;

  function byId(
    report: ReturnType<typeof evaluateObservingReport>,
    id: string,
  ) {
    const result = report.recommendations.find(
      (recommendation) => recommendation.object.id === id,
    );
    if (!result) throw new Error(`Missing recommendation ${id}`);
    return result;
  }

  it("evaluates the whole catalog and exposes conditions once", () => {
    const report = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      { weather: clearWeather },
    );

    expect(report.recommendations).toHaveLength(astronomicalObjects.length);
    expect(report.conditions.sun.phase).toBe("night");
    expect(report.conditions.moon.illumination).toBeGreaterThanOrEqual(0);
    expect(report.conditions.weather.available).toBe(true);
    expect(
      report.recommendations.every(
        (recommendation) => recommendation.explanation.length > 0,
      ),
    ).toBe(true);
  });

  it("adds weather, Moon, transit, and equipment context to each result", () => {
    const report = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      {
        weather: clearWeather,
        telescope: starter,
        eyepiece,
      },
    );
    const andromeda = byId(report, "andromeda");

    expect(andromeda.weather.available).toBe(true);
    expect(andromeda.moon.factor).toBeGreaterThan(0);
    expect(andromeda.transit?.time).toBeInstanceOf(Date);
    expect(andromeda.transit?.minutesAway).toBeGreaterThanOrEqual(0);
    expect(andromeda.equipment.magnification).toBe(16);
    expect(andromeda.categoryScores.equipment).not.toBeNull();
  });

  it("reduces a target's score under heavy cloud cover", () => {
    const clear = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      { weather: clearWeather },
    );
    const cloudy = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      { weather: cloudyWeather },
    );

    expect(byId(clear, "andromeda").score).toBeGreaterThan(
      byId(cloudy, "andromeda").score,
    );
  });

  it("responds to location, horizon, and time changes", () => {
    const base = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      { weather: clearWeather },
    );
    const andromeda = byId(base, "andromeda");
    const moved = evaluateObservingReport(
      astronomicalObjects,
      { latitude: -33.86, longitude: 151.2, elevation: 10 },
      horizon,
      date,
      5,
      { weather: clearWeather },
    );
    const later = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      new Date(date.getTime() + 3 * 60 * 60 * 1000),
      5,
      { weather: clearWeather },
    );
    const blockedHorizon: HorizonProfile = {
      points: [
        {
          azimuth: andromeda.object.position.azimuth,
          altitude: Math.min(
            89,
            andromeda.object.position.altitude + 1,
          ),
        },
      ],
    };
    const blocked = evaluateObservingReport(
      astronomicalObjects,
      location,
      blockedHorizon,
      date,
      5,
      { weather: clearWeather },
    );

    expect(byId(moved, "andromeda").object.position.altitude).not.toBeCloseTo(
      andromeda.object.position.altitude,
      1,
    );
    expect(byId(later, "andromeda").object.position.altitude).not.toBeCloseTo(
      andromeda.object.position.altitude,
      1,
    );
    expect(byId(blocked, "andromeda").visibilityStatus).toBe("blocked");
    expect(byId(blocked, "andromeda").score).toBe(0);
  });

  it("changes the ranking when the telescope changes", () => {
    const starterReport = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      {
        weather: clearWeather,
        telescope: starter,
        eyepiece,
      },
    );
    const dobReport = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      {
        weather: clearWeather,
        telescope: dobsonian,
        eyepiece,
      },
    );
    const starterPleiades = byId(starterReport, "pleiades");
    const dobPleiades = byId(dobReport, "pleiades");

    expect(starterPleiades.equipment.trueFieldOfViewDegrees).toBeCloseTo(
      3.25,
      5,
    );
    expect(dobPleiades.equipment.trueFieldOfViewDegrees).toBeCloseTo(
      1.08,
      2,
    );
    expect(starterPleiades.score).toBeGreaterThan(dobPleiades.score);
    expect(dobPleiades.limitations.join(" ")).toContain("larger than");
  });

  it("keeps astronomical results when weather is unavailable", () => {
    const report = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
    );
    const andromeda = byId(report, "andromeda");

    expect(andromeda.weather.available).toBe(false);
    expect(andromeda.explanation.length).toBeGreaterThan(0);
    expect(andromeda.limitations.join(" ")).toContain("unavailable");
  });

  it("builds non-overflowing presentation categories from one report", () => {
    const report = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      5,
      { weather: clearWeather },
    );
    const categories = buildRecommendationCategories(
      report.recommendations,
      3,
    );

    expect(categories.bestNow.length).toBeLessThanOrEqual(3);
    expect(
      categories.planetary.every(
        (recommendation) =>
          recommendation.object.type === "planet" ||
          recommendation.object.type === "moon",
      ),
    ).toBe(true);
    expect(
      categories.deepSky.every((recommendation) =>
        ["galaxy", "nebula", "cluster"].includes(
          recommendation.object.type,
        ),
      ),
    ).toBe(true);
    expect(
      categories.upcoming.every(
        (recommendation) =>
          !recommendation.observable &&
          recommendation.safetyWarning === null,
      ),
    ).toBe(true);
    expect(
      categories.upcoming.some(
        (recommendation) => recommendation.object.id === "sun",
      ),
    ).toBe(false);
  });

  it("reaches excellent scores on a clear dark night", () => {
    const report = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      1,
      { weather: clearWeather },
    );
    const scores = report.recommendations.map((entry) => entry.score);

    expect(Math.max(...scores)).toBeGreaterThanOrEqual(90);
  });

  it("reads a clear suburban night as good, not compressed into the single digits", () => {
    const report = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      date,
      6,
      { weather: clearWeather },
    );
    const wellPlaced = report.recommendations
      .filter(
        (entry) => entry.observable && entry.object.position.altitude >= 30,
      )
      .map((entry) => entry.score)
      .sort((left, right) => right - left);

    expect(wellPlaced.length).toBeGreaterThan(2);
    expect(wellPlaced[0]).toBeGreaterThanOrEqual(65);
    expect(wellPlaced[1]).toBeGreaterThanOrEqual(45);
  });

  it("scales twilight by the target instead of flattening everything", () => {
    const twilight = evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      new Date("2026-12-12T21:40:00Z"),
      6,
      { weather: clearWeather },
    );
    const moon = byId(twilight, "moon");
    const andromeda = byId(twilight, "andromeda");

    expect(twilight.conditions.sun.phase).toBe("civil-twilight");
    expect(moon.score).toBeGreaterThanOrEqual(50);
    expect(andromeda.score).toBeLessThanOrEqual(20);
    expect(moon.score).toBeGreaterThan(andromeda.score * 2);
  });
});
