import { describe, expect, it } from "vitest";

import { EQUIPMENT_CATALOG, getCatalogRecord } from "@/data/equipmentCatalog";
import {
  EMPTY_EQUIPMENT_COLLECTION,
  CONFIGURATIONS_LIMIT,
  PERSONAL_ITEMS_LIMIT,
  addConfiguration,
  addPersonalItem,
  getActiveConfiguration,
  parseEquipmentCollection,
  removeConfiguration,
  removePersonalItem,
  representativeSelection,
  resolveConfiguration,
  serializeEquipmentCollection,
  setActiveConfiguration,
  setActiveItem,
  updateConfiguration,
  updatePersonalItem,
  type EquipmentCollection,
  type EquipmentConfiguration,
} from "./equipmentCollection";

const heritage = getCatalogRecord("skywatcher-heritage-130p")!;
const plossl = getCatalogRecord("televue-plossl-25")!;

function withHeritage(): {
  collection: EquipmentCollection;
  itemId: string;
} {
  const result = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
    category: heritage.category,
    catalogId: heritage.id,
    displayName: heritage.name,
    manufacturer: heritage.manufacturer,
    specs: { ...heritage.specs },
  });

  return { collection: result.collection, itemId: result.item.id };
}

function setupInput(
  overrides: Partial<Omit<EquipmentConfiguration, "id">> = {},
): Omit<EquipmentConfiguration, "id"> {
  return {
    name: "Visual",
    telescopeItemId: null,
    eyepieceItemId: null,
    barlowItemId: null,
    reducerItemId: null,
    filterItemIds: [],
    mountItemId: null,
    cameraItemIds: [],
    accessoryItemIds: [],
    isDefault: false,
    ...overrides,
  };
}

describe("parsing a stored collection", () => {
  it("returns an empty collection for missing, foreign, or broken data", () => {
    expect(parseEquipmentCollection(null)).toEqual(EMPTY_EQUIPMENT_COLLECTION);
    expect(parseEquipmentCollection("nope")).toEqual(EMPTY_EQUIPMENT_COLLECTION);
    expect(parseEquipmentCollection({ version: 99, items: [] })).toEqual(
      EMPTY_EQUIPMENT_COLLECTION,
    );
  });

  it("round-trips through the serializer", () => {
    const { collection } = withHeritage();
    const parsed = parseEquipmentCollection(
      JSON.parse(serializeEquipmentCollection(collection)),
    );

    expect(parsed).toEqual(collection);
  });

  it("drops a bad item without losing the good ones", () => {
    const parsed = parseEquipmentCollection({
      version: 1,
      items: [
        {
          id: "good",
          category: "eyepiece",
          displayName: "My 25 mm",
          specs: { focalLengthMm: 25, apparentFieldDegrees: 52, barrelInches: 1.25 },
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        { id: "bad", category: "telescope" },
        { category: "eyepiece", displayName: "no id" },
      ],
      configurations: [],
      activeConfigurationId: null,
    });

    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].id).toBe("good");
    expect(parsed.items[0].ownership).toBe("owned");
  });

  it("deduplicates ids and clears references to dropped items", () => {
    const parsed = parseEquipmentCollection({
      version: 1,
      items: [
        { id: "a", category: "eyepiece", displayName: "A", specs: {} },
        { id: "a", category: "eyepiece", displayName: "A again", specs: {} },
      ],
      configurations: [
        {
          id: "c",
          name: "Setup",
          telescopeItemId: "gone",
          eyepieceItemId: "a",
          filterItemIds: ["a", "gone", "a"],
          cameraItemIds: "nope",
        },
      ],
      activeConfigurationId: "c",
    });

    expect(parsed.items).toHaveLength(1);
    expect(parsed.configurations[0].telescopeItemId).toBeNull();
    expect(parsed.configurations[0].eyepieceItemId).toBe("a");
    expect(parsed.configurations[0].filterItemIds).toEqual(["a"]);
    expect(parsed.activeConfigurationId).toBe("c");
  });

  it("keeps one default and clears an active id that does not exist", () => {
    const parsed = parseEquipmentCollection({
      version: 1,
      items: [],
      configurations: [
        { id: "one", name: "One", isDefault: true },
        { id: "two", name: "Two", isDefault: true },
      ],
      activeConfigurationId: "missing",
    });

    expect(parsed.configurations.filter((entry) => entry.isDefault)).toHaveLength(1);
    expect(parsed.activeConfigurationId).toBeNull();
  });

  it("rejects a purchase date that is not a date", () => {
    const { collection, itemId } = withHeritage();
    const parsed = parseEquipmentCollection({
      ...JSON.parse(serializeEquipmentCollection(collection)),
      items: [
        {
          ...JSON.parse(serializeEquipmentCollection(collection)).items[0],
          purchaseDate: "yesterday",
        },
      ],
    });

    expect(parsed.items[0].id).toBe(itemId);
    expect(parsed.items[0].purchaseDate).toBeUndefined();
  });

  it("keeps only a data URL image and ignores other strings", () => {
    const parsed = parseEquipmentCollection({
      version: 1,
      items: [
        {
          id: "with-image",
          category: "eyepiece",
          displayName: "A",
          specs: {},
          imageDataUrl: "https://example.com/a.jpg",
        },
        {
          id: "with-data",
          category: "eyepiece",
          displayName: "B",
          specs: {},
          imageDataUrl: "data:image/jpeg;base64,AAAA",
        },
      ],
      configurations: [],
      activeConfigurationId: null,
    });

    expect(parsed.items[0].imageDataUrl).toBeUndefined();
    expect(parsed.items[1].imageDataUrl).toBe("data:image/jpeg;base64,AAAA");
  });
});

describe("personal equipment", () => {
  it("adds a catalog item without claiming ownership on its own", () => {
    const { collection } = withHeritage();

    expect(collection.items).toHaveLength(1);
    expect(collection.items[0].catalogId).toBe(heritage.id);
    expect(collection.items[0].specsAreCustom).toBe(false);
    expect(collection.items[0].ownership).toBe("owned");
  });

  it("does not add the same catalog item twice", () => {
    const { collection } = withHeritage();
    const again = addPersonalItem(collection, {
      category: heritage.category,
      catalogId: heritage.id,
      displayName: heritage.name,
      specs: { ...heritage.specs },
    });

    expect(again.duplicate).toBe(true);
    expect(again.collection).toBe(collection);
    expect(again.item.id).toBe(collection.items[0].id);
  });

  it("rejects a custom item without a name or with bad specs", () => {
    const noName = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "telescope",
      displayName: "  ",
      specs: { apertureMm: 130, focalLengthMm: 650 },
    });
    expect(noName.problems).toContain("A display name is required.");
    expect(noName.collection).toBe(EMPTY_EQUIPMENT_COLLECTION);

    const badSpecs = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "telescope",
      displayName: "Impossible refractor",
      specs: { apertureMm: 5000, focalLengthMm: 650 },
    });
    expect(badSpecs.problems.length).toBeGreaterThan(0);
    expect(badSpecs.collection).toBe(EMPTY_EQUIPMENT_COLLECTION);
  });

  it("accepts a minimal custom item and marks its specs custom", () => {
    const result = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
      category: "eyepiece",
      displayName: "My 12 mm",
      specs: { focalLengthMm: 12, apparentFieldDegrees: 60, barrelInches: 1.25 },
      specsAreCustom: true,
    });

    expect(result.problems).toEqual([]);
    expect(result.item.catalogId).toBeNull();
    expect(result.item.specsAreCustom).toBe(true);
  });

  it("refuses to exceed the collection limit", () => {
    const collection: EquipmentCollection = {
      ...EMPTY_EQUIPMENT_COLLECTION,
      items: Array.from({ length: PERSONAL_ITEMS_LIMIT }, (_, index) => ({
        id: `item-${index}`,
        catalogId: null,
        category: "eyepiece" as const,
        displayName: `Item ${index}`,
        ownership: "owned" as const,
        specs: {},
        specsAreCustom: true,
        active: false,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      })),
    };

    const result = addPersonalItem(collection, {
      category: "eyepiece",
      displayName: "One more",
      specs: { focalLengthMm: 12, apparentFieldDegrees: 60, barrelInches: 1.25 },
    });

    expect(result.problems[0]).toContain("at most");

    expect(PERSONAL_ITEMS_LIMIT).toBeGreaterThan(0);
  });

  it("updates an item and validates the new specifications", () => {
    const { collection, itemId } = withHeritage();

    const good = updatePersonalItem(collection, itemId, {
      displayName: "Heritage at the cottage",
      notes: "Kept in the shed",
      condition: "good",
      purchaseDate: "2025-05-01",
    });
    expect(good.problems).toEqual([]);
    expect(good.collection.items[0].displayName).toBe("Heritage at the cottage");

    const bad = updatePersonalItem(collection, itemId, {
      specs: { apertureMm: 130, focalLengthMm: 20 },
    });
    expect(bad.problems.length).toBeGreaterThan(0);
    expect(bad.collection).toBe(collection);
  });

  it("reports an unknown id on update", () => {
    const result = updatePersonalItem(EMPTY_EQUIPMENT_COLLECTION, "missing", {
      displayName: "x",
    });

    expect(result.problems[0]).toBe("That item is not in the collection.");
  });

  it("marks one item active at a time", () => {
    const first = withHeritage();
    const second = addPersonalItem(first.collection, {
      category: "eyepiece",
      displayName: "25 mm",
      specs: { ...plossl.specs },
    });

    const active = setActiveItem(second.collection, first.itemId);
    expect(active.items.filter((item) => item.active)).toHaveLength(1);
    expect(active.items.find((item) => item.active)!.id).toBe(first.itemId);

    const cleared = setActiveItem(active, null);
    expect(cleared.items.some((item) => item.active)).toBe(false);
  });

  it("clears configuration slots when an item is removed", () => {
    const { collection, itemId } = withHeritage();
    const withSetup = addConfiguration(
      collection,
      setupInput({ telescopeItemId: itemId, filterItemIds: [itemId] }),
    ).collection;

    const after = removePersonalItem(withSetup, itemId);

    expect(after.items).toHaveLength(0);
    expect(after.configurations[0].telescopeItemId).toBeNull();
    expect(after.configurations[0].filterItemIds).toEqual([]);
  });
});

describe("saved configurations", () => {
  it("requires a name", () => {
    const result = addConfiguration(EMPTY_EQUIPMENT_COLLECTION, setupInput({ name: " " }));

    expect(result.configuration).toBeNull();
    expect(result.problems).toContain("A setup needs a name.");
  });

  it("adds a setup and keeps one default", () => {
    const first = addConfiguration(
      EMPTY_EQUIPMENT_COLLECTION,
      setupInput({ name: "One", isDefault: true }),
    );
    const second = addConfiguration(
      first.collection,
      setupInput({ name: "Two", isDefault: true }),
    );

    expect(second.configuration?.name).toBe("Two");
    expect(
      second.collection.configurations.filter((entry) => entry.isDefault),
    ).toHaveLength(1);
    expect(
      second.collection.configurations.find((entry) => entry.isDefault)?.id,
    ).toBe(second.configuration?.id);
  });

  it("refuses to exceed the setup limit", () => {
    let collection = EMPTY_EQUIPMENT_COLLECTION;

    for (let index = 0; index < CONFIGURATIONS_LIMIT; index++) {
      collection = addConfiguration(
        collection,
        setupInput({ name: `Setup ${index}` }),
      ).collection;
    }

    const result = addConfiguration(collection, setupInput({ name: "One too many" }));
    expect(result.configuration).toBeNull();
    expect(result.problems[0]).toContain("at most");
  });

  it("updates a setup, including clearing the default flag elsewhere", () => {
    const first = addConfiguration(
      EMPTY_EQUIPMENT_COLLECTION,
      setupInput({ name: "One", isDefault: true }),
    ).configuration!;
    const second = addConfiguration(
      first ? { ...EMPTY_EQUIPMENT_COLLECTION, configurations: [first] } : EMPTY_EQUIPMENT_COLLECTION,
      setupInput({ name: "Two" }),
    );

    const updated = updateConfiguration(second.collection, second.configuration!.id, {
      name: "Renamed",
      notes: "Planets",
      isDefault: true,
    });

    expect(updated.configurations.find((entry) => entry.id === second.configuration!.id)?.name).toBe(
      "Renamed",
    );
    expect(
      updated.configurations.filter((entry) => entry.isDefault),
    ).toHaveLength(1);
    expect(updated.configurations.find((entry) => entry.isDefault)?.id).toBe(
      second.configuration!.id,
    );

    // A blank rename is ignored instead of erasing the name.
    expect(
      updateConfiguration(updated, second.configuration!.id, { name: " " }),
    ).toBe(updated);
  });

  it("activates only an existing setup and clears it on removal", () => {
    const created = addConfiguration(EMPTY_EQUIPMENT_COLLECTION, setupInput());
    const setupId = created.configuration!.id;

    const activated = setActiveConfiguration(created.collection, setupId);
    expect(getActiveConfiguration(activated)?.id).toBe(setupId);
    expect(
      setActiveConfiguration(created.collection, "missing").activeConfigurationId,
    ).toBeNull();

    const removed = removeConfiguration(activated, setupId);
    expect(removed.configurations).toHaveLength(0);
    expect(removed.activeConfigurationId).toBeNull();
  });

  it("resolves items and skips references that no longer exist", () => {
    const { collection, itemId } = withHeritage();
    const setup = addConfiguration(
      collection,
      setupInput({ telescopeItemId: itemId, eyepieceItemId: "gone" }),
    ).configuration!;

    const resolved = resolveConfiguration(collection, setup);

    expect(resolved.telescope?.id).toBe(itemId);
    expect(resolved.eyepiece).toBeNull();
    expect(resolved.filters).toEqual([]);
  });
});

describe("representative selection bridge", () => {
  const representative = addPersonalItem(EMPTY_EQUIPMENT_COLLECTION, {
    category: "telescope",
    catalogId: "dobsonian-8",
    displayName: "8-inch Dobsonian",
    specs: { apertureMm: 203, focalLengthMm: 1200 },
  });

  it("maps a shipped representative profile id to the scoring selection", () => {
    const setup = addConfiguration(
      representative.collection,
      setupInput({ telescopeItemId: representative.item.id }),
    ).configuration!;

    expect(
      representativeSelection(setup, representative.collection.items),
    ).toEqual({ telescopeId: "dobsonian-8", eyepieceId: null });
  });

  it("does not map a catalog product id that is not a representative profile", () => {
    const { collection, itemId } = withHeritage();
    const setup = addConfiguration(
      collection,
      setupInput({ telescopeItemId: itemId }),
    ).configuration!;

    expect(representativeSelection(setup, collection.items)).toEqual({
      telescopeId: null,
      eyepieceId: null,
    });
  });

  it("returns nulls for no configuration", () => {
    expect(representativeSelection(null, EQUIPMENT_CATALOG as never)).toEqual({
      telescopeId: null,
      eyepieceId: null,
    });
  });
});
