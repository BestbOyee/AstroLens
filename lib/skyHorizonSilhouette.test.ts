import { describe, expect, it } from "vitest";

import {
  buildHorizonSilhouette,
  HORIZON_SAMPLE_STEP_DEGREES,
} from "@/lib/skyHorizonSilhouette";
import type { HorizonProfile } from "@/types/astronomy";

const measurement = {
  method: "scan" as const,
  measuredAt: "2026-10-09T21:15:00.000Z",
  reviewed: true,
  quality: "good" as const,
};

describe("buildHorizonSilhouette", () => {
  it("returns no geometry for an empty profile", () => {
    const silhouette = buildHorizonSilhouette({ points: [] });

    expect(silhouette.samples).toEqual([]);
    expect(silhouette.uncertaintyMarkers).toEqual([]);
    expect(silhouette.measuredDirections).toBe(0);
    expect(silhouette.hasSilhouette).toBe(false);
  });

  it("samples a continuous 360° profile from the same horizon engine", () => {
    const profile: HorizonProfile = {
      points: [
        { azimuth: 0, altitude: 5 },
        { azimuth: 30, altitude: 15 },
      ],
    };
    const silhouette = buildHorizonSilhouette(profile);

    expect(silhouette.samples).toHaveLength(
      360 / HORIZON_SAMPLE_STEP_DEGREES + 1,
    );
    expect(silhouette.samples[0].azimuth).toBe(0);
    expect(silhouette.samples.at(-1)?.azimuth).toBe(360);
    expect(silhouette.samples.at(-1)?.altitude).toBeCloseTo(5, 10);
    expect(silhouette.maxAltitude).toBe(15);
    expect(silhouette.hasSilhouette).toBe(true);

    const midpoint = silhouette.samples.find(
      (sample) => sample.azimuth === 15,
    );
    expect(midpoint?.altitude).toBeCloseTo(10, 10);
    expect(midpoint?.source).toBe("interpolated");
  });

  it("keeps exact measured directions and their uncertainty", () => {
    const profile: HorizonProfile = {
      points: [
        {
          azimuth: 90,
          altitude: 12,
          measurement: {
            ...measurement,
            uncertaintyDegrees: 1.5,
          },
        },
        { azimuth: 270, altitude: 8 },
      ],
    };
    const silhouette = buildHorizonSilhouette(profile);
    const measured = silhouette.samples.find(
      (sample) => sample.azimuth === 90,
    );

    expect(measured?.source).toBe("measured");
    expect(measured?.altitude).toBe(12);
    expect(measured?.uncertaintyDegrees).toBe(1.5);
    expect(silhouette.uncertaintyMarkers).toEqual([
      { azimuth: 90, altitude: 12, uncertaintyDegrees: 1.5 },
    ]);
  });

  it("marks a single measurement as a constant horizon", () => {
    const silhouette = buildHorizonSilhouette({
      points: [{ azimuth: 45, altitude: 7 }],
    });

    expect(silhouette.samples.every((sample) => sample.source === "constant")).toBe(
      true,
    );
    expect(silhouette.samples.every((sample) => sample.altitude === 7)).toBe(
      true,
    );
  });

  it("keeps the conservative bound across a wide gap", () => {
    const silhouette = buildHorizonSilhouette({
      points: [
        { azimuth: 0, altitude: 4 },
        { azimuth: 180, altitude: 22 },
      ],
    });
    const midpoint = silhouette.samples.find(
      (sample) => sample.azimuth === 90,
    );

    expect(midpoint?.altitude).toBe(22);
    expect(midpoint?.source).toBe("bounded");
  });

  it("does not put uncertainty on interpolated or bounded samples", () => {
    const silhouette = buildHorizonSilhouette({
      points: [
        {
          azimuth: 0,
          altitude: 4,
          measurement: { ...measurement, uncertaintyDegrees: 2 },
        },
        { azimuth: 180, altitude: 22 },
      ],
    });

    const interpolated = silhouette.samples.find(
      (sample) => sample.azimuth === 90,
    );

    expect(interpolated?.source).toBe("bounded");
    expect(interpolated?.uncertaintyDegrees).toBeNull();
  });

  it("has no drawn silhouette when every measured altitude is zero", () => {
    const silhouette = buildHorizonSilhouette({
      points: [{ azimuth: 0, altitude: 0 }],
    });

    expect(silhouette.measuredDirections).toBe(1);
    expect(silhouette.hasSilhouette).toBe(false);
  });
});
