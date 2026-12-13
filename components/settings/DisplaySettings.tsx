"use client";

import { useObservatory } from "@/context/ObservatoryContext";
import {
  DEFAULT_ACCESSIBILITY_PREFERENCES,
  DEFAULT_UNIT_PREFERENCES,
  type ApertureUnit,
  AngularSizeUnit,
  DistanceUnit,
  ElevationUnit,
  LabelContrast,
  TemperatureUnit,
  TextSize,
  WindSpeedUnit,
} from "@/lib/appSettings";

function Select<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  description,
}: {
  id: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
  description?: string;
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="block text-sm font-medium text-observatory-text">
        {label}
      </span>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {description && (
        <span className="mt-1 block text-[11px] text-observatory-muted">
          {description}
        </span>
      )}
    </label>
  );
}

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

export default function DisplaySettings() {
  const { preferences, updatePreferences } = useObservatory();
  const units = preferences.units;
  const accessibility = preferences.accessibility;

  const setUnit = <K extends keyof typeof units>(
    key: K,
    value: (typeof units)[K],
  ) => updatePreferences("units", { [key]: value });

  const setAccessibility = <K extends keyof typeof accessibility>(
    key: K,
    value: (typeof accessibility)[K],
  ) => updatePreferences("accessibility", { [key]: value });

  return (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
          Units
        </legend>
        <p className="text-xs text-observatory-muted">
          Values are stored in canonical units and converted only for display.
          Changing a unit never changes a measurement.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select<DistanceUnit>
            id="unit-distance"
            label="Stellar distance"
            value={units.distance}
            options={[
              { value: "ly", label: "Light-years" },
              { value: "pc", label: "Parsecs" },
            ]}
            onChange={(value) => setUnit("distance", value)}
          />
          <Select<ApertureUnit>
            id="unit-aperture"
            label="Telescope aperture"
            value={units.aperture}
            options={[
              { value: "mm", label: "Millimetres" },
              { value: "in", label: "Inches" },
            ]}
            onChange={(value) => setUnit("aperture", value)}
          />
          <Select<AngularSizeUnit>
            id="unit-angular"
            label="Angular size"
            value={units.angularSize}
            options={[
              { value: "auto", label: "Automatic" },
              { value: "deg", label: "Degrees" },
              { value: "arcmin", label: "Arcminutes" },
              { value: "arcsec", label: "Arcseconds" },
            ]}
            onChange={(value) => setUnit("angularSize", value)}
          />
          <Select<TemperatureUnit>
            id="unit-temperature"
            label="Temperature"
            value={units.temperature}
            options={[
              { value: "c", label: "Celsius" },
              { value: "f", label: "Fahrenheit" },
            ]}
            onChange={(value) => setUnit("temperature", value)}
          />
          <Select<WindSpeedUnit>
            id="unit-wind"
            label="Wind speed"
            value={units.windSpeed}
            options={[
              { value: "kmh", label: "km/h" },
              { value: "mph", label: "mph" },
              { value: "ms", label: "m/s" },
            ]}
            onChange={(value) => setUnit("windSpeed", value)}
          />
          <Select<ElevationUnit>
            id="unit-elevation"
            label="Elevation"
            value={units.elevation}
            options={[
              { value: "m", label: "Metres" },
              { value: "ft", label: "Feet" },
            ]}
            onChange={(value) => setUnit("elevation", value)}
          />
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
          Accessibility
        </legend>
        <Select<TextSize>
          id="text-size"
          label="Interface text size"
          value={accessibility.textSize}
          options={[
            { value: "normal", label: "Normal" },
            { value: "large", label: "Large" },
            { value: "xlarge", label: "Extra large" },
          ]}
          onChange={(value) => setAccessibility("textSize", value)}
        />
        <Toggle
          label="High contrast"
          checked={accessibility.highContrast}
          onChange={(value) => setAccessibility("highContrast", value)}
          description="Stronger text and border contrast across the app."
        />
        <Toggle
          label="Reduced motion"
          checked={accessibility.reducedMotion}
          onChange={(value) => setAccessibility("reducedMotion", value)}
          description="Camera centring jumps instead of animating; decorative transitions are shortened."
        />
        <Toggle
          label="Larger touch targets"
          checked={accessibility.largeTouchTargets}
          onChange={(value) => setAccessibility("largeTouchTargets", value)}
          description="Raises the minimum size of buttons and links."
        />
        <Select<LabelContrast>
          id="label-contrast"
          label="Star label contrast"
          value={accessibility.labelContrast}
          options={[
            { value: "normal", label: "Normal" },
            { value: "high", label: "High" },
          ]}
          onChange={(value) => setAccessibility("labelContrast", value)}
          description="High uses a brighter label fill and a stronger outline."
        />
      </fieldset>

      <button
        type="button"
        onClick={() => {
          updatePreferences("units", DEFAULT_UNIT_PREFERENCES);
          updatePreferences(
            "accessibility",
            DEFAULT_ACCESSIBILITY_PREFERENCES,
          );
        }}
        className="min-h-11 rounded-lg border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:border-observatory-gold/50 hover:text-observatory-text"
      >
        Reset units and accessibility
      </button>
    </div>
  );
}
