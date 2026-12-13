import { describe, expect, it } from "vitest";

import { astronomicalObjects } from "@/data/objects";
import {
  EYEPIECES,
  TELESCOPES,
} from "@/data/telescopes";
import { assessEquipment } from "@/lib/equipment";
import {
  assessWeather,
  getMoonInterference,
  type SunConditions,
  type WeatherAssessment,
} from "@/lib/observingConditions";
import { objectProfiles } from "@/lib/objectProfiles";
import { assessTarget } from "@/lib/recommendationModel";
import type {
  AstronomicalObject,
  MoonConditions,
  VisibilityProfile,
} from "@/types/astronomy";

const clearWeather = assessWeather({
  cloudCover: 0,
  relativeHumidity: 50,
  windSpeedKmh: 5,
  temperatureC: 14,
  visibilityKm: 30,
});

const nightSun: SunConditions = {
  altitude: -35,
  darknessFactor: 1,
  phase: "night",
  label: "Astronomical night",
};

const moonBelow: MoonConditions = {
  altitude: -10,
  azimuth: 180,
  illumination: 0.7,
  phase: "Waxing Gibbous",
  phaseAngleDegrees: 140,
};

function object(id: string) {
  const entry = astronomicalObjects.find((candidate) => candidate.id === id);
  if (!entry) throw new Error(`Missing test object ${id}`);
  return entry;
}

function profileFor(target: AstronomicalObject): VisibilityProfile {
  return objectProfiles[target.type] ?? objectProfiles.stars;
}

function targetInput({
  target,
  altitude,
  obstructionAltitude = 0,
  bortleClass = 4,
  weather = clearWeather,
  sun = nightSun,
  moon = moonBelow,
  telescope = null,
  eyepiece = null,
}: {
  target: AstronomicalObject;
  altitude: number;
  obstructionAltitude?: number;
  bortleClass?: number;
  weather?: WeatherAssessment;
  sun?: SunConditions;
  moon?: MoonConditions;
  telescope?: (typeof TELESCOPES)[number] | null;
  eyepiece?: (typeof EYEPIECES)[number] | null;
}) {
  const moonInterference = getMoonInterference(
    moon,
    { altitude, azimuth: 90 },
    target.type,
  );
  const equipment = assessEquipment({ object: target, telescope, eyepiece });

  return {
    object: target,
    altitude,
    obstructionAltitude,
    profile: profileFor(target),
    bortleClass,
    sun,
    weather,
    moon: moonInterference,
    equipment,
  };
}

describe("recommendation model", () => {
  it("hard-gates objects below the horizon", () => {
    const result = assessTarget(
      targetInput({ target: object("andromeda"), altitude: -2 }),
    );

    expect(result.visibilityStatus).toBe("below-horizon");
    expect(result.observable).toBe(false);
    expect(result.score).toBe(0);
  });

  it("hard-gates objects behind the measured horizon", () => {
    const result = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 12,
        obstructionAltitude: 18,
      }),
    );

    expect(result.visibilityStatus).toBe("blocked");
    expect(result.observable).toBe(false);
    expect(result.score).toBe(0);
    expect(result.mainLimitation).toContain("blocks the object");
  });

  it("distinguishes a low clearance from a favorable position", () => {
    const low = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 12,
        obstructionAltitude: 10,
      }),
    );
    const favorable = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 60,
      }),
    );

    expect(low.visibilityStatus).toBe("low");
    expect(low.score).toBeGreaterThan(0);
    expect(low.score).toBeLessThan(favorable.score);
    expect(low.limitations.join(" ")).toContain("Only");
  });

  it("rewards dark skies and penalizes a faint extended object", () => {
    const dark = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 55,
        bortleClass: 2,
      }),
    );
    const bright = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 55,
        bortleClass: 8,
      }),
    );

    expect(dark.score).toBeGreaterThan(bright.score);
    expect(bright.categoryScores.lightPollution).toBeLessThan(
      dark.categoryScores.lightPollution,
    );
  });

  it("ranks diffuse objects by surface brightness, not integrated magnitude", () => {
    const compact = assessTarget(
      targetInput({
        target: object("whirlpool-galaxy"),
        altitude: 55,
        bortleClass: 3,
      }),
    );
    const andromeda = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 55,
        bortleClass: 3,
      }),
    );
    const faint = assessTarget(
      targetInput({
        target: object("triangulum-galaxy"),
        altitude: 55,
        bortleClass: 3,
      }),
    );

    // M51 (SB ≈ 21.8) > M31 (≈ 22.2) > M33 (≈ 23.0) despite M33's relatively
    // bright integrated magnitude: the spread comes from surface brightness.
    expect(compact.categoryScores.lightPollution).toBeGreaterThan(
      andromeda.categoryScores.lightPollution,
    );
    expect(andromeda.categoryScores.lightPollution).toBeGreaterThan(
      faint.categoryScores.lightPollution + 10,
    );
    expect(faint.limitations.join(" ")).toContain("surface brightness");
  });

  it("does not charge star clusters for a smoothed mean surface brightness", () => {
    const bortleClass = 8;
    const cluster = assessTarget(
      targetInput({
        target: object("beehive-cluster"),
        altitude: 55,
        bortleClass,
      }),
    );
    const diffuse = assessTarget(
      targetInput({
        target: object("lagoon-nebula"),
        altitude: 55,
        bortleClass,
      }),
    );

    // Nearly the same derived surface brightness, but the cluster's light
    // resolves into stars, so only the object sensitivity separates them.
    expect(cluster.surfaceBrightness).not.toBeNull();
    expect(diffuse.surfaceBrightness).not.toBeNull();
    expect(
      Math.abs(cluster.surfaceBrightness! - diffuse.surfaceBrightness!),
    ).toBeLessThan(0.2);
    expect(cluster.categoryScores.lightPollution).toBeGreaterThan(70);
    expect(diffuse.categoryScores.lightPollution).toBeLessThan(45);
  });

  it("changes suitability with cloud cover and keeps missing weather explicit", () => {
    const clear = assessTarget(
      targetInput({ target: object("jupiter"), altitude: 55 }),
    );
    const partial = assessTarget(
      targetInput({
        target: object("jupiter"),
        altitude: 55,
        weather: assessWeather({
          cloudCover: 50,
          relativeHumidity: 55,
          windSpeedKmh: 6,
          temperatureC: 14,
          visibilityKm: 25,
        }),
      }),
    );
    const missing = assessTarget(
      targetInput({
        target: object("jupiter"),
        altitude: 55,
        weather: assessWeather(null),
      }),
    );

    expect(clear.score).toBeGreaterThan(partial.score);
    expect(missing.limitations.join(" ")).toContain("unavailable");
    expect(missing.score).toBeGreaterThan(0);
  });

  it("makes lunar interference target-dependent", () => {
    const moonClose: MoonConditions = {
      altitude: 45,
      azimuth: 180,
      illumination: 0.95,
      phase: "Full Moon",
      phaseAngleDegrees: 180,
    };
    const galaxy = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 40,
        moon: moonClose,
      }),
    );
    const planet = assessTarget(
      targetInput({
        target: object("jupiter"),
        altitude: 40,
        moon: moonClose,
      }),
    );

    expect(galaxy.categoryScores.moon).toBeLessThan(
      planet.categoryScores.moon,
    );
    expect(galaxy.limitations.join(" ")).toContain("Moon");
  });

  it("changes the score with telescope and eyepiece selection", () => {
    const starter = TELESCOPES.find(
      (telescope) => telescope.id === "starter-refractor",
    )!;
    const dobsonian = TELESCOPES.find(
      (telescope) => telescope.id === "dobsonian-8",
    )!;
    const eyepiece = EYEPIECES.find(
      (entry) => entry.id === "eyepiece-25",
    )!;
    const pleiades = object("pleiades");

    const nakedEye = assessTarget(
      targetInput({
        target: pleiades,
        altitude: 55,
      }),
    );
    const small = assessTarget(
      targetInput({
        target: pleiades,
        altitude: 55,
        telescope: starter,
        eyepiece,
      }),
    );
    const large = assessTarget(
      targetInput({
        target: pleiades,
        altitude: 55,
        telescope: dobsonian,
        eyepiece,
      }),
    );

    expect(nakedEye.categoryScores.equipment).toBeNull();
    expect(small.categoryScores.equipment).not.toBeNull();
    expect(small.score).not.toBe(large.score);
    expect(large.limitations.join(" ")).toContain("larger than");
  });

  it("never recommends unsafe unfiltered solar observing", () => {
    const result = assessTarget(
      targetInput({
        target: object("sun"),
        altitude: 35,
        sun: {
          altitude: 35,
          darknessFactor: 0.15,
          phase: "day",
          label: "Daylight",
        },
        weather: clearWeather,
      }),
    );

    expect(result.score).toBe(0);
    expect(result.safetyWarning).toContain("solar filter");
  });

  it("keeps geometry favorable while adding an equipment score", () => {
    const target = object("jupiter");
    const result = assessTarget(
      targetInput({
        target,
        altitude: 40,
        telescope: TELESCOPES[0],
        eyepiece: EYEPIECES[1],
      }),
    );

    expect(result.visibilityStatus).toBe("favorable");
    expect(result.categoryScores.equipment).not.toBeNull();
  });

  it("attributes the index to each factor in model order", () => {
    const result = assessTarget(
      targetInput({ target: object("andromeda"), altitude: 45 }),
    );
    const contributions = result.scoreContributions;

    expect(contributions).not.toBeNull();
    expect(contributions?.map((entry) => entry.key)).toEqual([
      "geometric",
      "position",
      "sky",
      "lightPollution",
      "moon",
      "equipment",
    ]);
    expect(
      contributions?.reduce((sum, entry) => sum + entry.pointsRemoved, 0),
    ).toBe(100 - result.score);
    expect(
      contributions?.every((entry) => entry.pointsRemoved >= 0),
    ).toBe(true);
  });

  it("charges a blocked target entirely to geometry", () => {
    const result = assessTarget(
      targetInput({
        target: object("andromeda"),
        altitude: 10,
        obstructionAltitude: 20,
      }),
    );

    expect(result.score).toBe(0);
    expect(result.scoreContributions?.[0]).toMatchObject({
      key: "geometric",
      pointsRemoved: 100,
    });
    expect(
      result.scoreContributions
        ?.slice(1)
        .every((entry) => entry.pointsRemoved === 0),
    ).toBe(true);
  });

  it("withholds an attribution when the solar safety override decides the index", () => {
    const result = assessTarget(
      targetInput({
        target: object("sun"),
        altitude: 35,
        sun: {
          altitude: 35,
          darknessFactor: 0.6,
          phase: "day",
          label: "Daylight",
        },
      }),
    );

    expect(result.score).toBe(0);
    expect(result.scoreContributions).toBeNull();
  });
});
