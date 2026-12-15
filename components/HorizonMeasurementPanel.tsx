"use client";

import type { HorizonProfile } from "@/types/astronomy";
import {
  formatMeasurementSource,
  summarizeHorizonProvenance,
} from "@/lib/horizonMeasurements";
import { listRescanTargets } from "@/lib/horizonRescan";

interface HorizonMeasurementPanelProps {
  profile: HorizonProfile;
  selectedSectors: readonly number[];
  onToggleSector: (sector: number) => void;
  onStartRescan: () => void;
}

function direction(azimuth: number): string {
  const labels = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
  ];
  return labels[Math.round((((azimuth % 360) + 360) % 360) / 22.5) % 16];
}

/**
 * Shows what the saved horizon profile is made of and lets the observer pick
 * directions to rescan. Directions not selected are never captured, so their
 * measurements and provenance survive the rescan untouched.
 */
export default function HorizonMeasurementPanel({
  profile,
  selectedSectors,
  onToggleSector,
  onStartRescan,
}: HorizonMeasurementPanelProps) {
  const targets = listRescanTargets(profile);
  const summary = summarizeHorizonProvenance(profile);

  if (targets.length === 0) {
    return null;
  }

  const selected = new Set(selectedSectors);

  return (
    <section className="space-y-3 rounded-xl border border-observatory-line p-3 sm:p-5">
      <div>
        <h2 className="text-lg font-semibold">Stored measurements</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
          {summary.total} stored direction{summary.total === 1 ? "" : "s"}:{" "}
          {summary.scanned} scanned, {summary.manual} manual
          {summary.unrecorded > 0
            ? `, ${summary.unrecorded} without recorded provenance`
            : ""}
          {summary.medianUncertaintyDegrees !== null
            ? ` · median uncertainty ±${summary.medianUncertaintyDegrees.toFixed(1)}°`
            : ""}
          . Select directions to recapture without repeating the full sweep.
        </p>
      </div>

      <div className="space-y-2">
        {targets.map((target) => {
          const isSelected = selected.has(target.sector);

          return (
            <label
              key={target.sector}
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 ${
                isSelected
                  ? "border-blue-400 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/30"
                  : "border-gray-200 dark:border-gray-800"
              }`}
            >
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggleSector(target.sector)}
                className="mt-1 h-5 w-5 shrink-0 accent-blue-600"
                aria-label={`Select sector ${target.sector + 1}, ${Math.round(
                  target.sectorCenterDegrees,
                )} degrees, for rescan`}
              />

              <span className="min-w-0">
                <span className="block text-sm font-medium">
                  Sector {String(target.sector + 1).padStart(2, "0")} ·{" "}
                  {Math.round(target.sectorCenterDegrees)}°{" "}
                  {direction(target.sectorCenterDegrees)}
                </span>

                {target.measurements.map((point) => (
                  <span
                    key={`${point.azimuth}-${point.measurement?.measuredAt ?? ""}-${point.altitude}`}
                    className="mt-1 block text-xs text-gray-500"
                  >
                    {Math.round(point.azimuth)}° ·{" "}
                    <span className="font-semibold tabular-nums text-gray-700 dark:text-gray-200">
                      {point.altitude.toFixed(1)}°
                    </span>
                    {point.measurement
                      ? ` · ${formatMeasurementSource(point.measurement)}`
                      : " · provenance not recorded"}
                  </span>
                ))}
              </span>
            </label>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onStartRescan}
          disabled={selectedSectors.length === 0}
          className="min-h-11 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Rescan selected ({selectedSectors.length})
        </button>

        <p className="text-xs text-gray-500">
          Only the selected sectors are captured. The review step compares each
          new estimate with the stored value and flags changes larger than the
          combined uncertainty; leaving a direction blank keeps it unchanged.
        </p>
      </div>
    </section>
  );
}
