"use client";

import { useState } from "react";

import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useObservatory } from "@/context/ObservatoryContext";
import {
  assessCompatibility,
  type CompatibilityResult,
} from "@/lib/equipmentCatalog";
import { buildObservingGear } from "@/lib/equipmentGear";
import { getNakedEyeLimitForBortle } from "@/lib/optics";
import { EquipmentPerformance } from "@/components/equipment/EquipmentPerformance";
import {
  COMPATIBILITY_LABELS,
  COMPATIBILITY_TONE,
} from "@/lib/equipmentFormat";
import {
  representativeSelection,
  resolveConfiguration,
  type EquipmentConfiguration,
  type PersonalEquipment,
} from "@/lib/equipmentCollection";

interface SetupDraft {
  name: string;
  telescopeItemId: string;
  eyepieceItemId: string;
  barlowItemId: string;
  reducerItemId: string;
  mountItemId: string;
  filterItemIds: string[];
  cameraItemIds: string[];
  accessoryItemIds: string[];
  notes: string;
  isDefault: boolean;
}

function emptyDraft(): SetupDraft {
  return {
    name: "",
    telescopeItemId: "",
    eyepieceItemId: "",
    barlowItemId: "",
    reducerItemId: "",
    mountItemId: "",
    filterItemIds: [],
    cameraItemIds: [],
    accessoryItemIds: [],
    notes: "",
    isDefault: false,
  };
}

function draftFrom(configuration: EquipmentConfiguration): SetupDraft {
  return {
    name: configuration.name,
    telescopeItemId: configuration.telescopeItemId ?? "",
    eyepieceItemId: configuration.eyepieceItemId ?? "",
    barlowItemId: configuration.barlowItemId ?? "",
    reducerItemId: configuration.reducerItemId ?? "",
    mountItemId: configuration.mountItemId ?? "",
    filterItemIds: configuration.filterItemIds,
    cameraItemIds: configuration.cameraItemIds,
    accessoryItemIds: configuration.accessoryItemIds,
    notes: configuration.notes ?? "",
    isDefault: configuration.isDefault,
  };
}

function configurationFrom(draft: SetupDraft): Omit<EquipmentConfiguration, "id"> {
  return {
    name: draft.name,
    telescopeItemId: draft.telescopeItemId || null,
    eyepieceItemId: draft.eyepieceItemId || null,
    barlowItemId: draft.barlowItemId || null,
    reducerItemId: draft.reducerItemId || null,
    mountItemId: draft.mountItemId || null,
    filterItemIds: draft.filterItemIds,
    cameraItemIds: draft.cameraItemIds,
    accessoryItemIds: draft.accessoryItemIds,
    notes: draft.notes.trim() || undefined,
    isDefault: draft.isDefault,
  };
}

function CompatibilityPanel({ result }: { result: CompatibilityResult }) {
  return (
    <div className="mt-2 rounded-lg border border-observatory-line/70 p-2">
      <p className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={`rounded-full border px-2 py-0.5 text-[11px] ${COMPATIBILITY_TONE[result.status]}`}
        >
          {COMPATIBILITY_LABELS[result.status]}
        </span>
        <span className="text-observatory-muted">
          Only checked where both records carry the needed values.
        </span>
      </p>
      {result.checks.length > 0 && (
        <ul className="mt-1 space-y-0.5 text-[11px] text-observatory-muted">
          {result.checks.map((check) => (
            <li key={`${check.label}-${check.detail}`}>
              <span className="text-observatory-text">{check.label}:</span>{" "}
              {check.detail}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function EquipmentSetups() {
  const {
    collection,
    activeConfiguration,
    addSetup,
    updateSetup,
    removeSetup,
    activateSetup,
  } = useEquipmentCollection();
  const [drafting, setDrafting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SetupDraft>(emptyDraft);
  const [problems, setProblems] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const { setTelescopeId, setEyepieceId, bortleClass } = useObservatory();

  const byCategory = (category: PersonalEquipment["category"]) =>
    collection.items.filter((item) => item.category === category);

  const telescopes = [
    ...byCategory("telescope"),
    ...byCategory("binocular"),
  ];

  function startNew() {
    setDraft(emptyDraft());
    setDrafting(true);
    setEditingId(null);
    setProblems([]);
  }

  function startEdit(configuration: EquipmentConfiguration) {
    setDraft(draftFrom(configuration));
    setEditingId(configuration.id);
    setDrafting(false);
    setProblems([]);
  }

  function save() {
    if (editingId) {
      updateSetup(editingId, configurationFrom(draft));
      setEditingId(null);
      setNotice("Setup updated.");
      return;
    }

    const result = addSetup(configurationFrom(draft));

    if (result.problems.length > 0) {
      setProblems(result.problems);
      return;
    }

    setDrafting(false);
    setProblems([]);
    setNotice(`"${draft.name}" saved.`);
  }

  function toggleIn(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
  }

  const editor = (
    <div className="space-y-2 rounded-xl border border-observatory-line bg-observatory-900 p-3">
      <label className="block text-xs font-medium text-observatory-muted">
        Setup name
        <input
          value={draft.name}
          onChange={(event) =>
            setDraft((current) => ({ ...current, name: event.target.value }))
          }
          placeholder="Visual deep-sky"
          className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm"
        />
      </label>

      <div className="grid gap-2 sm:grid-cols-2">
        {[
          {
            key: "telescopeItemId" as const,
            label: "Telescope or binoculars",
            items: telescopes,
          },
          { key: "eyepieceItemId" as const, label: "Eyepiece", items: byCategory("eyepiece") },
          { key: "barlowItemId" as const, label: "Barlow (optional)", items: byCategory("barlow") },
          { key: "reducerItemId" as const, label: "Reducer (optional)", items: byCategory("reducer") },
          { key: "mountItemId" as const, label: "Mount (optional)", items: byCategory("mount") },
        ].map((field) => (
          <label key={field.key} className="block text-xs font-medium text-observatory-muted">
            {field.label}
            <select
              value={draft[field.key]}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  [field.key]: event.target.value,
                }))
              }
              className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm text-observatory-text"
            >
              <option value="">None</option>
              {field.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.displayName}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      {[
        { key: "filterItemIds" as const, label: "Filters", items: byCategory("filter") },
        { key: "cameraItemIds" as const, label: "Cameras", items: byCategory("camera") },
        {
          key: "accessoryItemIds" as const,
          label: "Accessories",
          items: byCategory("accessory"),
        },
      ].map((group) => (
        <fieldset key={group.key} className="space-y-1">
          <legend className="text-xs font-medium text-observatory-muted">
            {group.label}
          </legend>
          {group.items.length === 0 ? (
            <p className="text-[11px] text-observatory-muted">None in your equipment.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {group.items.map((item) => (
                <label
                  key={item.id}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-observatory-line px-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={draft[group.key].includes(item.id)}
                    onChange={() =>
                      setDraft((current) => ({
                        ...current,
                        [group.key]: toggleIn(current[group.key], item.id),
                      }))
                    }
                    className="h-4 w-4"
                  />
                  {item.displayName}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      ))}

      <label className="block text-xs font-medium text-observatory-muted">
        Notes
        <textarea
          value={draft.notes}
          onChange={(event) =>
            setDraft((current) => ({ ...current, notes: event.target.value }))
          }
          rows={2}
          className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm"
        />
      </label>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.isDefault}
          onChange={(event) =>
            setDraft((current) => ({ ...current, isDefault: event.target.checked }))
          }
          className="h-5 w-5"
        />
        Make this my default setup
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
          onClick={save}
          className="min-h-11 rounded-lg bg-observatory-gold px-3 py-2 text-sm font-medium text-observatory-950"
        >
          {editingId ? "Save changes" : "Save setup"}
        </button>
        <button
          type="button"
          onClick={() => {
            setDrafting(false);
            setEditingId(null);
            setProblems([]);
          }}
          className="min-h-11 rounded-lg border border-observatory-line px-3 py-2 text-sm"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Saved setups</h2>
            <p className="mt-0.5 text-xs text-observatory-muted">
              A setup groups your own items. Compatibility is checked only where
              both records carry the needed values.
            </p>
          </div>
          <button
            type="button"
            onClick={startNew}
            className="min-h-11 rounded-lg border border-observatory-gold/50 bg-observatory-gold/10 px-3 py-2 text-sm font-medium text-observatory-gold"
          >
            New setup
          </button>
        </div>

        <p className="mt-2 text-xs text-observatory-muted">
          Active setup:{" "}
          <span className="text-observatory-text">
            {activeConfiguration?.name ?? "none selected"}
          </span>
        </p>
        {notice && (
          <p className="mt-1 text-xs text-observatory-gold" role="status">
            {notice}
          </p>
        )}
        {collection.items.length === 0 && (
          <p className="mt-2 rounded-lg border border-observatory-line/70 bg-observatory-800 p-2 text-xs text-observatory-muted">
            A setup needs at least one item. Add equipment under{" "}
            <strong>My equipment</strong> first.
          </p>
        )}
      </div>

      {drafting && editor}
      {editingId && editor}

      {collection.configurations.length === 0 && !drafting && (
        <p className="rounded-xl border border-observatory-line bg-observatory-900 p-4 text-sm text-observatory-muted">
          No setups saved yet. A setup is a reusable combination of your own
          telescope, eyepiece, mount, camera, and filters, with its own notes.
        </p>
      )}

      <ul className="space-y-2">
        {collection.configurations.map((configuration) => {
          const resolved = resolveConfiguration(collection, configuration);
          const compatible = assessCompatibility({
            telescope: resolved.telescope?.specs ?? null,
            eyepiece: resolved.eyepiece?.specs ?? null,
            barlow: resolved.barlow?.specs ?? null,
            reducer: resolved.reducer?.specs ?? null,
            filters: resolved.filters.map((item) => item.specs),
            camera: resolved.cameras[0]?.specs ?? null,
            mount: resolved.mount?.specs ?? null,
          });
          const selection = representativeSelection(configuration, collection.items);
          const isActive = collection.activeConfigurationId === configuration.id;

          return (
            <li
              key={configuration.id}
              className="rounded-xl border border-observatory-line bg-observatory-900 p-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-observatory-text">
                    {configuration.name}
                    {isActive && (
                      <span className="ml-2 rounded-full border border-observatory-gold/50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-observatory-gold">
                        active
                      </span>
                    )}
                    {configuration.isDefault && (
                      <span className="ml-2 text-[10px] uppercase tracking-wide text-observatory-muted">
                        default
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-observatory-muted">
                    {[
                      resolved.telescope?.displayName,
                      resolved.eyepiece?.displayName,
                      resolved.barlow?.displayName,
                      resolved.mount?.displayName,
                      resolved.cameras.map((item) => item.displayName).join(", "),
                      resolved.filters.map((item) => item.displayName).join(", "),
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No items selected"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        activateSetup(null);
                        return;
                      }

                      activateSetup(configuration.id);

                      // An explicit activation may move the representative
                      // selection the ranking uses, but only for a catalog entry
                      // that is one of the shipped profiles. Nothing is changed
                      // silently.
                      const next = representativeSelection(
                        configuration,
                        collection.items,
                      );

                      if (next.telescopeId) {
                        setTelescopeId(next.telescopeId);
                        if (next.eyepieceId) setEyepieceId(next.eyepieceId);
                      }

                      setNotice(
                        `"${configuration.name}" is now active. Its own specifications drive the equipment factor and the dome field indicator.`,
                      );
                    }}
                    className="min-h-11 rounded-lg border border-observatory-line px-2 text-xs"
                  >
                    {isActive ? "Active" : "Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(configuration)}
                    className="min-h-11 rounded-lg border border-observatory-line px-2 text-xs"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeSetup(configuration.id);
                      setNotice(`"${configuration.name}" removed.`);
                    }}
                    className="min-h-11 rounded-lg border border-observatory-blocked/40 px-2 text-xs text-observatory-blocked"
                  >
                    Remove
                  </button>
                </div>
              </div>

              {configuration.notes && (
                <p className="mt-1 text-xs text-observatory-text">{configuration.notes}</p>
              )}

              <CompatibilityPanel result={compatible} />
              <div className="mt-2">
                <EquipmentPerformance
                  gear={buildObservingGear({
                    configuration,
                    resolved,
                    nakedEyeLimitingMagnitude:
                      getNakedEyeLimitForBortle(bortleClass),
                    eyePupilMm: collection.eyePupilMm ?? null,
                  })}
                />
              </div>

              {isActive && (
                <p className="mt-2 rounded-lg border border-observatory-line/70 bg-observatory-950/40 p-2 text-[11px] leading-4 text-observatory-muted">
                  {selection.telescopeId
                    ? "This setup drives the equipment factor in the Sky ranking and the dome field indicator. Activating it also moved the representative telescope selection to the matching profile."
                    : "Your specifications drive this setup's equipment factor in the Sky ranking, and the dome field indicator uses the same values."}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
