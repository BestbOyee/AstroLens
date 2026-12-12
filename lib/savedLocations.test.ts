import { describe, expect, it } from "vitest";

import {
  addSavedLocation,
  parseSavedLocations,
  removeSavedLocation,
  SAVED_LOCATIONS_LIMIT,
  type SavedLocation,
} from "@/lib/savedLocations";

const HOME: SavedLocation = {
  id: "home",
  name: " Home ",
  latitude: 40.7,
  longitude: -74,
  elevation: 10,
};

describe("saved locations", () => {
  it("rejects malformed stored entries instead of rendering them", () => {
    expect(parseSavedLocations(null)).toEqual([]);
    expect(
      parseSavedLocations([
        HOME,
        { ...HOME, id: "no-name", name: "   " },
        { ...HOME, id: "bad-lat", latitude: 120 },
        { ...HOME, id: "bad-lon", longitude: Number.NaN },
        "not a location",
      ]),
    ).toEqual([{ ...HOME, name: "Home" }]);
  });

  it("drops duplicate ids and entries past the limit", () => {
    const duplicated = parseSavedLocations([HOME, { ...HOME, name: "Copy" }]);

    expect(duplicated).toHaveLength(1);
    expect(duplicated[0].name).toBe("Home");

    const many = Array.from(
      { length: SAVED_LOCATIONS_LIMIT + 5 },
      (_, index): SavedLocation => ({
        ...HOME,
        id: `site-${index}`,
        name: `Site ${index}`,
      }),
    );

    expect(parseSavedLocations(many)).toHaveLength(SAVED_LOCATIONS_LIMIT);
  });

  it("appends a site and replaces a duplicate id instead of duplicating it", () => {
    const added = addSavedLocation([HOME], {
      ...HOME,
      id: "dark-site",
      name: "Dark site",
    });

    expect(added.map((location) => location.id)).toEqual([
      "home",
      "dark-site",
    ]);

    const replaced = addSavedLocation(added, {
      ...HOME,
      name: "Home, renamed",
    });

    expect(replaced).toHaveLength(2);
    expect(replaced.map((location) => location.id)).toEqual([
      "dark-site",
      "home",
    ]);
    expect(replaced[1].name).toBe("Home, renamed");
  });

  it("removes by id without touching the rest", () => {
    const remaining = removeSavedLocation(
      [HOME, { ...HOME, id: "dark-site", name: "Dark site" }],
      "home",
    );

    expect(remaining.map((location) => location.id)).toEqual(["dark-site"]);
  });

  it("refuses to grow past the stored limit", () => {
    const full = Array.from(
      { length: SAVED_LOCATIONS_LIMIT },
      (_, index): SavedLocation => ({
        ...HOME,
        id: `site-${index}`,
        name: `Site ${index}`,
      }),
    );

    expect(addSavedLocation(full, { ...HOME, id: "extra" })).toHaveLength(
      SAVED_LOCATIONS_LIMIT,
    );
  });
});
