import { describe, expect, it } from "vitest";

import {
  APP_SETTINGS_VERSION,
  DEFAULT_APP_SETTINGS,
  DEFAULT_PREFERENCES,
  activateProfile,
  applyPreset,
  migrateLegacySettings,
  parseAppSettings,
  parseProfiles,
  removeProfileFromSettings,
  resetPreferences,
  updateProfileInSettings,
  withCustomPreset,
  type ObservatoryProfile,
} from "@/lib/appSettings";

const profile: ObservatoryProfile = {
  id: "home",
  name: "Home",
  latitude: 40.7,
  longitude: -74,
  elevation: 10,
  bortleClass: 6,
  horizon: { points: [] },
  notes: "",
};

describe("app settings", () => {
  it("ships usable defaults without a confirmed location", () => {
    expect(DEFAULT_APP_SETTINGS.version).toBe(APP_SETTINGS_VERSION);
    expect(DEFAULT_APP_SETTINGS.locationConfirmed).toBe(false);
    expect(DEFAULT_APP_SETTINGS.profiles).toEqual([]);
    expect(DEFAULT_APP_SETTINGS.preferences.planetarium.limitingMagnitude).toBe(
      6,
    );
    expect(DEFAULT_APP_SETTINGS.preferences.units.distance).toBe("ly");
  });

  it("falls back per field instead of discarding a whole record", () => {
    const parsed = parseAppSettings({
      version: 2,
      location: { latitude: 51.5, longitude: -0.12, elevation: 20 },
      bortleClass: 99,
      telescopeId: "not-a-telescope",
      eyepieceId: "eyepiece-10",
      locationConfirmed: true,
      preferences: {
        planetarium: {
          limitingMagnitude: 99,
          starBrightness: 0.9,
          showStars: false,
          objectVisibility: { galaxies: false },
        },
        units: { distance: "pc", temperature: "kelvin" },
        accessibility: { textSize: "huge", reducedMotion: true },
      },
    });

    expect(parsed.location.latitude).toBe(51.5);
    expect(parsed.bortleClass).toBe(6);
    expect(parsed.telescopeId).toBeNull();
    expect(parsed.eyepieceId).toBe("eyepiece-10");
    expect(parsed.preferences.planetarium.limitingMagnitude).toBe(6);
    expect(parsed.preferences.planetarium.starBrightness).toBe(0.9);
    expect(parsed.preferences.planetarium.showStars).toBe(false);
    expect(parsed.preferences.planetarium.objectVisibility.galaxies).toBe(
      false,
    );
    expect(parsed.preferences.planetarium.objectVisibility.nebulae).toBe(true);
    expect(parsed.preferences.units.distance).toBe("pc");
    expect(parsed.preferences.units.temperature).toBe("c");
    expect(parsed.preferences.accessibility.textSize).toBe("normal");
    expect(parsed.preferences.accessibility.reducedMotion).toBe(true);
  });

  it("rejects out-of-range coordinates and malformed profiles", () => {
    const parsed = parseAppSettings({
      location: { latitude: 120, longitude: 0, elevation: 0 },
      profiles: [
        profile,
        { ...profile, id: "home", name: "Duplicate" },
        { ...profile, id: "bad", latitude: 200 },
        { ...profile, id: "", name: "No id" },
        { ...profile, id: "no-name", name: "   " },
      ],
      activeProfileId: "missing",
    });

    expect(parsed.location.latitude).toBe(DEFAULT_APP_SETTINGS.location.latitude);
    expect(parsed.profiles).toHaveLength(1);
    expect(parsed.profiles[0]?.id).toBe("home");
    expect(parsed.activeProfileId).toBeNull();
  });

  it("caps the number of saved profiles", () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      ...profile,
      id: `site-${index}`,
      name: `Site ${index}`,
    }));

    expect(parseProfiles(many)).toHaveLength(50);
  });

  it("migrates the old active site and keeps each saved horizon separate", () => {
    const migrated = migrateLegacySettings({
      observatory: {
        location: { latitude: 40.7, longitude: -74, elevation: 10 },
        horizon: {
          points: [{ azimuth: 0, altitude: 12, source: "manual" }],
        },
        bortleClass: 5,
        telescopeId: "dobsonian-8",
        eyepieceId: "eyepiece-10",
        locationConfirmed: true,
      },
      savedLocations: [
        {
          id: "home",
          name: "Home",
          latitude: 40.7,
          longitude: -74,
          elevation: 10,
        },
        {
          id: "dark",
          name: "Dark site",
          latitude: 44,
          longitude: -73,
          elevation: 500,
        },
      ],
    });

    expect(migrated.profiles).toHaveLength(2);
    expect(migrated.activeProfileId).toBe("home");
    expect(migrated.defaultProfileId).toBe("home");
    expect(migrated.profiles[0]?.horizon.points).toHaveLength(1);
    expect(migrated.profiles[1]?.horizon.points).toHaveLength(0);
    expect(migrated.profiles[1]?.bortleClass).toBe(5);
    expect(migrated.telescopeId).toBe("dobsonian-8");
    expect(migrated.eyepieceId).toBe("eyepiece-10");
  });

  it("creates a current-site profile when the old site was never saved", () => {
    const migrated = migrateLegacySettings({
      observatory: {
        location: { latitude: 35, longitude: 139, elevation: 40 },
        horizon: { points: [] },
        bortleClass: 7,
        locationConfirmed: true,
      },
      savedLocations: [],
    });

    expect(migrated.profiles).toHaveLength(1);
    expect(migrated.profiles[0]?.name).toBe("Current site");
    expect(migrated.activeProfileId).toBe(migrated.profiles[0]?.id);
  });

  it("does not promote the placeholder location during migration", () => {
    const migrated = migrateLegacySettings({
      observatory: {
        location: { latitude: 40.7128, longitude: -74.006, elevation: 10 },
        horizon: { points: [] },
        bortleClass: 6,
        locationConfirmed: false,
      },
      savedLocations: [],
    });

    expect(migrated.profiles).toEqual([]);
    expect(migrated.activeProfileId).toBeNull();
    expect(migrated.locationConfirmed).toBe(false);
  });

  it("applies presets and marks individual changes as custom", () => {
    const scientific = applyPreset(DEFAULT_PREFERENCES.planetarium, "scientific");

    expect(scientific.preset).toBe("scientific");
    expect(scientific.showEquatorialGrid).toBe(true);
    expect(scientific.limitingMagnitude).toBe(6.5);

    const custom = withCustomPreset({
      ...scientific,
      showGrid: false,
    });

    expect(custom.preset).toBe("custom");
    expect(custom.showGrid).toBe(false);
  });

  it("activates a profile and keeps its horizon with it", () => {
    const dark: ObservatoryProfile = {
      ...profile,
      id: "dark",
      name: "Dark site",
      latitude: 44,
      longitude: -73,
      bortleClass: 2,
      horizon: { points: [{ azimuth: 90, altitude: 20 }] },
    };
    const settings = {
      ...DEFAULT_APP_SETTINGS,
      profiles: [profile, dark],
    };
    const active = activateProfile(settings, dark);

    expect(active.activeProfileId).toBe("dark");
    expect(active.location.latitude).toBe(44);
    expect(active.bortleClass).toBe(2);
    expect(active.horizon.points).toHaveLength(1);
    expect(active.locationConfirmed).toBe(true);
  });

  it("keeps the working record in sync when the active profile is edited", () => {
    const settings = {
      ...DEFAULT_APP_SETTINGS,
      profiles: [profile],
      activeProfileId: "home",
      location: {
        latitude: profile.latitude,
        longitude: profile.longitude,
        elevation: profile.elevation,
      },
    };
    const updated = updateProfileInSettings(settings, "home", {
      bortleClass: 3,
      horizon: { points: [{ azimuth: 180, altitude: 15 }] },
    });

    expect(updated.bortleClass).toBe(3);
    expect(updated.horizon.points).toHaveLength(1);
    expect(updated.profiles[0]?.bortleClass).toBe(3);
  });

  it("clears active and default references when a profile is deleted", () => {
    const settings = {
      ...DEFAULT_APP_SETTINGS,
      profiles: [profile],
      activeProfileId: "home",
      defaultProfileId: "home",
    };
    const removed = removeProfileFromSettings(settings, "home");

    expect(removed.profiles).toEqual([]);
    expect(removed.activeProfileId).toBeNull();
    expect(removed.defaultProfileId).toBeNull();
  });

  it("resets presentation without touching the observing site", () => {
    const settings = {
      ...DEFAULT_APP_SETTINGS,
      location: { latitude: 10, longitude: 20, elevation: 30 },
      bortleClass: 2,
      preferences: {
        ...DEFAULT_PREFERENCES,
        planetarium: {
          ...DEFAULT_PREFERENCES.planetarium,
          limitingMagnitude: 4,
        },
      },
    };
    const reset = resetPreferences(settings);

    expect(reset.location).toEqual(settings.location);
    expect(reset.bortleClass).toBe(2);
    expect(reset.preferences).toEqual(DEFAULT_PREFERENCES);
  });
});

describe("preference validation", () => {
  it("clamps navigation values and rejects unknown modes", () => {
    const parsed = parseAppSettings({
      preferences: {
        navigation: {
          defaultMode: "teleport",
          lookSensitivity: 99,
          smoothing: 0,
          defaultFov: 10,
          initialDirection: "up",
          autoRecenter: false,
        },
      },
    });

    expect(parsed.preferences.navigation.defaultMode).toBe("manual");
    expect(parsed.preferences.navigation.lookSensitivity).toBe(1);
    expect(parsed.preferences.navigation.smoothing).toBe(0.12);
    expect(parsed.preferences.navigation.defaultFov).toBe(75);
    expect(parsed.preferences.navigation.initialDirection).toBe("north");
    expect(parsed.preferences.navigation.autoRecenter).toBe(false);
  });

  it("uses the active profile as the source of scientific inputs", () => {
    const parsed = parseAppSettings({
      profiles: [
        {
          ...profile,
          bortleClass: 2,
          horizon: { points: [{ azimuth: 90, altitude: 18 }] },
        },
      ],
      activeProfileId: "home",
      location: { latitude: 0, longitude: 0, elevation: 0 },
      horizon: { points: [] },
      bortleClass: 9,
      locationConfirmed: false,
    });

    expect(parsed.location.latitude).toBe(profile.latitude);
    expect(parsed.horizon.points).toHaveLength(1);
    expect(parsed.bortleClass).toBe(2);
    expect(parsed.locationConfirmed).toBe(true);
  });
});
