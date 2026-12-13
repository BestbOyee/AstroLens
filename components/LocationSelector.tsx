"use client";

import { useState } from "react";
import type { ObserverLocation } from "@/types/astronomy";
import { useObservatory } from "@/context/ObservatoryContext";
import { elevationToMetres, metresToElevation } from "@/lib/units";

type LocationSelectorProps = {
  location: ObserverLocation;
  onChange: (location: ObserverLocation) => void;
};

/**
 * Observing sites are profiles, not just coordinates: each one keeps its own
 * horizon, Bortle estimate, and notes. Selecting a profile applies all three
 * together, so an obstruction measured at home can never leak into a dark-site
 * calculation.
 */
export default function LocationSelector({
  location,
  onChange,
}: LocationSelectorProps) {
  const {
    profiles,
    activeProfileId,
    defaultProfileId,
    addProfile,
    updateProfile,
    deleteProfile,
    setActiveProfile,
    setDefaultProfile,
    confirmLocation,
    preferences,
  } = useObservatory();

  const [locationName, setLocationName] = useState("");
  const [locationNotes, setLocationNotes] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editTimeZone, setEditTimeZone] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState("");
  const [saveError, setSaveError] = useState("");
  // A controlled number input cannot hold intermediate text like "-" or
  // "51.", and committing on every keystroke moves the caret, so a west
  // longitude could never be typed cleanly. The focused field keeps its raw
  // text and commits once, on blur or Enter.
  const [draft, setDraft] = useState<{
    field: "latitude" | "longitude" | "elevation";
    value: string;
  } | null>(null);

  const DRAFT_RANGES: Record<
    "latitude" | "longitude" | "elevation",
    [number, number] | null
  > = {
    latitude: [-90, 90],
    longitude: [-180, 180],
    elevation: null,
  };

  function parseDraft(
    field: "latitude" | "longitude" | "elevation",
    raw: string,
  ): number | null {
    const trimmed = raw.trim();
    if (trimmed === "") return null;

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return null;

    const range = DRAFT_RANGES[field];
    if (range && (parsed < range[0] || parsed > range[1])) return null;

    return parsed;
  }

  function commitDraft(field: "latitude" | "longitude" | "elevation") {
    if (draft && draft.field === field) {
      const parsed = parseDraft(field, draft.value);
      if (parsed !== null) {
        updateLocation(
          field,
          field === "elevation"
            ? elevationToMetres(parsed, preferences.units.elevation)
            : parsed,
        );
      }
    }

    setDraft(null);
  }

  const draftIsInvalid = (() => {
    if (!draft) return false;
    return (
      draft.value.trim() !== "" && parseDraft(draft.field, draft.value) === null
    );
  })();

  function updateLocation(field: keyof ObserverLocation, value: number) {
    if (!Number.isFinite(value)) return;

    if (field === "latitude" && (value < -90 || value > 90)) return;
    if (field === "longitude" && (value < -180 || value > 180)) return;

    onChange({ ...location, [field]: value });
    confirmLocation();
  }

  function useMyLocation() {
    setGeoError("");

    if (!("geolocation" in navigator)) {
      setGeoError("Geolocation is not supported by this browser.");
      return;
    }

    setGeoLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        onChange({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          elevation:
            position.coords.altitude !== null &&
            Number.isFinite(position.coords.altitude)
              ? position.coords.altitude
              : location.elevation ?? 0,
        });
        confirmLocation();
        setGeoLoading(false);
      },
      (error) => {
        const messages: Record<number, string> = {
          1: "Location permission was denied. Allow location access in your browser settings and try again.",
          2: "Your current location could not be determined. Try again or enter coordinates manually.",
          3: "The location request timed out. Please try again.",
        };

        setGeoError(
          messages[error.code] ??
            "Unable to retrieve your location. Enter coordinates manually.",
        );
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  function saveCurrentLocation() {
    setSaveError("");

    const name = locationName.trim();

    if (!name) {
      setSaveError("Enter a name for this observing site.");
      return;
    }

    if (
      !Number.isFinite(location.latitude) ||
      location.latitude < -90 ||
      location.latitude > 90 ||
      !Number.isFinite(location.longitude) ||
      location.longitude < -180 ||
      location.longitude > 180
    ) {
      setSaveError("Enter valid coordinates first.");
      return;
    }

    if (profiles.length >= 50) {
      setSaveError("The saved-site limit is 50. Delete a site before adding another.");
      return;
    }

    addProfile(name, locationNotes);
    setLocationName("");
    setLocationNotes("");
  }

  function startEditing(id: string) {
    const profile = profiles.find((entry) => entry.id === id);
    if (!profile) return;

    setEditingId(id);
    setEditName(profile.name);
    setEditNotes(profile.notes);
    setEditTimeZone(profile.timeZone ?? "");
  }

  function saveEditing(id: string) {
    const name = editName.trim();

    if (!name) {
      setSaveError("A site name cannot be empty.");
      return;
    }

    updateProfile(id, {
      name,
      notes: editNotes.trim().slice(0, 500),
      timeZone: editTimeZone.trim()
        ? editTimeZone.trim().slice(0, 64)
        : undefined,
    });
    setEditingId(null);
    setSaveError("");
  }

  const inputClass =
    "mt-1 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 py-2 text-sm text-white outline-none focus:border-observatory-gold/50";

  const labelClass = "block text-sm font-medium text-observatory-text";

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-semibold text-white">Observing sites</h3>
        <p className="mt-1 text-sm text-observatory-muted">
          Each site keeps its own coordinates, horizon, and light-pollution
          estimate. Switching sites updates every calculation.
        </p>
      </div>

      <div>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={geoLoading}
          className="rounded-lg bg-observatory-gold px-4 py-2.5 text-sm font-semibold text-observatory-950 transition hover:bg-observatory-gold/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {geoLoading ? "Finding your location..." : "Use my location"}
        </button>

        <p className="mt-2 text-xs text-observatory-muted">
          Your browser will ask for permission. Location access generally
          requires HTTPS or localhost. This updates the active site.
        </p>

        {geoError && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {geoError}
          </p>
        )}
      </div>

      <div>
        <h4 className="text-sm font-semibold text-observatory-text">
          Saved sites
        </h4>

        {profiles.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-observatory-line px-3 py-3 text-xs text-observatory-muted">
            No saved sites yet. Enter coordinates below, then save them with a
            name so the horizon stays attached to this place.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {profiles.map((profile) => {
              const active = profile.id === activeProfileId;
              const isDefault = profile.id === defaultProfileId;

              return (
                <li
                  key={profile.id}
                  className={`rounded-lg border px-3 py-2 ${
                    active
                      ? "border-observatory-gold/60 bg-observatory-gold/10"
                      : "border-observatory-line bg-observatory-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveProfile(profile.id)}
                      aria-pressed={active}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-observatory-text">
                          {profile.name}
                        </span>
                        {active && (
                          <span className="rounded-full bg-observatory-gold/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-observatory-gold">
                            Active
                          </span>
                        )}
                        {isDefault && (
                          <span className="rounded-full border border-observatory-line px-1.5 py-0.5 text-[10px] text-observatory-muted">
                            Default
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs tabular-nums text-observatory-muted">
                        {profile.latitude.toFixed(4)},{" "}
                        {profile.longitude.toFixed(4)} · Bortle{" "}
                        {profile.bortleClass} ·{" "}
                        {profile.horizon.points.length > 0
                          ? `${profile.horizon.points.length} horizon directions`
                          : "open horizon"}
                      </span>
                      {profile.notes && (
                        <span className="mt-1 block text-[11px] leading-4 text-observatory-muted">
                          {profile.notes}
                        </span>
                      )}
                    </button>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setDefaultProfile(isDefault ? null : profile.id)
                        }
                        aria-pressed={isDefault}
                        aria-label={
                          isDefault
                            ? `Unset ${profile.name} as default`
                            : `Set ${profile.name} as default`
                        }
                        className={`min-h-9 rounded-md px-2 text-xs ${
                          isDefault
                            ? "text-observatory-gold"
                            : "text-observatory-muted hover:text-observatory-text"
                        }`}
                      >
                        {isDefault ? "★" : "☆"}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(profile.id)}
                        className="min-h-9 rounded-md px-2 text-xs text-observatory-muted hover:text-observatory-text"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProfile(profile.id)}
                        aria-label={`Delete ${profile.name}`}
                        className="min-h-9 rounded-md px-2 text-xs text-observatory-muted hover:text-red-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {editingId === profile.id && (
                    <form
                      className="mt-2 space-y-2 border-t border-observatory-line/70 pt-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveEditing(profile.id);
                      }}
                    >
                      <label className="block text-xs text-observatory-muted">
                        Site name
                        <input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={60}
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-xs text-observatory-muted">
                        Time zone (optional)
                        <input
                          value={editTimeZone}
                          onChange={(event) =>
                            setEditTimeZone(event.target.value)
                          }
                          placeholder="e.g. America/New_York"
                          maxLength={64}
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-xs text-observatory-muted">
                        Notes
                        <textarea
                          value={editNotes}
                          onChange={(event) => setEditNotes(event.target.value)}
                          maxLength={500}
                          rows={2}
                          className={inputClass}
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="min-h-11 rounded-lg bg-observatory-gold px-3 text-xs font-semibold text-observatory-950"
                        >
                          Save changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-11 rounded-lg border border-observatory-line px-3 text-xs text-observatory-muted"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div>
        <h4 className="mb-3 text-sm font-semibold text-observatory-text">
          Coordinates
        </h4>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="latitude" className={labelClass}>
              Latitude (°)
            </label>
            <input
              id="latitude"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={
                draft?.field === "latitude"
                  ? draft.value
                  : String(location.latitude)
              }
              onChange={(event) =>
                setDraft({ field: "latitude", value: event.target.value })
              }
              onBlur={() => commitDraft("latitude")}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              aria-invalid={draft?.field === "latitude" && draftIsInvalid}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-observatory-muted">−90 to 90</p>
          </div>

          <div>
            <label htmlFor="longitude" className={labelClass}>
              Longitude (°)
            </label>
            <input
              id="longitude"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={
                draft?.field === "longitude"
                  ? draft.value
                  : String(location.longitude)
              }
              onChange={(event) =>
                setDraft({ field: "longitude", value: event.target.value })
              }
              onBlur={() => commitDraft("longitude")}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              aria-invalid={draft?.field === "longitude" && draftIsInvalid}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-observatory-muted">−180 to 180</p>
          </div>

          <div>
            <label htmlFor="elevation" className={labelClass}>
              Elevation ({preferences.units.elevation})
            </label>
            <input
              id="elevation"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={
                draft?.field === "elevation"
                  ? draft.value
                  : String(
                      Math.round(
                        metresToElevation(
                          location.elevation ?? 0,
                          preferences.units.elevation,
                        ),
                      ),
                    )
              }
              onChange={(event) =>
                setDraft({ field: "elevation", value: event.target.value })
              }
              onBlur={() => commitDraft("elevation")}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              aria-invalid={draft?.field === "elevation" && draftIsInvalid}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-observatory-muted">
              Above sea level; stored in metres
            </p>
          </div>
        </div>

        {draftIsInvalid && (
          <p role="alert" className="mt-2 text-xs text-amber-300">
            That is not a valid number for this field. Latitude must be −90 to
            90, longitude −180 to 180.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-observatory-line bg-observatory-900 p-4">
        <h4 className="text-sm font-semibold text-observatory-text">
          Save this site
        </h4>

        <p className="mt-1 text-sm text-observatory-muted">
          Saves the current coordinates, horizon, and Bortle estimate as one
          profile.
        </p>

        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            saveCurrentLocation();
          }}
        >
          <input
            type="text"
            value={locationName}
            onChange={(event) => setLocationName(event.target.value)}
            placeholder="e.g. Home, Backyard, Dark-Sky Site"
            maxLength={60}
            aria-label="Observing site name"
            className="min-w-0 w-full rounded-lg border border-observatory-line bg-observatory-900 px-3 py-2 text-sm text-observatory-text outline-none focus:border-observatory-gold/50"
          />
          <textarea
            value={locationNotes}
            onChange={(event) => setLocationNotes(event.target.value)}
            placeholder="Optional notes: access, power, typical conditions"
            maxLength={500}
            rows={2}
            aria-label="Observing site notes"
            className="min-w-0 w-full rounded-lg border border-observatory-line bg-observatory-900 px-3 py-2 text-sm text-observatory-text outline-none focus:border-observatory-gold/50"
          />
          <button
            type="submit"
            className="rounded-lg border border-observatory-line px-4 py-2 text-sm font-medium text-observatory-text transition hover:border-observatory-gold/50 hover:bg-observatory-800"
          >
            Save site
          </button>
        </form>

        {saveError && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {saveError}
          </p>
        )}
      </div>
    </div>
  );
}
