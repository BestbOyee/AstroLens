import { describe, expect, it } from "vitest";
import * as THREE from "three";

import {
  MAX_VIEW_PITCH_DEGREES,
  clampViewPitch,
  compassLabel,
  horizonToVector,
  interpolateViewAngles,
  shortestAzimuthDelta,
  vectorToHorizon,
  viewDirection,
} from "@/lib/skyCoordinates";

describe("horizonToVector", () => {
  it("places the cardinal horizon directions in the right-handed EUS frame", () => {
    const north = horizonToVector(0, 0);
    const east = horizonToVector(0, 90);
    const south = horizonToVector(0, 180);
    const west = horizonToVector(0, 270);

    expect(north.x).toBeCloseTo(0, 12);
    expect(north.y).toBeCloseTo(0, 12);
    expect(north.z).toBeCloseTo(-1, 12);

    expect(east.x).toBeCloseTo(1, 12);
    expect(east.y).toBeCloseTo(0, 12);
    expect(east.z).toBeCloseTo(0, 12);

    expect(south.x).toBeCloseTo(0, 12);
    expect(south.y).toBeCloseTo(0, 12);
    expect(south.z).toBeCloseTo(1, 12);

    expect(west.x).toBeCloseTo(-1, 12);
    expect(west.y).toBeCloseTo(0, 12);
    expect(west.z).toBeCloseTo(0, 12);
  });

  it("places the zenith on +Y", () => {
    const zenith = horizonToVector(90, 123);

    expect(zenith.x).toBeCloseTo(0, 12);
    expect(zenith.y).toBeCloseTo(1, 12);
    expect(zenith.z).toBeCloseTo(0, 12);
  });

  it("keeps altitude above the horizon further out in radius", () => {
    const point = horizonToVector(30, 0, 100);

    expect(point.y).toBeCloseTo(50, 10);
    expect(point.z).toBeCloseTo(-86.6025403784, 6);
  });

  it("wraps azimuths outside 0–360", () => {
    expect(horizonToVector(0, 360).z).toBeCloseTo(-1, 12);
    expect(horizonToVector(0, -90).x).toBeCloseTo(-1, 12);
  });

  it("rejects non-finite positions and invalid ranges", () => {
    expect(() => horizonToVector(Number.NaN, 0)).toThrow();
    expect(() => horizonToVector(0, Number.POSITIVE_INFINITY)).toThrow();
    expect(() => horizonToVector(91, 0)).toThrow();
    expect(() => horizonToVector(-91, 0)).toThrow();
    expect(() => horizonToVector(0, 0, 0)).toThrow();
  });
});

describe("vectorToHorizon", () => {
  it("recovers altitude and azimuth across the dome", () => {
    const samples = [
      { altitude: 0, azimuth: 0 },
      { altitude: 0, azimuth: 90 },
      { altitude: 30, azimuth: 45 },
      { altitude: 72, azimuth: 300 },
      { altitude: -20, azimuth: 179 },
      { altitude: 90, azimuth: 200 },
    ];

    for (const sample of samples) {
      const recovered = vectorToHorizon(
        horizonToVector(sample.altitude, sample.azimuth, 100),
      );

      expect(recovered.altitude).toBeCloseTo(sample.altitude, 8);
      if (Math.abs(sample.altitude) < 89.999) {
        expect(recovered.azimuth).toBeCloseTo(sample.azimuth, 8);
      }
    }
  });

  it("ignores the vector length", () => {
    const short = vectorToHorizon({ x: 0.5, y: 0.5, z: 0.7071067812 });
    const long = vectorToHorizon({
      x: 500,
      y: 500,
      z: 707.1067812,
    });

    expect(short.altitude).toBeCloseTo(long.altitude, 8);
    expect(short.azimuth).toBeCloseTo(long.azimuth, 8);
  });

  it("rejects zero-length and non-finite vectors", () => {
    expect(() => vectorToHorizon({ x: 0, y: 0, z: 0 })).toThrow();
    expect(() =>
      vectorToHorizon({ x: Number.NaN, y: 1, z: 0 }),
    ).toThrow();
  });
});

describe("viewDirection", () => {
  it("is the same transform as a horizontal position", () => {
    expect(viewDirection(52, 18)).toEqual(horizonToVector(18, 52));
  });

  it("projects east to the right when looking north", () => {
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
    const direction = viewDirection(0, 0);
    const matrix = new THREE.Matrix4().lookAt(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(direction.x, direction.y, direction.z),
      new THREE.Vector3(0, 1, 0),
    );

    camera.quaternion.setFromRotationMatrix(matrix);
    camera.updateMatrixWorld(true);

    const eastPoint = horizonToVector(0, 90, 10);
    const northPoint = horizonToVector(0, 0, 10);
    const east = new THREE.Vector3(
      eastPoint.x,
      eastPoint.y,
      eastPoint.z,
    ).project(camera);
    const north = new THREE.Vector3(
      northPoint.x,
      northPoint.y,
      northPoint.z,
    ).project(camera);

    expect(east.x).toBeGreaterThan(0);
    expect(Math.abs(north.x)).toBeLessThan(1e-9);
  });

  it("projects clockwise azimuths to the right when looking east", () => {
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
    const direction = viewDirection(90, 0);
    const matrix = new THREE.Matrix4().lookAt(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(direction.x, direction.y, direction.z),
      new THREE.Vector3(0, 1, 0),
    );

    camera.quaternion.setFromRotationMatrix(matrix);
    camera.updateMatrixWorld(true);

    const rightPoint = horizonToVector(0, 120, 10);
    const leftPoint = horizonToVector(0, 60, 10);
    const right = new THREE.Vector3(
      rightPoint.x,
      rightPoint.y,
      rightPoint.z,
    ).project(camera);
    const left = new THREE.Vector3(
      leftPoint.x,
      leftPoint.y,
      leftPoint.z,
    ).project(camera);

    expect(right.x).toBeGreaterThan(0);
    expect(left.x).toBeLessThan(0);
  });
});

describe("shortestAzimuthDelta", () => {
  it("takes the short way across north and south", () => {
    expect(shortestAzimuthDelta(350, 10)).toBeCloseTo(20, 8);
    expect(shortestAzimuthDelta(10, 350)).toBeCloseTo(-20, 8);
    // A half turn is direction-agnostic; the range keeps −180°.
    expect(shortestAzimuthDelta(10, 190)).toBeCloseTo(-180, 8);
    expect(shortestAzimuthDelta(0, 90)).toBeCloseTo(90, 8);
  });

  it("normalizes both arguments first", () => {
    expect(shortestAzimuthDelta(-10, 370)).toBeCloseTo(20, 8);
    expect(shortestAzimuthDelta(720, 0)).toBeCloseTo(0, 8);
  });
});

describe("interpolateViewAngles", () => {
  it("moves along the shortest arc without wrapping the long way", () => {
    const middle = interpolateViewAngles(
      { yaw: 350, pitch: 10 },
      { yaw: 10, pitch: 30 },
      0.5,
    );

    expect(middle.yaw).toBeCloseTo(0, 8);
    expect(middle.pitch).toBeCloseTo(20, 8);
  });

  it("returns the endpoints exactly", () => {
    const from = { yaw: 42, pitch: -12 };
    const to = { yaw: 300, pitch: 64 };

    expect(interpolateViewAngles(from, to, 0)).toEqual(from);
    expect(interpolateViewAngles(from, to, 1).yaw).toBeCloseTo(300, 8);
    expect(interpolateViewAngles(from, to, 1).pitch).toBeCloseTo(64, 8);
  });

  it("clamps a progress value outside 0–1", () => {
    const from = { yaw: 0, pitch: 0 };
    const to = { yaw: 90, pitch: 45 };

    expect(interpolateViewAngles(from, to, -3).yaw).toBe(0);
    expect(interpolateViewAngles(from, to, 4).yaw).toBeCloseTo(90, 8);
    expect(interpolateViewAngles(from, to, Number.NaN).yaw).toBe(0);
  });

  it("keeps the destination azimuth normalized", () => {
    expect(
      interpolateViewAngles({ yaw: 0, pitch: 0 }, { yaw: 370, pitch: 0 }, 1)
        .yaw,
    ).toBeCloseTo(10, 8);
  });
});

describe("clampViewPitch", () => {
  it("reaches the zenith and nadir without exceeding them", () => {
    expect(MAX_VIEW_PITCH_DEGREES).toBe(90);
    expect(clampViewPitch(90)).toBe(MAX_VIEW_PITCH_DEGREES);
    expect(clampViewPitch(-90)).toBe(-MAX_VIEW_PITCH_DEGREES);
    expect(clampViewPitch(120)).toBe(MAX_VIEW_PITCH_DEGREES);
    expect(clampViewPitch(12)).toBe(12);
    expect(clampViewPitch(Number.NaN)).toBe(0);
  });

  it("supports a tighter limit", () => {
    expect(clampViewPitch(70, 45)).toBe(45);
    expect(clampViewPitch(-70, 45)).toBe(-45);
  });
});

describe("compassLabel", () => {
  it("maps the 16-wind rose", () => {
    expect(compassLabel(0)).toBe("N");
    expect(compassLabel(22.5)).toBe("NNE");
    expect(compassLabel(45)).toBe("NE");
    expect(compassLabel(90)).toBe("E");
    expect(compassLabel(180)).toBe("S");
    expect(compassLabel(270)).toBe("W");
    expect(compassLabel(348.75)).toBe("N");
  });

  it("normalizes out-of-range azimuths", () => {
    expect(compassLabel(360)).toBe("N");
    expect(compassLabel(-45)).toBe("NW");
  });
});
