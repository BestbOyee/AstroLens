"use client";

import { useMemo, useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";
import { EQUIPMENT_CATALOG } from "@/data/equipmentCatalog";
import {
  CATEGORY_LABELS,
  EQUIPMENT_CATEGORIES,
  TELESCOPE_DESIGNS,
  TELESCOPE_DESIGN_LABELS,
  filterCatalog,
  getFocalRatio,
  summarizeSpecs,
  type CatalogRecord,
  type EquipmentCategory,
  type TelescopeDesign,
} from "@/lib/equipmentCatalog";
import { describeSpecs, provenanceLine } from "@/lib/equipmentFormat";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";

type SortOption = "name" | "manufacturer" | "aperture-desc" | "focal-length-asc";

const SORT_LABELS: Record<SortOption, string> = {
  name: "Name",
  manufacturer: "Manufacturer",
  "aperture-desc": "Largest aperture first",
  "focal-length-asc": "Shortest focal length first",
};

function RecordDetail({
  record,
  onAdd,
  added,
}: {
  record: CatalogRecord;
  onAdd: () => void;
  added: boolean;
}) {
  const { preferences } = useObservatory();
  const rows = describeSpecs(record.category, record.specs, {
    aperture: preferences.units.aperture,
  });

  return (
    <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.14em] text-observatory-muted">
            {record.manufacturer} · {record.productType}
          </p>
          <h3 className="text-base font-semibold text-observatory-text">
            {record.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="min-h-11 rounded-lg border border-observatory-gold/50 bg-observatory-gold/10 px-3 py-2 text-sm font-medium text-observatory-gold"
        >
          {added ? "In my equipment" : "Add to my equipment"}
        </button>
      </div>

      <p className="mt-2 text-sm text-observatory-text">{record.description}</p>

      {rows.length > 0 ? (
        <details className="mt-3 rounded-lg border border-observatory-line/70" open>
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Specifications ({rows.length})
            <span className="text-observatory-muted">▾</span>
          </summary>
          <dl className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-observatory-line/70 p-3 text-sm sm:grid-cols-2">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-3 border-b border-observatory-line/40 py-1"
              >
                <dt className="text-observatory-muted">{row.label}</dt>
                <dd className="text-right tabular-nums text-observatory-text">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      ) : (
        <p className="mt-3 rounded-lg border border-observatory-line/70 bg-observatory-800 p-3 text-sm text-observatory-muted">
          No specifications are recorded for this entry, so it cannot take part
          in magnification, field, or compatibility calculations yet.
        </p>
      )}

      <div className="mt-3 space-y-1 rounded-lg border border-observatory-line/70 bg-observatory-950/40 p-3 text-xs text-observatory-muted">
        <p>
          Source: {record.source.name}
          {record.source.url ? (
            <>
              {" · "}
              <a
                className="underline"
                href={record.source.url}
                target="_blank"
                rel="noreferrer"
              >
                product page
              </a>
            </>
          ) : null}
        </p>
        <p>Verification: {provenanceLine(record).split(" · ")[1]}</p>
        {record.source.note && <p>Note: {record.source.note}</p>}
        <p>
          Catalog values are transcribed manufacturer figures. Nothing here is
          measured by AstroLens, and a derived focal ratio is marked as derived.
        </p>
      </div>
    </div>
  );
}

export default function EquipmentLibrary() {
  const { collection, addCatalogItem } = useEquipmentCollection();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EquipmentCategory | null>(null);
  const [design, setDesign] = useState<TelescopeDesign | null>(null);
  const [minAperture, setMinAperture] = useState("");
  const [maxFocalLength, setMaxFocalLength] = useState("");
  const [sort, setSort] = useState<SortOption>("name");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const results = useMemo(
    () =>
      filterCatalog(EQUIPMENT_CATALOG, {
        query,
        category,
        design,
        minApertureMm: minAperture ? Number(minAperture) : null,
        maxFocalLengthMm: maxFocalLength ? Number(maxFocalLength) : null,
        sort,
      }),
    [query, category, design, minAperture, maxFocalLength, sort],
  );

  const selected = results.find((record) => record.id === selectedId) ?? null;
  const inCollection = (id: string) =>
    collection.items.some((item) => item.catalogId === id);

  function add(record: CatalogRecord) {
    const result = addCatalogItem({
      category: record.category,
      catalogId: record.id,
      displayName: record.name,
      manufacturer: record.manufacturer,
      specs: { ...record.specs },
      specsAreCustom: false,
      ownership: "owned",
    });

    setNotice(
      result.duplicate
        ? `${record.name} is already in your equipment.`
        : result.problems.length > 0
          ? result.problems[0]
          : `${record.name} added to your equipment.`,
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-xl border border-observatory-line bg-observatory-900 p-3">
        <label className="block text-xs font-medium text-observatory-muted" htmlFor="equipment-search">
          Search
        </label>
        <input
          id="equipment-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Manufacturer, model, or type"
          className="min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm"
        />

        <div className="flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Category">
          <button
            type="button"
            onClick={() => {
              setCategory(null);
              setDesign(null);
            }}
            aria-pressed={category === null}
            className={`min-h-11 shrink-0 rounded-full border px-3 text-xs ${
              category === null
                ? "border-observatory-gold/60 bg-observatory-gold/15 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted"
            }`}
          >
            All
          </button>
          {EQUIPMENT_CATEGORIES.map((entry) => (
            <button
              key={entry}
              type="button"
              onClick={() => {
                setCategory(entry);
                setDesign(null);
              }}
              aria-pressed={category === entry}
              className={`min-h-11 shrink-0 rounded-full border px-3 text-xs ${
                category === entry
                  ? "border-observatory-gold/60 bg-observatory-gold/15 text-observatory-gold"
                  : "border-observatory-line bg-observatory-900 text-observatory-muted"
              }`}
            >
              {CATEGORY_LABELS[entry]}
            </button>
          ))}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {(category === null || category === "telescope") && (
            <label className="block text-xs text-observatory-muted">
              Optical design
              <select
                value={design ?? ""}
                onChange={(event) =>
                  setDesign((event.target.value || null) as TelescopeDesign | null)
                }
                className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm text-observatory-text"
              >
                <option value="">Any design</option>
                {TELESCOPE_DESIGNS.map((entry) => (
                  <option key={entry} value={entry}>
                    {TELESCOPE_DESIGN_LABELS[entry]}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block text-xs text-observatory-muted">
            Minimum aperture (mm)
            <input
              inputMode="numeric"
              value={minAperture}
              onChange={(event) =>
                setMinAperture(event.target.value.replace(/[^0-9]/g, ""))
              }
              placeholder="e.g. 130"
              className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs text-observatory-muted">
            Maximum focal length (mm)
            <input
              inputMode="numeric"
              value={maxFocalLength}
              onChange={(event) =>
                setMaxFocalLength(event.target.value.replace(/[^0-9]/g, ""))
              }
              placeholder="e.g. 1500"
              className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs text-observatory-muted">
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortOption)}
              className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm text-observatory-text"
            >
              {(Object.keys(SORT_LABELS) as SortOption[]).map((entry) => (
                <option key={entry} value={entry}>
                  {SORT_LABELS[entry]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="text-xs text-observatory-muted" role="status">
          {results.length} {results.length === 1 ? "entry" : "entries"}
          {category ? ` in ${CATEGORY_LABELS[category].toLowerCase()}` : ""}.
          Prices are not shown: the project has no reliable price source.
        </p>
        {notice && (
          <p className="rounded-lg border border-observatory-line p-2 text-xs text-observatory-gold" role="status">
            {notice}
          </p>
        )}
      </div>

      <ul className="space-y-2">
        {results.map((record) => {
          const ratio = getFocalRatio(record.specs);
          return (
            <li key={record.id}>
              <button
                type="button"
                onClick={() =>
                  setSelectedId((current) => (current === record.id ? null : record.id))
                }
                aria-expanded={selectedId === record.id}
                className={`w-full rounded-xl border p-3 text-left ${
                  selectedId === record.id
                    ? "border-observatory-gold/50 bg-observatory-900"
                    : "border-observatory-line bg-observatory-900"
                }`}
              >
                <p className="text-[11px] uppercase tracking-[0.14em] text-observatory-muted">
                  {record.manufacturer} · {CATEGORY_LABELS[record.category]}
                </p>
                <p className="text-sm font-semibold text-observatory-text">
                  {record.name}
                </p>
                <p className="mt-0.5 text-xs text-observatory-muted">
                  {summarizeSpecs(record)}
                  {ratio !== null ? " · focal ratio derived" : ""}
                </p>
                {inCollection(record.id) && (
                  <p className="mt-1 text-[11px] text-observatory-gold">
                    In my equipment
                  </p>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {results.length === 0 && (
        <p className="rounded-xl border border-observatory-line bg-observatory-900 p-4 text-sm text-observatory-muted">
          No catalog entry matches those filters. Clear the search or widen the
          aperture and focal-length range. You can also add your own equipment
          under <strong>My equipment</strong>.
        </p>
      )}

      {selected && (
        <RecordDetail
          record={selected}
          added={inCollection(selected.id)}
          onAdd={() => add(selected)}
        />
      )}

      <p className="rounded-lg border border-observatory-line/70 bg-observatory-950/40 p-3 text-[11px] leading-4 text-observatory-muted">
        Catalog specifications are transcribed manufacturer figures, not
        measurements, and they were not re-fetched from the source page for this
        build. Compatibility is only checked where both records carry the needed
        values.
      </p>
    </div>
  );
}
