import { describe, expect, it } from "vitest";

import {
  applyCalibratedSuggestions,
  applyOpenSkySuggestions,
  buildReviewMeasurements,
  buildReviewStates,
  filterReviewStates,
  parseReviewAltitude,
  reviewFlag,
  reviewPriority,
  sortReviewStates,
  summarizeReview,
  type ReviewFrameLike,
} from "@/lib/horizonReview";

const CALIBRATED = {
  altitudeDegrees: 5.2,
  obstructionAltitudeDegrees: 5.2,
  uncertaintyDegrees: 1.1,
};

function frame(
  overrides: Partial<ReviewFrameLike> = {},
): ReviewFrameLike {
  return {
    azimuth: 0,
    capturedAt: "2026-12-07T12:00:00.000Z",
    obstruction: { outcome: "detected", confidencePercent: 80 },
    quality: { status: "good", recaptureRecommended: false },
    calibratedAltitude: CALIBRATED,
    ...overrides,
  };
}

describe("parseReviewAltitude", () => {
  it("treats blank input as skipped", () => {
    expect(parseReviewAltitude(undefined)).toEqual({ kind: "blank" });
    expect(parseReviewAltitude(null)).toEqual({ kind: "blank" });
    expect(parseReviewAltitude("")).toEqual({ kind: "blank" });
    expect(parseReviewAltitude("   ")).toEqual({ kind: "blank" });
  });

  it("accepts altitudes from 0 to 90", () => {
    expect(parseReviewAltitude("0")).toEqual({
      kind: "measurement",
      altitude: 0,
    });
    expect(parseReviewAltitude(" 45.5 ")).toEqual({
      kind: "measurement",
      altitude: 45.5,
    });
    expect(parseReviewAltitude("90")).toEqual({
      kind: "measurement",
      altitude: 90,
    });
  });

  it("rejects non-numeric and out-of-range input", () => {
    for (const raw of ["-0.1", "90.1", "abc", "Infinity", "1e2"]) {
      expect(parseReviewAltitude(raw), raw).toEqual({
        kind: "invalid",
      });
    }
  });
});

describe("reviewFlag", () => {
  it("flags a capture with no analysis", () => {
    expect(reviewFlag(frame({ obstruction: null }))).toBe(
      "no-analysis",
    );
  });

  it("flags failed and uncertain detections before quality", () => {
    expect(
      reviewFlag(
        frame({
          obstruction: { outcome: "failed", confidencePercent: 10 },
          quality: { status: "poor", recaptureRecommended: true },
        }),
      ),
    ).toBe("failed");

    expect(
      reviewFlag(
        frame({
          obstruction: { outcome: "uncertain", confidencePercent: 40 },
          quality: { status: "poor", recaptureRecommended: true },
        }),
      ),
    ).toBe("uncertain");
  });

  it("flags low capture quality on otherwise usable outcomes", () => {
    expect(
      reviewFlag(
        frame({
          quality: { status: "poor", recaptureRecommended: true },
        }),
      ),
    ).toBe("low-quality");

    expect(
      reviewFlag(
        frame({
          obstruction: { outcome: "open-sky", confidencePercent: 90 },
          quality: { status: "fair", recaptureRecommended: true },
        }),
      ),
    ).toBe("low-quality");
  });

  it("asks for confirmation of open sky and for manual entry when uncalibrated", () => {
    expect(
      reviewFlag(
        frame({
          obstruction: { outcome: "open-sky", confidencePercent: 95 },
          calibratedAltitude: null,
        }),
      ),
    ).toBe("open-sky-unconfirmed");

    expect(
      reviewFlag(frame({ calibratedAltitude: null })),
    ).toBe("uncalibrated");
  });

  it("accepts a good, calibrated detection", () => {
    expect(reviewFlag(frame())).toBeNull();
  });
});

describe("buildReviewStates", () => {
  it("sorts directions by azimuth and parses each input", () => {
    const states = buildReviewStates(
      [
        frame({
          azimuth: 350,
          capturedAt: "c",
          obstruction: { outcome: "open-sky", confidencePercent: 90 },
        }),
        frame({
          azimuth: 10,
          capturedAt: "a",
          obstruction: { outcome: "failed", confidencePercent: 0 },
        }),
        frame({ azimuth: 180, capturedAt: "b" }),
      ],
      {
        a: "12.5",
        b: "not a number",
      },
    );

    expect(states.map((state) => state.frame.capturedAt)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(states[0].isReady).toBe(true);
    expect(states[0].needsAttention).toBe(false);
    expect(states[1].isInvalid).toBe(true);
    expect(states[1].needsAttention).toBe(true);
    expect(states[2].decision.kind).toBe("blank");
    expect(states[2].needsAttention).toBe(true);
  });

  it("does not treat a skipped, unflagged direction as needing attention", () => {
    const states = buildReviewStates([frame()], {});

    expect(states[0].decision.kind).toBe("blank");
    expect(states[0].needsAttention).toBe(false);
    expect(states[0].isReady).toBe(false);
  });

  it("offers calibrated and open-sky suggestions only", () => {
    const states = buildReviewStates(
      [
        frame({ capturedAt: "detected" }),
        frame({
          capturedAt: "open",
          obstruction: {
            outcome: "open-sky",
            confidencePercent: 92,
          },
          calibratedAltitude: null,
        }),
        frame({
          capturedAt: "failed",
          obstruction: { outcome: "failed", confidencePercent: 0 },
          calibratedAltitude: null,
        }),
        frame({
          capturedAt: "uncalibrated",
          calibratedAltitude: null,
        }),
      ],
      {},
    );

    const byKey = new Map(
      states.map((state) => [state.frame.capturedAt, state]),
    );

    expect(byKey.get("detected")?.suggestedAltitude).toBe(5.2);
    expect(byKey.get("open")?.suggestedAltitude).toBe(0);
    expect(byKey.get("failed")?.suggestedAltitude).toBeNull();
    expect(byKey.get("uncalibrated")?.suggestedAltitude).toBeNull();
  });
});

describe("reviewPriority and sorting", () => {
  it("orders by capture severity, then azimuth", () => {
    const states = buildReviewStates(
      [
        frame({
          azimuth: 0,
          capturedAt: "clean",
        }),
        frame({
          azimuth: 20,
          capturedAt: "failed",
          obstruction: { outcome: "failed", confidencePercent: 0 },
        }),
        frame({
          azimuth: 10,
          capturedAt: "uncertain",
          obstruction: {
            outcome: "uncertain",
            confidencePercent: 40,
          },
        }),
        frame({
          azimuth: 5,
          capturedAt: "low",
          quality: { status: "poor", recaptureRecommended: true },
        }),
        frame({
          azimuth: 25,
          capturedAt: "open",
          obstruction: { outcome: "open-sky", confidencePercent: 90 },
          calibratedAltitude: null,
        }),
        frame({
          azimuth: 15,
          capturedAt: "uncalibrated",
          calibratedAltitude: null,
        }),
      ],
      {},
    );

    const ordered = sortReviewStates(states);

    expect(ordered.map((state) => state.frame.capturedAt)).toEqual([
      "failed",
      "uncertain",
      "low",
      "uncalibrated",
      "open",
      "clean",
    ]);
    expect(reviewPriority(ordered[0])).toBe(5);
    expect(reviewPriority(ordered[5])).toBe(0);
  });

  it("keeps a stable order while the observer types", () => {
    const frames = [
      frame({
        azimuth: 10,
        capturedAt: "uncertain",
        obstruction: { outcome: "uncertain", confidencePercent: 40 },
      }),
      frame({ azimuth: 20, capturedAt: "clean" }),
    ];

    const before = sortReviewStates(
      buildReviewStates(frames, {}),
    );
    const after = sortReviewStates(
      buildReviewStates(frames, { uncertain: "7.5" }),
    );

    expect(before.map((state) => state.frame.capturedAt)).toEqual([
      "uncertain",
      "clean",
    ]);
    expect(after.map((state) => state.frame.capturedAt)).toEqual([
      "uncertain",
      "clean",
    ]);
  });

  it("surfaces invalid input before capture severity", () => {
    const states = buildReviewStates(
      [
        frame({
          azimuth: 20,
          capturedAt: "failed",
          obstruction: { outcome: "failed", confidencePercent: 0 },
        }),
        frame({ azimuth: 10, capturedAt: "invalid" }),
      ],
      { invalid: "99" },
    );

    expect(
      sortReviewStates(states).map((state) => state.frame.capturedAt),
    ).toEqual(["invalid", "failed"]);
  });

  it("sorts by azimuth in azimuth mode", () => {
    const states = buildReviewStates(
      [
        frame({ azimuth: 300 }),
        frame({ azimuth: 20, capturedAt: "b" }),
        frame({ azimuth: 100, capturedAt: "c" }),
      ],
      {},
    );

    expect(
      sortReviewStates(states, "azimuth").map(
        (state) => state.frame.azimuth,
      ),
    ).toEqual([20, 100, 300]);
  });
});

describe("filtering and summary", () => {
  function mixedStates() {
    return buildReviewStates(
      [
        frame({ capturedAt: "ready" }),
        frame({
          capturedAt: "flagged",
          obstruction: { outcome: "failed", confidencePercent: 0 },
        }),
        frame({ capturedAt: "skipped" }),
        frame({ capturedAt: "invalid" }),
      ],
      {
        ready: "10",
        invalid: "99",
      },
    );
  }

  it("filters attention, ready, and all", () => {
    const states = mixedStates();

    expect(
      filterReviewStates(states, "attention").map(
        (state) => state.frame.capturedAt,
      ),
    ).toEqual(["flagged", "invalid"]);
    expect(
      filterReviewStates(states, "ready").map(
        (state) => state.frame.capturedAt,
      ),
    ).toEqual(["ready"]);
    expect(filterReviewStates(states, "all")).toHaveLength(4);
  });

  it("summarises save readiness and unresolved flags", () => {
    const summary = summarizeReview(mixedStates());

    expect(summary.total).toBe(4);
    expect(summary.measurements).toBe(1);
    expect(summary.invalid).toBe(1);
    expect(summary.skipped).toBe(2);
    expect(summary.flagged).toBe(1);
    expect(summary.unresolvedFlagged).toBe(1);
    expect(summary.attention).toBe(2);
    expect(summary.canSave).toBe(false);
  });

  it("allows saving only with a valid measurement and no invalid input", () => {
    expect(
      summarizeReview(
        buildReviewStates([frame({ capturedAt: "a" })], { a: "" }),
      ),
    ).toMatchObject({
      canSave: false,
      measurements: 0,
      invalid: 0,
    });

    expect(
      summarizeReview(
        buildReviewStates(
          [frame({ capturedAt: "a" })],
          { a: "4.2" },
        ),
      ),
    ).toMatchObject({
      canSave: true,
      measurements: 1,
      invalid: 0,
    });
  });
});

describe("buildReviewMeasurements", () => {
  it("returns only valid measurements with normalized azimuths", () => {
    const measurements = buildReviewMeasurements(
      buildReviewStates(
        [
          frame({ azimuth: 350, capturedAt: "a" }),
          frame({ azimuth: -10, capturedAt: "b" }),
          frame({ azimuth: 90, capturedAt: "c" }),
        ],
        {
          a: "1.5",
          b: "2.5",
          c: "bad",
        },
      ),
    );

    expect(measurements).toEqual([
      {
        azimuth: 350,
        altitude: 1.5,
        capturedAt: "a",
        quality: "good",
        uncertaintyDegrees: 1.1,
      },
      {
        azimuth: 350,
        altitude: 2.5,
        capturedAt: "b",
        quality: "good",
        uncertaintyDegrees: 1.1,
      },
    ]);
  });
});

describe("bulk suggestions", () => {
  it("applies calibrated values only to blank detected/uncertain rows", () => {
    const frames = [
      frame({ capturedAt: "blank" }),
      frame({
        capturedAt: "manual",
        calibratedAltitude: {
          ...CALIBRATED,
          obstructionAltitudeDegrees: 9.9,
        },
      }),
      frame({ capturedAt: "invalid" }),
      frame({
        capturedAt: "open",
        obstruction: { outcome: "open-sky", confidencePercent: 90 },
        calibratedAltitude: null,
      }),
      frame({
        capturedAt: "failed",
        obstruction: { outcome: "failed", confidencePercent: 0 },
        calibratedAltitude: null,
      }),
    ];
    const input = { manual: "3.0", invalid: "999" };

    const result = applyCalibratedSuggestions(frames, input);

    expect(result).toEqual({
      manual: "3.0",
      invalid: "999",
      blank: "5.2",
    });
    expect(result).not.toBe(input);
  });

  it("marks only blank open-sky rows as 0°", () => {
    const frames = [
      frame({
        capturedAt: "blank-open",
        obstruction: { outcome: "open-sky", confidencePercent: 90 },
        calibratedAltitude: null,
      }),
      frame({
        capturedAt: "manual-open",
        obstruction: { outcome: "open-sky", confidencePercent: 90 },
        calibratedAltitude: null,
      }),
      frame({ capturedAt: "detected" }),
    ];
    const input = { "manual-open": "4.0" };

    expect(applyOpenSkySuggestions(frames, input)).toEqual({
      "manual-open": "4.0",
      "blank-open": "0.0",
    });
  });
});
