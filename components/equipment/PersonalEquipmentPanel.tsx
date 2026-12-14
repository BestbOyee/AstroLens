"use client";

import { useState } from "react";

import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useObservatory } from "@/context/ObservatoryContext";
import {
  CATEGORY_LABELS,
  EQUIPMENT_CATEGORIES,
  EYEPIECE_DESIGNS,
  EYEPIECE_DESIGN_LABELS,
  FILTER_KINDS,
  MOUNT_TYPES,
  TELESCOPE_DESIGNS,
  TELESCOPE_DESIGN_LABELS,
  validateSpecs,
  type EquipmentCategory,
  type EquipmentSpecs,
} from "@/lib/equipmentCatalog";
import {
  ACCESSORY_KIND_LABELS,
  FILTER_KIND_LABELS,
  MOUNT_TYPE_LABELS,
  describeSpecs,
} from "@/lib/equipmentFormat";
import {
  CONDITION_LABELS,
  EQUIPMENT_CONDITIONS,
  OWNERSHIP_LABELS,
  OWNERSHIP_STATUSES,
  type PersonalEquipment,
} from "@/lib/equipmentCollection";

type Draft = Record<string, string>;

const BARRELS = ["1.25", "2", "0.965"] as const;

function numberFrom(draft: Draft, key: string): number | undefined {
  const raw = draft[key]?.trim().replace(",", ".");
  if (!raw) return undefined;

  const value = Number(raw);

  return Number.isFinite(value) ? value : undefined;
}

function barrelFrom(draft: Draft): EquipmentSpecs["barrelInches"] {
  const raw = draft.barrel;
  if (raw === "0.965") return 0.965;
  if (raw === "1.25") return 1.25;
  if (raw === "2") return 2;
  return undefined;
}

function specsFromDraft(
  category: EquipmentCategory,
  draft: Draft,
): EquipmentSpecs {
  const specs: EquipmentSpecs = {};

  const assign = <K extends keyof EquipmentSpecs>(
    key: K,
    value: EquipmentSpecs[K] | undefined,
  ) => {
    if (value !== undefined) specs[key] = value;
  };

  if (category === "telescope") {
    assign("apertureMm", numberFrom(draft, "aperture"));
    assign("focalLengthMm", numberFrom(draft, "focalLength"));
    assign(
      "telescopeDesign",
      TELESCOPE_DESIGNS.includes(draft.design as never)
        ? (draft.design as EquipmentSpecs["telescopeDesign"])
        : undefined,
    );
    const focuser = barrelFrom(draft);
    if (focuser !== undefined) specs.focuserBarrelInches = focuser;
    assign("tubeWeightKg", numberFrom(draft, "tubeWeight"));
  }

  if (category === "eyepiece") {
    assign("focalLengthMm", numberFrom(draft, "focalLength"));
    assign("apparentFieldDegrees", numberFrom(draft, "apparentField"));
    assign("eyeReliefMm", numberFrom(draft, "eyeRelief"));
    assign("barrelInches", barrelFrom(draft));
    assign(
      "eyepieceDesign",
      EYEPIECE_DESIGNS.includes(draft.design as never)
        ? (draft.design as EquipmentSpecs["eyepieceDesign"])
        : undefined,
    );
  }

  if (category === "barlow") {
    assign("barlowFactor", numberFrom(draft, "factor"));
    assign("barrelInches", barrelFrom(draft));
  }

  if (category === "reducer") {
    assign("reducerFactor", numberFrom(draft, "factor"));
  }

  if (category === "filter") {
    assign(
      "filterKind",
      FILTER_KINDS.includes(draft.kind as never)
        ? (draft.kind as EquipmentSpecs["filterKind"])
        : undefined,
    );
    assign(
      "filterUse",
      draft.use === "visual" || draft.use === "imaging" || draft.use === "both"
        ? draft.use
        : undefined,
    );
    if (draft.mountSize) specs.filterMount = draft.mountSize;
  }

  if (category === "camera") {
    if (draft.sensorModel) specs.sensorModel = draft.sensorModel;
    assign("sensorWidthMm", numberFrom(draft, "sensorWidth"));
    assign("sensorHeightMm", numberFrom(draft, "sensorHeight"));
    assign("resolutionX", numberFrom(draft, "resolutionX"));
    assign("resolutionY", numberFrom(draft, "resolutionY"));
    assign("pixelSizeUm", numberFrom(draft, "pixelSize"));
    if (draft.cooled === "yes") specs.cooled = true;
    if (draft.cooled === "no") specs.cooled = false;
  }

  if (category === "mount") {
    assign(
      "mountType",
      MOUNT_TYPES.includes(draft.mountType as never)
        ? (draft.mountType as EquipmentSpecs["mountType"])
        : undefined,
    );
    assign("payloadKg", numberFrom(draft, "payload"));
    if (draft.goto === "yes") specs.goto = true;
    if (draft.goto === "no") specs.goto = false;
    assign("weightKg", numberFrom(draft, "weight"));
  }

  if (category === "binocular") {
    assign("apertureMm", numberFrom(draft, "aperture"));
    assign("magnification", numberFrom(draft, "magnification"));
    assign("fieldOfViewDegrees", numberFrom(draft, "fieldOfView"));
  }

  if (category === "accessory") {
    if (draft.accessoryKind) {
      specs.accessoryKind =
        draft.accessoryKind as EquipmentSpecs["accessoryKind"];
    }
  }

  return specs;
}

function fieldsForCategory(category: EquipmentCategory): Array<{
  key: string;
  label: string;
  placeholder?: string;
  inputMode?: "numeric" | "decimal" | "text";
}> {
  switch (category) {
    case "telescope":
      return [
        { key: "aperture", label: "Aperture (mm)", placeholder: "130", inputMode: "numeric" },
        { key: "focalLength", label: "Focal length (mm)", placeholder: "650", inputMode: "numeric" },
        { key: "tubeWeight", label: "Optical tube weight (kg)", placeholder: "3.5", inputMode: "decimal" },
      ];
    case "eyepiece":
      return [
        { key: "focalLength", label: "Focal length (mm)", placeholder: "25", inputMode: "decimal" },
        { key: "apparentField", label: "Apparent field (°)", placeholder: "52", inputMode: "decimal" },
        { key: "eyeRelief", label: "Eye relief (mm)", placeholder: "17", inputMode: "decimal" },
      ];
    case "barlow":
    case "reducer":
      return [
        { key: "factor", label: "Factor (e.g. 2 or 0.8)", placeholder: "2", inputMode: "decimal" },
      ];
    case "filter":
      return [{ key: "mountSize", label: "Mount size", placeholder: "1.25", inputMode: "text" }];
    case "camera":
      return [
        { key: "sensorModel", label: "Sensor model", placeholder: "IMX571", inputMode: "text" },
        { key: "sensorWidth", label: "Sensor width (mm)", placeholder: "23.5", inputMode: "decimal" },
        { key: "sensorHeight", label: "Sensor height (mm)", placeholder: "15.7", inputMode: "decimal" },
        { key: "resolutionX", label: "Pixels wide", placeholder: "6248", inputMode: "numeric" },
        { key: "resolutionY", label: "Pixels high", placeholder: "4176", inputMode: "numeric" },
        { key: "pixelSize", label: "Pixel size (µm)", placeholder: "3.76", inputMode: "decimal" },
      ];
    case "mount":
      return [
        { key: "payload", label: "Payload (kg)", placeholder: "13.7", inputMode: "decimal" },
        { key: "weight", label: "Weight (kg)", placeholder: "10", inputMode: "decimal" },
      ];
    case "binocular":
      return [
        { key: "aperture", label: "Aperture (mm)", placeholder: "50", inputMode: "numeric" },
        { key: "magnification", label: "Magnification", placeholder: "10", inputMode: "decimal" },
        { key: "fieldOfView", label: "Field of view (°)", placeholder: "6.5", inputMode: "decimal" },
      ];
    default:
      return [];
  }
}

function labelClass() {
  return "block text-xs font-medium text-observatory-muted";
}

function inputClass() {
  return "mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm text-observatory-text";
}

function ItemForm({
  initial,
  category,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: PersonalEquipment;
  category: EquipmentCategory;
  submitLabel: string;
  onSubmit: (input: {
    displayName: string;
    manufacturer?: string;
    ownership: PersonalEquipment["ownership"];
    purchaseDate?: string;
    condition?: PersonalEquipment["condition"];
    notes?: string;
    specs: EquipmentSpecs;
    imageDataUrl?: string;
    active: boolean;
  }) => string[];
  onCancel?: () => void;
}) {
  const [displayName, setDisplayName] = useState(initial?.displayName ?? "");
  const [manufacturer, setManufacturer] = useState(initial?.manufacturer ?? "");
  const [ownership, setOwnership] = useState<PersonalEquipment["ownership"]>(
    initial?.ownership ?? "owned",
  );
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? "");
  const [condition, setCondition] = useState<PersonalEquipment["condition"]>(
    initial?.condition ?? "good",
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [active, setActive] = useState(initial?.active ?? false);
  const [image, setImage] = useState(initial?.imageDataUrl ?? "");
  const [problems, setProblems] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = initial?.specs ?? {};
    return {
      aperture: saved.apertureMm?.toString() ?? "",
      focalLength: saved.focalLengthMm?.toString() ?? "",
      apparentField: saved.apparentFieldDegrees?.toString() ?? "",
      eyeRelief: saved.eyeReliefMm?.toString() ?? "",
      barrel: saved.barrelInches?.toString() ?? "1.25",
      factor: (saved.barlowFactor ?? saved.reducerFactor)?.toString() ?? "",
      design: saved.telescopeDesign ?? saved.eyepieceDesign ?? "",
      kind: saved.filterKind ?? "",
      use: saved.filterUse ?? "visual",
      mountSize: saved.filterMount ?? "",
      sensorModel: saved.sensorModel ?? "",
      sensorWidth: saved.sensorWidthMm?.toString() ?? "",
      sensorHeight: saved.sensorHeightMm?.toString() ?? "",
      resolutionX: saved.resolutionX?.toString() ?? "",
      resolutionY: saved.resolutionY?.toString() ?? "",
      pixelSize: saved.pixelSizeUm?.toString() ?? "",
      cooled: saved.cooled === undefined ? "" : saved.cooled ? "yes" : "no",
      mountType: saved.mountType ?? "",
      payload: saved.payloadKg?.toString() ?? "",
      weight: saved.weightKg?.toString() ?? "",
      goto: saved.goto === undefined ? "" : saved.goto ? "yes" : "no",
      magnification: saved.magnification?.toString() ?? "",
      fieldOfView: saved.fieldOfViewDegrees?.toString() ?? "",
      accessoryKind: saved.accessoryKind ?? "",
      tubeWeight: saved.tubeWeightKg?.toString() ?? "",
    };
  });

  const set = (key: string, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  async function handleImage(file: File | null) {
    if (!file) return;

    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) {
      setProblems(["That image could not be read."]);
      return;
    }

    const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    setImage(canvas.toDataURL("image/jpeg", 0.6));
  }

  function submit() {
    const specs = specsFromDraft(category, draft);
    const next = onSubmit({
      displayName,
      manufacturer: manufacturer.trim() || undefined,
      ownership,
      purchaseDate: purchaseDate || undefined,
      condition,
      notes: notes.trim() || undefined,
      specs,
      imageDataUrl: image || undefined,
      active,
    });

    setProblems(next);
  }

  const fields = fieldsForCategory(category);

  return (
    <div className="space-y-3 rounded-xl border border-observatory-line bg-observatory-900 p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={labelClass()}>
          Display name
          <input
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className={inputClass()}
            placeholder="My 8-inch Dob"
          />
        </label>
        <label className={labelClass()}>
          Manufacturer
          <input
            value={manufacturer}
            onChange={(event) => setManufacturer(event.target.value)}
            className={inputClass()}
            placeholder="Optional"
          />
        </label>
        <label className={labelClass()}>
          Ownership
          <select
            value={ownership}
            onChange={(event) =>
              setOwnership(event.target.value as PersonalEquipment["ownership"])
            }
            className={inputClass()}
          >
            {OWNERSHIP_STATUSES.map((entry) => (
              <option key={entry} value={entry}>
                {OWNERSHIP_LABELS[entry]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass()}>
          Condition
          <select
            value={condition ?? ""}
            onChange={(event) =>
              setCondition(
                (event.target.value || undefined) as PersonalEquipment["condition"],
              )
            }
            className={inputClass()}
          >
            <option value="">Not recorded</option>
            {EQUIPMENT_CONDITIONS.map((entry) => (
              <option key={entry} value={entry}>
                {CONDITION_LABELS[entry]}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass()}>
          Purchase date
          <input
            type="date"
            value={purchaseDate}
            onChange={(event) => setPurchaseDate(event.target.value)}
            className={inputClass()}
          />
        </label>
        <label className={labelClass()}>
          Image (optional)
          <input
            type="file"
            accept="image/*"
            onChange={(event) => void handleImage(event.target.files?.[0] ?? null)}
            className="mt-1 block min-h-11 w-full text-xs text-observatory-muted"
          />
          {image && (
            // A user-chosen local preview cannot be optimised by next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt=""
              className="mt-2 h-20 w-20 rounded-lg object-cover"
            />
          )}
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
          {CATEGORY_LABELS[category]} specifications
        </legend>

        <div className="grid gap-2 sm:grid-cols-2">
          {fields.map((field) => (
            <label key={field.key} className={labelClass()}>
              {field.label}
              <input
                inputMode={field.inputMode === "numeric" ? "numeric" : "decimal"}
                value={draft[field.key] ?? ""}
                onChange={(event) => set(field.key, event.target.value)}
                placeholder={field.placeholder}
                className={inputClass()}
              />
            </label>
          ))}

          {(category === "telescope" || category === "eyepiece") && (
            <label className={labelClass()}>
              {category === "telescope" ? "Optical design" : "Eyepiece design"}
              <select
                value={draft.design}
                onChange={(event) => set("design", event.target.value)}
                className={inputClass()}
              >
                <option value="">Not recorded</option>
                {category === "telescope"
                  ? TELESCOPE_DESIGNS.map((entry) => (
                      <option key={entry} value={entry}>
                        {TELESCOPE_DESIGN_LABELS[entry]}
                      </option>
                    ))
                  : EYEPIECE_DESIGNS.map((entry) => (
                      <option key={entry} value={entry}>
                        {EYEPIECE_DESIGN_LABELS[entry]}
                      </option>
                    ))}
              </select>
            </label>
          )}

          {(category === "telescope" ||
            category === "eyepiece" ||
            category === "barlow") && (
            <label className={labelClass()}>
              {category === "telescope" ? "Focuser barrel" : "Barrel"}
              <select
                value={draft.barrel}
                onChange={(event) => set("barrel", event.target.value)}
                className={inputClass()}
              >
                {BARRELS.map((entry) => (
                  <option key={entry} value={entry}>
                    {entry} in
                  </option>
                ))}
              </select>
            </label>
          )}

          {category === "filter" && (
            <>
              <label className={labelClass()}>
                Filter type
                <select
                  value={draft.kind}
                  onChange={(event) => set("kind", event.target.value)}
                  className={inputClass()}
                >
                  <option value="">Not recorded</option>
                  {FILTER_KINDS.map((entry) => (
                    <option key={entry} value={entry}>
                      {FILTER_KIND_LABELS[entry]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass()}>
                Intended use
                <select
                  value={draft.use}
                  onChange={(event) => set("use", event.target.value)}
                  className={inputClass()}
                >
                  <option value="visual">Visual</option>
                  <option value="imaging">Imaging</option>
                  <option value="both">Both</option>
                </select>
              </label>
            </>
          )}

          {category === "camera" && (
            <label className={labelClass()}>
              Cooled
              <select
                value={draft.cooled}
                onChange={(event) => set("cooled", event.target.value)}
                className={inputClass()}
              >
                <option value="">Not recorded</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
            </label>
          )}

          {category === "mount" && (
            <>
              <label className={labelClass()}>
                Mount type
                <select
                  value={draft.mountType}
                  onChange={(event) => set("mountType", event.target.value)}
                  className={inputClass()}
                >
                  <option value="">Not recorded</option>
                  {MOUNT_TYPES.map((entry) => (
                    <option key={entry} value={entry}>
                      {MOUNT_TYPE_LABELS[entry]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass()}>
                GoTo
                <select
                  value={draft.goto}
                  onChange={(event) => set("goto", event.target.value)}
                  className={inputClass()}
                >
                  <option value="">Not recorded</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>
            </>
          )}

          {category === "accessory" && (
            <label className={labelClass()}>
              Accessory type
              <select
                value={draft.accessoryKind}
                onChange={(event) => set("accessoryKind", event.target.value)}
                className={inputClass()}
              >
                <option value="">Not recorded</option>
                {Object.entries(ACCESSORY_KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <p className="text-[11px] leading-4 text-observatory-muted">
          Only essential values are required. Anything you leave blank stays
          blank; AstroLens will not fill it with an estimate. Values you type are
          marked as your own entry.
        </p>
      </fieldset>

      <label className={labelClass()}>
        Notes
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={2}
          className={inputClass()}
          placeholder="Optional"
        />
      </label>

      <label className="flex min-h-11 items-center gap-2 text-sm text-observatory-text">
        <input
          type="checkbox"
          checked={active}
          onChange={(event) => setActive(event.target.checked)}
          className="h-5 w-5"
        />
        Use as the active {category} when a setup does not override it
      </label>

      {problems.length > 0 && (
        <ul
          role="alert"
          className="space-y-1 rounded-lg border border-observatory-blocked/40 bg-observatory-blocked/10 p-2 text-xs text-observatory-blocked"
        >
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={submit}
          className="min-h-11 rounded-lg bg-observatory-gold px-3 py-2 text-sm font-medium text-observatory-950"
        >
          {submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-lg border border-observatory-line px-3 py-2 text-sm"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

export default function PersonalEquipmentPanel() {
  const { collection, addCatalogItem, updateItem, removeItem, setActiveItem } =
    useEquipmentCollection();
  const { preferences } = useObservatory();
  const [addingCategory, setAddingCategory] = useState<EquipmentCategory | null>(
    null,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const groups = EQUIPMENT_CATEGORIES.map((category) => ({
    category,
    items: collection.items.filter((item) => item.category === category),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
        <h2 className="text-sm font-semibold">Add your own equipment</h2>
        <p className="mt-0.5 text-xs text-observatory-muted">
          Anything you add is stored in this browser and marked as your entry.
          It is not presented as manufacturer-verified data.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {EQUIPMENT_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => {
                setAddingCategory((current) =>
                  current === category ? null : category,
                );
                setEditingId(null);
              }}
              aria-pressed={addingCategory === category}
              className={`min-h-11 rounded-full border px-3 text-xs ${
                addingCategory === category
                  ? "border-observatory-gold/60 bg-observatory-gold/15 text-observatory-gold"
                  : "border-observatory-line text-observatory-muted"
              }`}
            >
              {CATEGORY_LABELS[category]}
            </button>
          ))}
        </div>
        {notice && (
          <p className="mt-2 text-xs text-observatory-gold" role="status">
            {notice}
          </p>
        )}
      </div>

      {addingCategory && (
        <ItemForm
          key={addingCategory}
          category={addingCategory}
          submitLabel="Add equipment"
          onCancel={() => setAddingCategory(null)}
          onSubmit={(input) => {
            const result = addCatalogItem({
              ...input,
              category: addingCategory,
              specsAreCustom: true,
            });

            if (result.problems.length > 0) return result.problems;

            setNotice(`${result.item.displayName} added.`);
            setAddingCategory(null);
            return [];
          }}
        />
      )}

      {groups.length === 0 && !addingCategory && (
        <p className="rounded-xl border border-observatory-line bg-observatory-900 p-4 text-sm text-observatory-muted">
          Your equipment list is empty. Add a product from{" "}
          <strong>Browse catalog</strong>, or create a custom entry above. A
          catalog entry is not an ownership claim: marking it owned is your own
          statement.
        </p>
      )}

      {groups.map((group) => (
        <section key={group.category} className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
            {CATEGORY_LABELS[group.category]}
          </h2>
          <ul className="space-y-2">
            {group.items.map((item) => {
              const rows = describeSpecs(item.category, item.specs, {
                aperture: preferences.units.aperture,
              });
              const problems = validateSpecs(item.category, item.specs);
              const editing = editingId === item.id;

              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-observatory-line bg-observatory-900 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-observatory-text">
                        {item.displayName}
                        {item.active && (
                          <span className="ml-2 rounded-full border border-observatory-gold/50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-observatory-gold">
                            active
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-observatory-muted">
                        {[
                          item.manufacturer,
                          OWNERSHIP_LABELS[item.ownership],
                          item.condition ? CONDITION_LABELS[item.condition] : null,
                          item.specsAreCustom ? "your specifications" : "catalog values",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setActiveItem(item.active ? null : item.id)}
                        className="min-h-11 rounded-lg border border-observatory-line px-2 text-xs"
                      >
                        {item.active ? "Active" : "Set active"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(editing ? null : item.id)}
                        className="min-h-11 rounded-lg border border-observatory-line px-2 text-xs"
                      >
                        {editing ? "Close" : "Edit"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          removeItem(item.id);
                          setNotice(`${item.displayName} removed.`);
                        }}
                        className="min-h-11 rounded-lg border border-observatory-blocked/40 px-2 text-xs text-observatory-blocked"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {item.purchaseDate && (
                    <p className="mt-1 text-[11px] text-observatory-muted">
                      Purchased {item.purchaseDate}
                    </p>
                  )}
                  {item.notes && (
                    <p className="mt-1 text-xs text-observatory-text">{item.notes}</p>
                  )}

                  {rows.length > 0 && (
                    <details className="mt-2 rounded-lg border border-observatory-line/70">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 py-2 text-xs [&::-webkit-details-marker]:hidden">
                        Specifications ({rows.length})
                        <span className="text-observatory-muted">▾</span>
                      </summary>
                      <dl className="space-y-1 border-t border-observatory-line/70 p-3 text-xs">
                        {rows.map((row) => (
                          <div key={row.label} className="flex justify-between gap-3">
                            <dt className="text-observatory-muted">{row.label}</dt>
                            <dd className="text-right tabular-nums">{row.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}

                  {problems.length > 0 && (
                    <p className="mt-2 rounded-lg border border-observatory-blocked/40 bg-observatory-blocked/10 p-2 text-[11px] text-observatory-blocked">
                      {problems[0]}
                    </p>
                  )}

                  {editing && (
                    <div className="mt-3">
                      <ItemForm
                        category={item.category}
                        initial={item}
                        submitLabel="Save changes"
                        onCancel={() => setEditingId(null)}
                        onSubmit={(input) => {
                          const result = updateItem(item.id, {
                            ...input,
                            specsAreCustom: true,
                          });

                          if (result.problems.length > 0) return result.problems;

                          setEditingId(null);
                          setNotice(`${input.displayName} updated.`);
                          return [];
                        }}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
