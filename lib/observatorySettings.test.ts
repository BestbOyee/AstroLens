import { describe, expect, it } from "vitest";

import {
  DEFAULT_OBSERVATORY_SETTINGS,
  parseObservatorySettings,
} from "@/lib/observatorySettings";

describe("parseObservatorySettings", () => {
  it("returns the shipped defaults for a missing or non-record value", () => {
    expect(parseObservatorySettings(undefined)).toEqual(
      DEFAULT_OBSERVATORY_SETTINGS,
    );
    expect(parseObservatorySettings(null)).toEqual(
      DEFAULT_OBSERVATORY_SETTINGS,
    );
    expect(parseObservatorySettings([1, 2])).toEqual(
      DEFAULT_OBSERVATORY_SETTINGS,
    );
  });

  it("keeps a valid stored record", () => {
    const stored = {
      location: { latitude: 51.5, longitude: -0.12, elevation: 30 },
      horizon: {
        points: [{ azimuth: 90, altitude: 12, measurement: null }],
      },
      bortleClass: 4,
      telescopeId: "dobsonian-8",
      eyepieceId: "eyepiece-25",
      locationConfirmed: true,
    };

    expect(parseObservatorySettings(stored)).toMatchObject({
      location: { latitude: 51.5, longitude: -0.12, elevation: 30 },
      bortleClass: 4,
      telescopeId: "dobsonian-8",
      eyepieceId: "eyepiece-25",
      locationConfirmed: true,
    });
    expect(parseObservatorySettings(stored).horizon.points).toHaveLength(1);
  });

  it("falls back per field instead of wiping the record", () => {
    const parsed = parseObservatorySettings({
      location: { latitude: 200, longitude: 10, elevation: 5 },
      bortleClass: 12,
      telescopeId: "not-a-telescope",
      eyepieceId: "not-an-eyepiece",
      locationConfirmed: "yes",
    });

    expect(parsed.location).toEqual(DEFAULT_OBSERVATORY_SETTINGS.location);
    expect(parsed.bortleClass).toBe(6);
    expect(parsed.telescopeId).toBe(
      DEFAULT_OBSERVATORY_SETTINGS.telescopeId,
    );
    expect(parsed.eyepieceId).toBe(DEFAULT_OBSERVATORY_SETTINGS.eyepieceId);
    expect(parsed.locationConfirmed).toBe(false);
  });

  it("keeps a known telescope and a null naked-eye selection", () => {
    expect(
      parseObservatorySettings({ telescopeId: null }).telescopeId,
    ).toBeNull();
  });

  it("only confirms the location on an explicit true", () => {
    expect(
      parseObservatorySettings({ locationConfirmed: 1 }).locationConfirmed,
    ).toBe(false);
    expect(
      parseObservatorySettings({ locationConfirmed: true }).locationConfirmed,
    ).toBe(true);
  });
});
