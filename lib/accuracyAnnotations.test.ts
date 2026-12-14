import { describe, expect, it } from "vitest";
import {
  mergeImportedAnnotations,
  parseStoredAnnotations,
  removeAnnotation,
  serializeAnnotations,
} from "./accuracyAnnotations";

const points = [
  { xPercent: 0, yPercent: 80 },
  { xPercent: 100, yPercent: 60 },
];

const store = (annotations: Record<string, unknown>) =>
  JSON.stringify({ version: 1, annotations });

describe("stored accuracy annotations", () => {
  it("reads a versioned record", () => {
    expect(parseStoredAnnotations(store({ "city-skyline": points }))).toEqual({
      "city-skyline": points,
    });
  });

  it("round-trips through the serializer", () => {
    const written = serializeAnnotations({ twilight: points });

    expect(parseStoredAnnotations(written)).toEqual({ twilight: points });
  });

  it("returns nothing for missing, malformed, or foreign records", () => {
    expect(parseStoredAnnotations(null)).toEqual({});
    expect(parseStoredAnnotations("{")).toEqual({});
    expect(parseStoredAnnotations(JSON.stringify({ version: 2 }))).toEqual({});
    expect(
      parseStoredAnnotations(JSON.stringify({ version: 1, annotations: [] })),
    ).toEqual({});
  });

  it("keeps a cleared entry as a null tombstone", () => {
    expect(parseStoredAnnotations(store({ sunset: null }))).toEqual({
      sunset: null,
    });
  });

  it("drops a single bad entry without losing the good ones", () => {
    const parsed = parseStoredAnnotations(
      store({
        good: points,
        single: [{ xPercent: 10, yPercent: 20 }],
        unsorted: [
          { xPercent: 50, yPercent: 20 },
          { xPercent: 10, yPercent: 30 },
        ],
        outOfRange: [
          { xPercent: 0, yPercent: 20 },
          { xPercent: 120, yPercent: 30 },
        ],
        notAnArray: "nope",
      }),
    );

    expect(parsed).toEqual({ good: points });
  });

  it("rejects an entry with an empty id", () => {
    expect(parseStoredAnnotations(store({ "  ": points }))).toEqual({});
  });
});

describe("importing annotations", () => {
  it("adds entries the store does not have", () => {
    const result = mergeImportedAnnotations(
      { twilight: points },
      { "city-skyline": points },
    );

    expect(result.added).toBe(1);
    expect(result.merged).toEqual({
      twilight: points,
      "city-skyline": points,
    });
  });

  it("never overwrites stored work, including a tombstone", () => {
    const result = mergeImportedAnnotations(
      { sunset: null },
      { sunset: points, twilight: points },
    );

    expect(result.added).toBe(1);
    expect(result.merged.sunset).toBeNull();
    expect(result.merged.twilight).toEqual(points);
  });

  it("reports zero when the file adds nothing", () => {
    const result = mergeImportedAnnotations({ twilight: points }, {});

    expect(result.added).toBe(0);
    expect(result.merged).toEqual({ twilight: points });
  });
});

describe("removing annotations", () => {
  it("deletes one entry and leaves the others", () => {
    expect(removeAnnotation({ a: points, b: points }, "a")).toEqual({
      b: points,
    });
  });

  it("returns the same object when the id is absent", () => {
    const stored = { a: points };

    expect(removeAnnotation(stored, "missing")).toBe(stored);
  });
});
