"use client";

import { useObservatory } from "@/context/ObservatoryContext";
import type { ObjectCategory, VisualPreset } from "@/lib/appSettings";

const PRESETS: { id: Exclude<VisualPreset, "custom">; label: string; note: string }[] =
  [
    { id: "beginner", label: "Beginner", note: "Clear labels, brighter stars" },
    { id: "observer", label: "Observer", note: "Balanced density and labels" },
    {
      id: "scientific",
      label: "Scientific",
      note: "Faint stars, both grids, more labels",
    },
    { id: "minimal", label: "Minimal", note: "Clean star field, few overlays" },
  ];

const CATEGORIES: { id: ObjectCategory; label: string }[] = [
  { id: "planets", label: "Sun, Moon, planets" },
  { id: "galaxies", label: "Galaxies" },
  { id: "nebulae", label: "Nebulae" },
  { id: "clusters", label: "Clusters" },
];

function Toggle({
  label,
  checked,
  onChange,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  description?: string;
}) {
  return (
    <label className="flex min-h-11 items-start justify-between gap-3 rounded-lg border border-observatory-line bg-observatory-950/40 px-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm text-observatory-text">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[11px] leading-4 text-observatory-muted">
            {description}
          </span>
        )}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-5 w-5 shrink-0 accent-[#d8b56f]"
      />
    </label>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
  display,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
  display: string;
}) {
  return (
    <label className="block rounded-lg border border-observatory-line bg-observatory-950/40 px-3 py-2">
      <span className="flex items-center justify-between gap-2 text-sm text-observatory-text">
        {label}
        <span className="tabular-nums text-observatory-muted">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 h-11 w-full accent-[#d8b56f]"
      />
    </label>
  );
}

export default function PlanetariumSettings() {
  const { preferences, updatePreferences, applyVisualPreset } =
    useObservatory();
  const planetarium = preferences.planetarium;

  const set = <K extends keyof typeof planetarium>(
    key: K,
    value: (typeof planetarium)[K],
  ) => updatePreferences("planetarium", { [key]: value });

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="visual-preset"
          className="block text-sm font-medium text-observatory-text"
        >
          Visual preset
        </label>
        <select
          id="visual-preset"
          value={planetarium.preset}
          onChange={(event) => {
            const value = event.target.value;
            if (value !== "custom") {
              applyVisualPreset(value as Exclude<VisualPreset, "custom">);
            }
          }}
          className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
        >
          {planetarium.preset === "custom" && (
            <option value="custom">Custom</option>
          )}
          {PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label} — {preset.note}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-observatory-muted">
          A preset sets the appearance below. Changing any option afterwards
          marks it Custom.
        </p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
          Stars
        </legend>
        <Range
          label="Limiting magnitude"
          value={planetarium.limitingMagnitude}
          min={3}
          max={6.5}
          step={0.5}
          onChange={(value) => set("limitingMagnitude", value)}
          display={`V ≤ ${planetarium.limitingMagnitude.toFixed(1)}`}
        />
        <Range
          label="Brightness"
          value={planetarium.starBrightness}
          min={0.5}
          max={1.5}
          step={0.05}
          onChange={(value) => set("starBrightness", value)}
          display={`${Math.round(planetarium.starBrightness * 100)}%`}
        />
        <Range
          label="Star size"
          value={planetarium.starSize}
          min={0.6}
          max={1.6}
          step={0.05}
          onChange={(value) => set("starSize", value)}
          display={`${Math.round(planetarium.starSize * 100)}%`}
        />
        <Toggle
          label="Show stars"
          checked={planetarium.showStars}
          onChange={(value) => set("showStars", value)}
          description="The catalog stays searchable when stars are hidden."
        />
        <Toggle
          label="Use catalog star colours"
          checked={planetarium.starColor}
          onChange={(value) => set("starColor", value)}
          description="Colours come from measured B−V; off draws a neutral field."
        />
        <Toggle
          label="Star names"
          checked={planetarium.showStarNames}
          onChange={(value) => set("showStarNames", value)}
          description="Only bright stars at the current zoom are labelled."
        />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
          Constellations and references
        </legend>
        <Toggle
          label="Object names"
          checked={planetarium.showObjectLabels}
          onChange={(value) => set("showObjectLabels", value)}
          description="Names for catalog markers; hidden names remain searchable."
        />
        <Toggle
          label="Constellation lines"
          checked={planetarium.showConstellationLines}
          onChange={(value) => set("showConstellationLines", value)}
        />
        <Toggle
          label="Constellation names"
          checked={planetarium.showConstellationNames}
          onChange={(value) => set("showConstellationNames", value)}
        />
        <Toggle
          label="Horizontal grid"
          checked={planetarium.showGrid}
          onChange={(value) => set("showGrid", value)}
          description="Altitude and azimuth rings."
        />
        <Toggle
          label="Equatorial grid"
          checked={planetarium.showEquatorialGrid}
          onChange={(value) => set("showEquatorialGrid", value)}
          description="Right ascension and declination, precessed to now."
        />
        <Toggle
          label="Cardinal directions"
          checked={planetarium.showCardinalDirections}
          onChange={(value) => set("showCardinalDirections", value)}
        />
        <Toggle
          label="Zenith marker"
          checked={planetarium.showZenith}
          onChange={(value) => set("showZenith", value)}
        />
        <Toggle
          label="Measured horizon"
          checked={planetarium.showHorizon}
          onChange={(value) => set("showHorizon", value)}
        />
        <Toggle
          label="Ground veil"
          checked={planetarium.showGround}
          onChange={(value) => set("showGround", value)}
          description="Dim the lower hemisphere without hiding it."
        />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
          Object markers
        </legend>
        {CATEGORIES.map((category) => (
          <Toggle
            key={category.id}
            label={category.label}
            checked={planetarium.objectVisibility[category.id]}
            onChange={(value) =>
              set("objectVisibility", {
                ...planetarium.objectVisibility,
                [category.id]: value,
              })
            }
            description="Hides markers only; calculations and search still include them."
          />
        ))}
      </fieldset>

      <button
        type="button"
        onClick={() => applyVisualPreset("observer")}
        className="min-h-11 rounded-lg border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:border-observatory-gold/50 hover:text-observatory-text"
      >
        Reset appearance to Observer
      </button>
    </div>
  );
}
