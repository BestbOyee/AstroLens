"use client";

import { useObservatory } from "@/context/ObservatoryContext";
import {
  DEFAULT_NAVIGATION_PREFERENCES,
  type InitialDirection,
  type NavigationMode,
} from "@/lib/appSettings";

const DIRECTIONS: { id: InitialDirection; label: string }[] = [
  { id: "north", label: "North" },
  { id: "east", label: "East" },
  { id: "south", label: "South" },
  { id: "west", label: "West" },
  { id: "zenith", label: "Zenith" },
];

export default function NavigationSettings() {
  const { preferences, updatePreferences } = useObservatory();
  const navigation = preferences.navigation;

  const set = <K extends keyof typeof navigation>(
    key: K,
    value: (typeof navigation)[K],
  ) => updatePreferences("navigation", { [key]: value });

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="navigation-mode"
          className="block text-sm font-medium text-observatory-text"
        >
          Default navigation
        </label>
        <select
          id="navigation-mode"
          value={navigation.defaultMode}
          onChange={(event) =>
            set("defaultMode", event.target.value as NavigationMode)
          }
          className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
        >
          <option value="manual">Manual drag and pinch</option>
          <option value="motion">Motion tracking when available</option>
        </select>
        <p className="mt-1 text-xs text-observatory-muted">
          Motion still asks the browser for permission and falls back to manual
          controls when no sensor is available. The app never enables it
          silently.
        </p>
      </div>

      <label className="block rounded-lg border border-observatory-line bg-observatory-950/40 px-3 py-2">
        <span className="flex items-center justify-between gap-2 text-sm text-observatory-text">
          Drag sensitivity
          <span className="tabular-nums text-observatory-muted">
            {navigation.lookSensitivity.toFixed(1)}×
          </span>
        </span>
        <input
          type="range"
          min={0.4}
          max={2.5}
          step={0.1}
          value={navigation.lookSensitivity}
          onChange={(event) =>
            set("lookSensitivity", Number(event.target.value))
          }
          className="mt-2 h-11 w-full accent-[#d8b56f]"
        />
      </label>

      <label className="block rounded-lg border border-observatory-line bg-observatory-950/40 px-3 py-2">
        <span className="flex items-center justify-between gap-2 text-sm text-observatory-text">
          Motion smoothing
          <span className="tabular-nums text-observatory-muted">
            {navigation.smoothing.toFixed(2)} s
          </span>
        </span>
        <input
          type="range"
          min={0.02}
          max={0.5}
          step={0.01}
          value={navigation.smoothing}
          onChange={(event) => set("smoothing", Number(event.target.value))}
          className="mt-2 h-11 w-full accent-[#d8b56f]"
        />
        <span className="mt-1 block text-[11px] text-observatory-muted">
          Lower follows the sensor faster; higher is steadier.
        </span>
      </label>

      <label className="block rounded-lg border border-observatory-line bg-observatory-950/40 px-3 py-2">
        <span className="flex items-center justify-between gap-2 text-sm text-observatory-text">
          Default field of view
          <span className="tabular-nums text-observatory-muted">
            {Math.round(navigation.defaultFov)}°
          </span>
        </span>
        <input
          type="range"
          min={35}
          max={95}
          step={5}
          value={navigation.defaultFov}
          onChange={(event) => set("defaultFov", Number(event.target.value))}
          className="mt-2 h-11 w-full accent-[#d8b56f]"
        />
      </label>

      <div>
        <label
          htmlFor="initial-direction"
          className="block text-sm font-medium text-observatory-text"
        >
          Initial viewing direction
        </label>
        <select
          id="initial-direction"
          value={navigation.initialDirection}
          onChange={(event) =>
            set("initialDirection", event.target.value as InitialDirection)
          }
          className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
        >
          {DIRECTIONS.map((direction) => (
            <option key={direction.id} value={direction.id}>
              {direction.label}
            </option>
          ))}
        </select>
      </div>

      <label className="flex min-h-11 items-start justify-between gap-3 rounded-lg border border-observatory-line bg-observatory-950/40 px-3 py-2">
        <span>
          <span className="block text-sm text-observatory-text">
            Centre on selected objects
          </span>
          <span className="mt-0.5 block text-[11px] leading-4 text-observatory-muted">
            When off, choosing a search result opens its card without moving the
            camera.
          </span>
        </span>
        <input
          type="checkbox"
          checked={navigation.autoRecenter}
          onChange={(event) => set("autoRecenter", event.target.checked)}
          className="mt-1 h-5 w-5 shrink-0 accent-[#d8b56f]"
        />
      </label>

      <button
        type="button"
        onClick={() =>
          updatePreferences("navigation", DEFAULT_NAVIGATION_PREFERENCES)
        }
        className="min-h-11 rounded-lg border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:border-observatory-gold/50 hover:text-observatory-text"
      >
        Reset navigation
      </button>
    </div>
  );
}
