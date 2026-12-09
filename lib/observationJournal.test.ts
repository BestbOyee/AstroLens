import { describe, expect, it } from "vitest";

import {
  buildObservation,
  computeJournalStats,
  filterObservations,
  localDateKey,
  parseObservations,
  sortObservations,
  type Observation,
  type ObservationDraft,
} from "@/lib/observationJournal";

const knownIds = new Set(["m31", "jupiter", "moon"]);

function makeObservation(
  overrides: Partial<Observation> = {},
): Observation {
  return {
    id: "obs-1",
    objectId: "m31",
    objectName: "Andromeda Galaxy",
    objectType: "galaxy",
    observedAt: "2026-01-10T02:00:00.000Z",
    latitude: 40.7,
    longitude: -74,
    telescopeId: "dob8",
    telescopeName: "8-inch Dobsonian",
    eyepieceId: "ep25",
    eyepieceName: "25 mm",
    magnification: 48,
    bortleClass: 6,
    cloudCover: 10,
    humidity: 55,
    windSpeedKmh: 4,
    seeing: "good",
    transparency: "fair",
    located: true,
    notes: "Dust lane visible with averted vision.",
    sketchDataUrl: null,
    createdAt: "2026-01-10T02:05:00.000Z",
    updatedAt: "2026-01-10T02:05:00.000Z",
    ...overrides,
  };
}

const draft: ObservationDraft = {
  objectId: "m31",
  observedAt: "2026-01-10T02:00:00.000Z",
  latitude: 40.7,
  longitude: -74,
  telescopeId: "dob8",
  telescopeName: "8-inch Dobsonian",
  eyepieceId: "ep25",
  eyepieceName: "25 mm",
  magnification: 48,
  bortleClass: 6,
  cloudCover: 10,
  humidity: 55,
  windSpeedKmh: 4,
  seeing: "good",
  transparency: "fair",
  located: true,
  notes: "Dust lane visible.",
  sketchDataUrl: null,
};

describe("parseObservations", () => {
  it("keeps valid records and normalizes timestamps", () => {
    const parsed = parseObservations(
      [
        {
          ...makeObservation(),
          observedAt: "2026-01-10T02:00:00Z",
        },
      ],
      knownIds,
    );

    expect(parsed).toHaveLength(1);
    expect(parsed[0].observedAt).toBe("2026-01-10T02:00:00.000Z");
    expect(parsed[0].objectName).toBe("Andromeda Galaxy");
  });

  it("drops unknown objects, duplicate ids, and malformed entries", () => {
    const parsed = parseObservations(
      [
        makeObservation({ id: "a" }),
        makeObservation({ id: "a" }),
        makeObservation({ id: "b", objectId: "not-in-catalog" }),
        makeObservation({ id: "c", observedAt: "not-a-date" }),
        { id: "d" },
        null,
        "nope",
      ],
      knownIds,
    );

    expect(parsed.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("rejects non-image sketch values and clamps Bortle class", () => {
    const parsed = parseObservations(
      [
        makeObservation({
          sketchDataUrl: "javascript:alert(1)",
          bortleClass: 42,
        }),
      ],
      knownIds,
    );

    expect(parsed[0].sketchDataUrl).toBeNull();
    expect(parsed[0].bortleClass).toBe(6);
  });

  it("returns an empty list for non-array values", () => {
    expect(parseObservations(null, knownIds)).toEqual([]);
    expect(parseObservations({ id: "a" }, knownIds)).toEqual([]);
  });
});

describe("buildObservation", () => {
  it("copies the catalog name and type and stamps timestamps", () => {
    const observation = buildObservation(
      draft,
      { id: "m31", name: "Andromeda Galaxy", type: "galaxy" },
      "obs-9",
      1_700_000_000_000,
    );

    expect(observation.id).toBe("obs-9");
    expect(observation.objectName).toBe("Andromeda Galaxy");
    expect(observation.objectType).toBe("galaxy");
    expect(observation.createdAt).toBe(
      new Date(1_700_000_000_000).toISOString(),
    );
    expect(observation.updatedAt).toBe(observation.createdAt);
  });
});

describe("sortObservations", () => {
  it("returns newest first", () => {
    const sorted = sortObservations([
      makeObservation({ id: "old", observedAt: "2026-01-01T02:00:00.000Z" }),
      makeObservation({ id: "new", observedAt: "2026-02-01T02:00:00.000Z" }),
    ]);

    expect(sorted.map((entry) => entry.id)).toEqual(["new", "old"]);
  });
});

describe("filterObservations", () => {
  const observations = [
    makeObservation({ id: "a", objectId: "m31", objectType: "galaxy" }),
    makeObservation({
      id: "b",
      objectId: "jupiter",
      objectName: "Jupiter",
      objectType: "planet",
      telescopeName: null,
      telescopeId: null,
      observedAt: "2026-02-02T03:00:00.000Z",
      located: false,
      notes: "Too much turbulence.",
    }),
  ];

  it("matches object names and notes", () => {
    expect(
      filterObservations(observations, { query: "andromeda" }).map((o) => o.id),
    ).toEqual(["a"]);
    expect(
      filterObservations(observations, { query: "turbulence" }).map((o) => o.id),
    ).toEqual(["b"]);
  });

  it("filters by type, telescope, and located flag", () => {
    expect(
      filterObservations(observations, { type: "planet" }).map((o) => o.id),
    ).toEqual(["b"]);
    expect(
      filterObservations(observations, { telescope: "none" }).map((o) => o.id),
    ).toEqual(["b"]);
    expect(
      filterObservations(observations, { locatedOnly: true }).map((o) => o.id),
    ).toEqual(["a"]);
  });

  it("filters by local date range", () => {
    const from = localDateKey("2026-02-01T12:00:00.000Z");

    expect(
      filterObservations(observations, { from }).map((o) => o.id),
    ).toEqual(["b"]);
  });
});

describe("computeJournalStats", () => {
  it("counts only recorded observations", () => {
    const stats = computeJournalStats([
      makeObservation({ id: "a", observedAt: "2026-01-10T15:00:00.000Z" }),
      makeObservation({ id: "b", observedAt: "2026-01-10T18:00:00.000Z" }),
      makeObservation({
        id: "c",
        objectId: "jupiter",
        objectName: "Jupiter",
        objectType: "planet",
        observedAt: "2026-02-10T15:00:00.000Z",
        telescopeName: null,
        located: false,
      }),
    ]);

    expect(stats.total).toBe(3);
    expect(stats.uniqueObjects).toBe(2);
    expect(stats.sessions).toBe(2);
    expect(stats.located).toBe(2);
    expect(stats.successRate).toBe(67);
    expect(stats.topObject).toEqual({
      id: "m31",
      name: "Andromeda Galaxy",
      count: 2,
    });
    expect(stats.topTelescope).toEqual({
      name: "8-inch Dobsonian",
      count: 2,
    });
    expect(stats.byCategory).toEqual([
      { type: "galaxy", count: 2 },
      { type: "planet", count: 1 },
    ]);
    expect(stats.byMonth).toEqual([
      { month: "2026-01", count: 2 },
      { month: "2026-02", count: 1 },
    ]);
  });

  it("returns empty statistics for an empty journal", () => {
    const stats = computeJournalStats([]);

    expect(stats.total).toBe(0);
    expect(stats.successRate).toBeNull();
    expect(stats.topObject).toBeNull();
    expect(stats.topTelescope).toBeNull();
  });
});
