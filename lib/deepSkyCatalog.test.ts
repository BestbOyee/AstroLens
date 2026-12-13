import { describe, expect, it } from "vitest";

import {
  DEEP_SKY_CATALOG_COUNTS,
  DEEP_SKY_CATALOG_SOURCE,
  IMPORTED_DEEP_SKY_OBJECTS,
} from "@/data/deepSkyObjects";
import { astronomicalObjects } from "@/data/objects";
import { getMeanSurfaceBrightness } from "@/lib/targetMetadata";

const CURATED_IDS = new Set([
  "andromeda",
  "triangulum-galaxy",
  "whirlpool-galaxy",
  "orion-nebula",
  "crab-nebula",
  "lagoon-nebula",
  "dumbbell-nebula",
  "ring-nebula",
  "pleiades",
  "beehive-cluster",
  "hercules-cluster",
  "omega-centauri",
  "47-tucanae",
]);

describe("imported Messier catalog", () => {
  it("records its source and version", () => {
    expect(DEEP_SKY_CATALOG_SOURCE.catalog).toBe("OpenNGC");
    expect(DEEP_SKY_CATALOG_SOURCE.equinox).toBe("J2000.0");
    expect(DEEP_SKY_CATALOG_SOURCE.license).toContain("CC BY-SA");
    expect(DEEP_SKY_CATALOG_SOURCE.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(DEEP_SKY_CATALOG_COUNTS.imported).toBe(
      IMPORTED_DEEP_SKY_OBJECTS.length,
    );
  });

  it("imports the supported Messier objects without duplicating curated ones", () => {
    expect(IMPORTED_DEEP_SKY_OBJECTS.length).toBeGreaterThan(90);

    const ids = new Set<string>();

    for (const object of IMPORTED_DEEP_SKY_OBJECTS) {
      expect(ids.has(object.id)).toBe(false);
      ids.add(object.id);
      expect(CURATED_IDS.has(object.id)).toBe(false);
      expect(["galaxy", "nebula", "cluster"]).toContain(object.type);
      expect(object.catalogIds?.[0]).toMatch(/^M\d+$/);
      expect(object.dataSource).toBe("OpenNGC");
      expect(object.description?.length).toBeGreaterThan(0);
    }
  });

  it("keeps published coordinates, sizes, and magnitudes in range", () => {
    for (const object of IMPORTED_DEEP_SKY_OBJECTS) {
      expect(object.rightAscension).toBeGreaterThanOrEqual(0);
      expect(object.rightAscension).toBeLessThan(24);
      expect(object.declination).toBeGreaterThanOrEqual(-90);
      expect(object.declination).toBeLessThanOrEqual(90);
      expect(object.magnitude).toBeGreaterThan(-2);
      expect(object.magnitude).toBeLessThan(13);
      expect(object.magnitudeBand).toMatch(/^[VB]$/);
      expect(object.angularWidthArcminutes).toBeGreaterThan(0);
      expect(object.angularSizeSource).toBe("OpenNGC");
      if (object.angularHeightArcminutes !== undefined) {
        expect(object.angularHeightArcminutes).toBeGreaterThan(0);
        expect(object.angularWidthArcminutes).toBeGreaterThanOrEqual(
          object.angularHeightArcminutes - 0.01,
        );
      }
    }
  });

  it("never merges two nights objects into one sky point", () => {
    const merged = [...astronomicalObjects];
    const toRadians = Math.PI / 180;

    for (let first = 0; first < merged.length; first++) {
      for (let second = first + 1; second < merged.length; second++) {
        const a = merged[first];
        const b = merged[second];
        if (
          a.rightAscension === undefined ||
          b.rightAscension === undefined ||
          a.declination === undefined ||
          b.declination === undefined
        ) {
          continue;
        }

        const deltaRa =
          Math.min(
            Math.abs(a.rightAscension - b.rightAscension),
            24 - Math.abs(a.rightAscension - b.rightAscension),
          ) *
          15 *
          Math.cos(((a.declination + b.declination) / 2) * toRadians);
        const deltaDec = a.declination - b.declination;

        expect(
          Math.hypot(deltaRa, deltaDec),
          `${a.id} / ${b.id}`,
        ).toBeGreaterThan(0.01);
      }
    }
  });

  it("derives a finite mean surface brightness for extended objects", () => {
    const andromedaLike = IMPORTED_DEEP_SKY_OBJECTS.find(
      (object) => object.id === "m63",
    );

    expect(andromedaLike).toBeDefined();
    expect(andromedaLike!.catalogIds).toContain("NGC 5055");

    const brightness = getMeanSurfaceBrightness(andromedaLike!);
    expect(brightness).not.toBeNull();
    expect(brightness!).toBeGreaterThan(19);
    expect(brightness!).toBeLessThan(25);
  });

  it("adds the imported objects to the single observing catalog", () => {
    const importedIds = new Set(
      IMPORTED_DEEP_SKY_OBJECTS.map((object) => object.id),
    );
    const catalogIds = new Set(astronomicalObjects.map((object) => object.id));

    expect(catalogIds.size).toBe(astronomicalObjects.length);

    for (const id of importedIds) {
      expect(catalogIds.has(id)).toBe(true);
    }
  });
});
