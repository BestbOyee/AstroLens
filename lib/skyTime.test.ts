import { describe, expect, it } from "vitest";

import {
  clampSkyTimeShift,
  formatSkyTimeShift,
  shiftSkyTime,
  SKY_TIME_SHIFT_LIMIT_MINUTES,
  SKY_TIME_SHIFT_STEP_MINUTES,
} from "@/lib/skyTime";

describe("sky time preview helpers", () => {
  it("keeps the shift inside the supported window", () => {
    expect(SKY_TIME_SHIFT_LIMIT_MINUTES).toBe(720);
    expect(SKY_TIME_SHIFT_STEP_MINUTES).toBe(15);
    expect(clampSkyTimeShift(-900)).toBe(-720);
    expect(clampSkyTimeShift(900)).toBe(720);
    expect(clampSkyTimeShift(Number.NaN)).toBe(0);
    expect(clampSkyTimeShift(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("shifts a date without mutating the original", () => {
    const now = new Date("2026-12-08T21:00:00.000Z");
    const preview = shiftSkyTime(now, 90);

    expect(preview.toISOString()).toBe("2026-12-08T22:30:00.000Z");
    expect(now.toISOString()).toBe("2026-12-08T21:00:00.000Z");
  });

  it("labels now, hours, and partial hours", () => {
    expect(formatSkyTimeShift(0)).toBe("Now");
    expect(formatSkyTimeShift(60)).toBe("+1h");
    expect(formatSkyTimeShift(75)).toBe("+1h 15m");
    expect(formatSkyTimeShift(-45)).toBe("-45m");
    expect(formatSkyTimeShift(720)).toBe("+12h");
  });

  it("clamps labels that exceed the slider", () => {
    expect(formatSkyTimeShift(1_000)).toBe("+12h");
    expect(formatSkyTimeShift(-1_000)).toBe("-12h");
  });

  it("rounds fractional minutes to a whole minute", () => {
    expect(clampSkyTimeShift(15.6)).toBe(16);
    expect(shiftSkyTime(new Date("2026-12-08T21:00:00.000Z"), 1.4).toISOString()).toBe(
      "2026-12-08T21:01:00.000Z",
    );
  });
});
