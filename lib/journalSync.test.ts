import { describe, expect, it } from "vitest";

import {
  fromJournalRow,
  mergeJournals,
  selectRowsToUpsert,
  toJournalRow,
} from "@/lib/journalSync";
import type { Observation } from "@/lib/observationJournal";

function makeObservation(overrides: Partial<Observation> = {}): Observation {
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
    notes: "Dust lane visible.",
    sketchDataUrl: null,
    createdAt: "2026-01-10T02:05:00.000Z",
    updatedAt: "2026-01-10T02:05:00.000Z",
    ...overrides,
  };
}

describe("journal row mapping", () => {
  it("maps a record to snake_case and back", () => {
    const observation = makeObservation({
      sketchDataUrl: "data:image/jpeg;base64,abc",
    });
    const row = toJournalRow(observation, "user-1", "user-1/obs-1.jpg");

    expect(row.user_id).toBe("user-1");
    expect(row.object_id).toBe("m31");
    expect(row.observed_at).toBe(observation.observedAt);
    expect(row.sketch_path).toBe("user-1/obs-1.jpg");
    expect(row.sketch_data_url).toBe(observation.sketchDataUrl);

    expect(fromJournalRow(row)).toEqual(observation);
  });

  it("falls back to unknown for unrecognized ratings", () => {
    const row = toJournalRow(makeObservation(), "user-1");
    const observation = fromJournalRow({
      ...row,
      seeing: "excellent-ish",
      transparency: "",
    });

    expect(observation.seeing).toBe("unknown");
    expect(observation.transparency).toBe("unknown");
  });
});

describe("mergeJournals", () => {
  it("keeps the newest copy of a record", () => {
    const local = makeObservation({
      updatedAt: "2026-01-11T00:00:00.000Z",
      notes: "local edit",
    });
    const remote = makeObservation({
      updatedAt: "2026-01-10T00:00:00.000Z",
      notes: "remote copy",
    });

    const merged = mergeJournals([local], [remote]);

    expect(merged).toHaveLength(1);
    expect(merged[0].notes).toBe("local edit");
  });

  it("keeps a newer remote copy", () => {
    const local = makeObservation({
      updatedAt: "2026-01-10T00:00:00.000Z",
      notes: "stale local",
    });
    const remote = makeObservation({
      updatedAt: "2026-01-12T00:00:00.000Z",
      notes: "newer remote",
    });

    const merged = mergeJournals([local], [remote]);

    expect(merged[0].notes).toBe("newer remote");
  });

  it("unions records that exist on only one side", () => {
    const merged = mergeJournals(
      [makeObservation({ id: "local-only" })],
      [makeObservation({ id: "remote-only" })],
    );

    expect(merged.map((entry) => entry.id).sort()).toEqual([
      "local-only",
      "remote-only",
    ]);
  });
});

describe("selectRowsToUpsert", () => {
  it("selects missing and newer records only", () => {
    const remote = [
      makeObservation({ id: "same", updatedAt: "2026-01-10T00:00:00.000Z" }),
      makeObservation({ id: "newer-remote", updatedAt: "2026-01-12T00:00:00.000Z" }),
    ];
    const local = [
      makeObservation({ id: "same", updatedAt: "2026-01-10T00:00:00.000Z" }),
      makeObservation({ id: "newer-remote", updatedAt: "2026-01-11T00:00:00.000Z" }),
      makeObservation({ id: "local-only", updatedAt: "2026-01-09T00:00:00.000Z" }),
      makeObservation({ id: "newer-local", updatedAt: "2026-01-13T00:00:00.000Z" }),
    ];

    const selected = selectRowsToUpsert(local, remote).map((entry) => entry.id);

    expect(selected.sort()).toEqual(["local-only", "newer-local"]);
  });
});
