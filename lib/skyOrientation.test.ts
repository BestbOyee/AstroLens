import { describe, expect, it } from "vitest";
import * as THREE from "three";

import {
  IDENTITY_QUATERNION,
  multiplyQuaternions,
  quaternionAngleDegrees,
  quaternionFromBasis,
  quaternionToView,
  quaternionUpDirection,
  quaternionViewDirection,
  slerpQuaternions,
  smoothQuaternion,
  yawPitchQuaternion,
} from "@/lib/skyOrientation";

function toThree(q: { x: number; y: number; z: number; w: number }) {
  return new THREE.Quaternion(q.x, q.y, q.z, q.w);
}

describe("yawPitchQuaternion", () => {
  it("is the identity facing north with a level camera", () => {
    const q = yawPitchQuaternion(0, 0);

    expect(q.x).toBeCloseTo(0, 12);
    expect(q.y).toBeCloseTo(0, 12);
    expect(q.z).toBeCloseTo(0, 12);
    expect(q.w).toBeCloseTo(1, 12);
  });

  it("matches Three's lookAt for ordinary angles", () => {
    for (const yaw of [0, 37, 90, 180, 270, 359]) {
      for (const pitch of [-60, -20, 0, 25, 74]) {
        const q = yawPitchQuaternion(yaw, pitch);
        const direction = quaternionViewDirection(q);
        const matrix = new THREE.Matrix4().lookAt(
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(direction.x, direction.y, direction.z),
          new THREE.Vector3(0, 1, 0),
        );
        const expected = new THREE.Quaternion().setFromRotationMatrix(matrix);

        expect(quaternionAngleDegrees(q, {
          x: expected.x,
          y: expected.y,
          z: expected.z,
          w: expected.w,
        })).toBeLessThan(1e-4);
      }
    }
  });

  it("stays defined at the zenith and nadir", () => {
    for (const pitch of [90, -90]) {
      const q = yawPitchQuaternion(141, pitch);
      const forward = quaternionViewDirection(q);
      const up = quaternionUpDirection(q);
      const dot =
        forward.x * up.x + forward.y * up.y + forward.z * up.z;

      expect(quaternionToView(q).pitch).toBeCloseTo(pitch, 10);
      expect(Math.abs(dot)).toBeLessThan(1e-9);
      expect(Number.isFinite(q.w)).toBe(true);
    }
  });

  it("keeps east on the right when looking north", () => {
    const q = yawPitchQuaternion(0, 0);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(toThree(q));

    expect(right.x).toBeCloseTo(1, 12);
    expect(right.y).toBeCloseTo(0, 12);
    expect(right.z).toBeCloseTo(0, 12);
  });
});

describe("quaternionToView", () => {
  it("round-trips yaw and pitch", () => {
    for (const yaw of [0, 45, 135, 250, 359.5]) {
      for (const pitch of [-80, -15, 0, 40, 85]) {
        const view = quaternionToView(yawPitchQuaternion(yaw, pitch));

        expect(view.yaw).toBeCloseTo(yaw, 8);
        expect(view.pitch).toBeCloseTo(pitch, 8);
      }
    }
  });

  it("normalizes a wrapped yaw", () => {
    expect(quaternionToView(yawPitchQuaternion(-90, 0)).yaw).toBeCloseTo(270, 8);
    expect(quaternionToView(yawPitchQuaternion(450, 0)).yaw).toBeCloseTo(90, 8);
  });
});

describe("quaternionFromBasis", () => {
  it("recovers an identity basis", () => {
    const q = quaternionFromBasis(
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 },
    );

    expect(q).toEqual(IDENTITY_QUATERNION);
  });

  it("matches the yaw/pitch quaternion for its own basis", () => {
    const yaw = 63;
    const pitch = -12;
    const q = yawPitchQuaternion(yaw, pitch);
    const rotation = toThree(q);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rotation);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rotation);
    const back = new THREE.Vector3(0, 0, 1).applyQuaternion(rotation);

    expect(
      quaternionAngleDegrees(
        q,
        quaternionFromBasis(right, up, back),
      ),
    ).toBeLessThan(1e-9);
  });
});

describe("rotateVector / quaternionViewDirection", () => {
  it("matches Three for a known orientation", () => {
    const q = yawPitchQuaternion(210, 33);
    const three = toThree(q);
    const direction = quaternionViewDirection(q);
    const expected = new THREE.Vector3(0, 0, -1).applyQuaternion(three);

    expect(direction.x).toBeCloseTo(expected.x, 12);
    expect(direction.y).toBeCloseTo(expected.y, 12);
    expect(direction.z).toBeCloseTo(expected.z, 12);
  });
});

describe("slerp and smoothing", () => {
  it("interpolates along the short arc across north", () => {
    const from = yawPitchQuaternion(359, 0);
    const to = yawPitchQuaternion(1, 0);
    const middle = slerpQuaternions(from, to, 0.5);
    const view = quaternionToView(middle);

    // Halfway between 359° and 1° is north, not south.
    expect(Math.min(view.yaw, 360 - view.yaw)).toBeLessThan(0.001);
    expect(quaternionAngleDegrees(from, to)).toBeCloseTo(2, 6);
  });

  it("never overshoots the target", () => {
    const from = yawPitchQuaternion(0, 0);
    const to = yawPitchQuaternion(90, 20);

    for (const t of [0.1, 0.4, 0.9, 1]) {
      const point = slerpQuaternions(from, to, t);

      expect(quaternionAngleDegrees(from, point)).toBeLessThanOrEqual(
        quaternionAngleDegrees(from, to) + 1e-9,
      );
    }
  });

  it("reduces the error each frame and settles", () => {
    const target = yawPitchQuaternion(120, 35);
    let current = yawPitchQuaternion(0, 0);
    let previous = quaternionAngleDegrees(current, target);

    for (let frame = 0; frame < 120; frame++) {
      current = smoothQuaternion(current, target, 1 / 60);
      const error = quaternionAngleDegrees(current, target);

      expect(error).toBeLessThanOrEqual(previous + 1e-9);
      previous = error;
    }

    expect(previous).toBeLessThan(0.05);
  });

  it("caps angular speed on a large jump", () => {
    const from = yawPitchQuaternion(0, 0);
    const to = yawPitchQuaternion(180, 0);
    const next = smoothQuaternion(from, to, 1 / 60, {
      maxDegreesPerSecond: 360,
    });

    // 360°/s × 1/60 s = 6° in this frame.
    expect(quaternionAngleDegrees(from, next)).toBeCloseTo(6, 4);
  });

  it("holds still for a non-positive frame time", () => {
    const from = yawPitchQuaternion(10, 10);
    const to = yawPitchQuaternion(200, -30);

    expect(smoothQuaternion(from, to, 0)).toEqual(from);
    expect(smoothQuaternion(from, to, -1)).toEqual(from);
  });
});

describe("multiplyQuaternions", () => {
  it("matches Three's multiplication order", () => {
    const a = yawPitchQuaternion(40, 10);
    const b = yawPitchQuaternion(15, -25);
    const product = multiplyQuaternions(a, b);
    const expected = toThree(a).multiply(toThree(b));

    expect(product.x).toBeCloseTo(expected.x, 10);
    expect(product.y).toBeCloseTo(expected.y, 10);
    expect(product.z).toBeCloseTo(expected.z, 10);
    expect(product.w).toBeCloseTo(expected.w, 10);
  });
});
