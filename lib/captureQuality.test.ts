import { describe, expect, it } from "vitest";

import {
  analyzeMotion,
  EMPTY_IMAGE_QUALITY,
  evaluateCaptureQuality,
  measureImageQuality,
  type CaptureOrientation,
  type DetectionQualityInput,
  type ImageQualityMetrics,
  type MotionMetrics,
  type MotionSample,
} from "@/lib/captureQuality";

const WIDTH = 240;
const HEIGHT = 135;

function createSkylinePixels(): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const boundary = Math.round(HEIGHT * 0.55);

  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const offset = (y * WIDTH + x) * 4;
      const sky = y < boundary;
      const base = sky ? 190 : 45;

      pixels[offset] = base;
      pixels[offset + 1] = sky ? 160 : 45;
      pixels[offset + 2] = sky ? 120 : 45;
      pixels[offset + 3] = 255;
    }
  }

  return pixels;
}

function boxBlur(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(pixels.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sums = [0, 0, 0];
      let count = 0;

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const sampleX = Math.max(0, Math.min(width - 1, x + dx));
          const sampleY = Math.max(0, Math.min(height - 1, y + dy));
          const offset = (sampleY * width + sampleX) * 4;

          sums[0] += pixels[offset];
          sums[1] += pixels[offset + 1];
          sums[2] += pixels[offset + 2];
          count++;
        }
      }

      const offset = (y * width + x) * 4;
      output[offset] = sums[0] / count;
      output[offset + 1] = sums[1] / count;
      output[offset + 2] = sums[2] / count;
      output[offset + 3] = 255;
    }
  }

  return output;
}

function solidPixels(value: number): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);

  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    const offset = i * 4;
    pixels[offset] = value;
    pixels[offset + 1] = value;
    pixels[offset + 2] = value;
    pixels[offset + 3] = 255;
  }

  return pixels;
}

const STABLE_MOTION: MotionMetrics = {
  sampleCount: 12,
  windowMs: 1_000,
  headingDeviationDegrees: 1,
  headingRateDegPerSec: 4,
  pitchRangeDegrees: 1,
  rollRangeDegrees: 1,
};

const UPRIGHT: CaptureOrientation = { pitch: 90, roll: 0 };

const ESTIMATED_DETECTION: DetectionQualityInput = {
  confidencePercent: 100,
  outcome: "detected",
  method: "segformer",
};

const GOOD_IMAGE: ImageQualityMetrics = {
  meanLuminance: 120,
  darkFraction: 0.02,
  clippedFraction: 0.01,
  sharpness: 4,
};

function samplesFrom(
  headings: number[],
  pitch: number | null = 90,
  roll: number | null = 0,
  stepMs = 100,
): MotionSample[] {
  return headings.map((heading, index) => ({
    timeMs: 1_000 + index * stepMs,
    heading,
    pitch,
    roll,
  }));
}

describe("measureImageQuality", () => {
  it("separates a sharp skyline from a blurred one", () => {
    const sharp = createSkylinePixels();
    const blurred = boxBlur(sharp, WIDTH, HEIGHT, 4);
    const blurredTwice = boxBlur(blurred, WIDTH, HEIGHT, 4);

    const sharpMetrics = measureImageQuality(sharp, WIDTH, HEIGHT);
    const blurredMetrics = measureImageQuality(
      blurredTwice,
      WIDTH,
      HEIGHT,
    );

    expect(sharpMetrics.meanLuminance).toBeGreaterThan(60);
    expect(sharpMetrics.clippedFraction).toBe(0);
    expect(sharpMetrics.sharpness).toBeGreaterThan(
      blurredMetrics.sharpness * 1.5,
    );
  });

  it("flags underexposed and overexposed frames", () => {
    const dark = measureImageQuality(
      solidPixels(0),
      WIDTH,
      HEIGHT,
    );
    const bright = measureImageQuality(
      solidPixels(255),
      WIDTH,
      HEIGHT,
    );

    expect(dark.meanLuminance).toBe(0);
    expect(dark.darkFraction).toBe(1);

    expect(bright.clippedFraction).toBe(1);
    expect(bright.darkFraction).toBe(0);
    expect(bright.sharpness).toBe(0);
  });

  it("returns empty metrics for invalid input", () => {
    expect(
      measureImageQuality(new Uint8ClampedArray(0), 0, 0),
    ).toEqual(EMPTY_IMAGE_QUALITY);
  });
});

describe("analyzeMotion", () => {
  it("accepts a stable heading", () => {
    const motion = analyzeMotion(
      samplesFrom([90, 90.4, 89.8, 90.1, 89.9]),
      1_000 + 4 * 100,
    );

    expect(motion).not.toBeNull();
    expect(motion!.headingDeviationDegrees).toBeLessThan(1);
    expect(motion!.headingRateDegPerSec).toBeLessThan(10);
    expect(motion!.pitchRangeDegrees).toBe(0);
  });

  it("handles headings that wrap around north", () => {
    const motion = analyzeMotion(
      samplesFrom([359, 0, 1, 359.5]),
      1_000 + 3 * 100,
    );

    expect(motion).not.toBeNull();
    expect(motion!.headingDeviationDegrees).toBeLessThan(2);
    expect(motion!.headingRateDegPerSec).toBeLessThan(20);
  });

  it("reports a rotating device", () => {
    const motion = analyzeMotion(
      samplesFrom([0, 20, 40, 60]),
      1_000 + 3 * 100,
    );

    expect(motion).not.toBeNull();
    expect(motion!.headingDeviationDegrees).toBeGreaterThan(25);
    expect(motion!.headingRateDegPerSec).toBeGreaterThan(80);
  });

  it("returns null without enough recent history", () => {
    expect(analyzeMotion(samplesFrom([90]), 1_000)).toBeNull();

    expect(
      analyzeMotion(
        [
          { timeMs: 0, heading: 90, pitch: 90, roll: 0 },
          { timeMs: 9_000, heading: 180, pitch: 90, roll: 0 },
        ],
        9_000,
      ),
    ).toBeNull();
  });
});

describe("evaluateCaptureQuality", () => {
  it("scores an ideal capture as good", () => {
    const quality = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: STABLE_MOTION,
      orientation: UPRIGHT,
      detection: ESTIMATED_DETECTION,
    });

    expect(quality.score).toBe(100);
    expect(quality.status).toBe("good");
    expect(quality.recaptureRecommended).toBe(false);
    expect(quality.issues).toEqual([]);
  });

  it("recommends a recapture for a dark, blurred, tilted capture", () => {
    const quality = evaluateCaptureQuality({
      image: {
        meanLuminance: 1,
        darkFraction: 0.95,
        clippedFraction: 0.6,
        sharpness: 0.05,
      },
      motion: {
        sampleCount: 8,
        windowMs: 1_000,
        headingDeviationDegrees: 45,
        headingRateDegPerSec: 200,
        pitchRangeDegrees: 25,
        rollRangeDegrees: 10,
      },
      orientation: { pitch: 0, roll: 0 },
      detection: {
        confidencePercent: 0,
        outcome: "uncertain",
        method: "on-device-heuristic",
      },
    });

    expect(quality.status).toBe("poor");
    expect(quality.recaptureRecommended).toBe(true);
    expect(quality.issues).toEqual(
      expect.arrayContaining([
        "Compass heading moved while capturing.",
        "The image is very dark; the skyline may be hard to detect.",
        "The image is overexposed; bright areas may hide the skyline.",
        "The image looks soft or blurry; hold still and recapture this direction.",
        "Skyline detection was uncertain for this image; recapture or verify it manually.",
      ]),
    );
  });

  it("degrades when motion history is missing", () => {
    const quality = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: null,
      orientation: UPRIGHT,
      detection: ESTIMATED_DETECTION,
    });

    expect(quality.factors.headingStability).toBe(0.5);
    expect(quality.issues).toContain(
      "Not enough motion history to confirm a stable heading; hold steady for a moment before capturing.",
    );
  });

  it("scores uncertain detection below confident detection", () => {
    const confident = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: STABLE_MOTION,
      orientation: UPRIGHT,
      detection: ESTIMATED_DETECTION,
    });

    const uncertain = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: STABLE_MOTION,
      orientation: UPRIGHT,
      detection: {
        confidencePercent: 10,
        outcome: "uncertain",
        method: "on-device-heuristic",
      },
    });

    expect(uncertain.score).toBeLessThan(confident.score);
    expect(uncertain.factors.detection).toBeLessThan(
      confident.factors.detection,
    );
    expect(uncertain.issues.join(" ")).toMatch(/uncertain/);
  });

  it("penalizes a phone lying flat", () => {
    const upright = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: STABLE_MOTION,
      orientation: UPRIGHT,
      detection: ESTIMATED_DETECTION,
    });

    const flat = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: STABLE_MOTION,
      orientation: { pitch: 0, roll: 0 },
      detection: ESTIMATED_DETECTION,
    });

    expect(flat.factors.orientation).toBe(0);
    expect(flat.score).toBeLessThan(upright.score);
    expect(flat.issues.join(" ")).toMatch(/upright/);
  });

  it("treats a failed skyline detection as a poor capture", () => {
    const quality = evaluateCaptureQuality({
      image: GOOD_IMAGE,
      motion: STABLE_MOTION,
      orientation: UPRIGHT,
      detection: {
        confidencePercent: 0,
        outcome: "failed",
        method: "hybrid",
      },
    });

    expect(quality.status).toBe("poor");
    expect(quality.score).toBeLessThanOrEqual(40);
    expect(quality.recaptureRecommended).toBe(true);
    expect(quality.issues.join(" ")).toMatch(/detection failed/);
  });

  it("keeps every factor and score in range", () => {
    const quality = evaluateCaptureQuality({
      image: {
        meanLuminance: -50,
        darkFraction: 2,
        clippedFraction: 2,
        sharpness: -10,
      },
      motion: STABLE_MOTION,
      orientation: { pitch: 90, roll: 0 },
      detection: {
        confidencePercent: 500,
        outcome: "detected",
        method: "segformer",
      },
    });

    expect(quality.score).toBeGreaterThanOrEqual(0);
    expect(quality.score).toBeLessThanOrEqual(100);

    for (const factor of Object.values(quality.factors)) {
      expect(factor).toBeGreaterThanOrEqual(0);
      expect(factor).toBeLessThanOrEqual(1);
    }
  });
});
