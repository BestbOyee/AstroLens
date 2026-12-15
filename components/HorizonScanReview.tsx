"use client";

import { useMemo, useState } from "react";

import type { HorizonScanFrame } from "@/components/HorizonScanner";
import type { HorizonPoint } from "@/types/astronomy";
import { formatMeasurementSource } from "@/lib/horizonMeasurements";
import {
  compareHorizonMeasurement,
  findComparableMeasurement,
} from "@/lib/horizonRescan";
import {
  applyCalibratedSuggestions,
  applyOpenSkySuggestions,
  buildReviewMeasurements,
  buildReviewStates,
  filterReviewStates,
  reviewMeasurementUncertaintyDegrees,
  sortReviewStates,
  summarizeReview,
  type ReviewFilter,
  type ReviewFlag,
  type ReviewFrameState,
  type ReviewedHorizonMeasurement,
} from "@/lib/horizonReview";

export type { ReviewedHorizonMeasurement };

interface HorizonScanReviewProps {
  frames: HorizonScanFrame[];
  onSave: (measurements: ReviewedHorizonMeasurement[]) => void;
  onDiscard?: () => void;
  /** Stored measurements, shown as the previous value for each direction. */
  previous?: readonly HorizonPoint[];
}

function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

function direction(azimuth: number): string {
  const labels = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
  ];
  return labels[Math.round(normalizeAzimuth(azimuth) / 22.5) % 16];
}

function flagLabel(flag: ReviewFlag): string {
  if (flag === "failed") return "Detection failed";
  if (flag === "uncertain") return "Uncertain detection";
  if (flag === "low-quality") return "Low capture quality";
  if (flag === "uncalibrated") return "Camera not calibrated";
  if (flag === "open-sky-unconfirmed") return "Open sky needs confirmation";
  return "Analysis unavailable";
}

function flagBadgeClass(flag: ReviewFlag): string {
  if (flag === "failed" || flag === "no-analysis") {
    return "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300";
  }

  if (flag === "uncertain" || flag === "low-quality") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300";
  }

  return "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-300";
}

function cardBorderClass(state: ReviewFrameState): string {
  if (state.isInvalid) {
    return "border-red-400 dark:border-red-800";
  }
  if (state.needsAttention) {
    return "border-amber-400 dark:border-amber-800";
  }
  if (state.isReady) {
    return "border-green-300 dark:border-green-900";
  }
  return "";
}

function detectionStatus(
  analysis: HorizonScanFrame["obstruction"],
): string {
  if (!analysis) return "Analysis unavailable";
  if (analysis.outcome === "failed") return "Detection failed";
  if (analysis.outcome === "open-sky") return "Open sky";
  if (analysis.outcome === "uncertain") {
    return `Uncertain · ${analysis.obstructionPercent}% image obstruction`;
  }
  return `${analysis.obstructionPercent}% image obstruction`;
}

function measurementLabel(count: number): string {
  return `${count} measurement${count === 1 ? "" : "s"}`;
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900 sm:p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>
        {value}
      </p>
    </div>
  );
}

/**
 * The review step is the only path from scan captures to horizon-profile
 * data. Calibrated and open-sky suggestions are offered, but the observer has
 * to accept or replace them; flagged directions are reviewed first, and
 * leaving one unresolved requires an explicit confirmation.
 */
export default function HorizonScanReview({
  frames,
  onSave,
  onDiscard,
  previous = [],
}: HorizonScanReviewProps) {
  const [altitudes, setAltitudes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [confirmingSave, setConfirmingSave] = useState(false);

  const states = useMemo(
    () => buildReviewStates(frames, altitudes),
    [frames, altitudes],
  );
  const summary = useMemo(() => summarizeReview(states), [states]);
  const orderedStates = useMemo(
    () => sortReviewStates(states, "priority"),
    [states],
  );
  const visibleStates = useMemo(
    () => filterReviewStates(orderedStates, filter),
    [orderedStates, filter],
  );
  const unresolvedFlaggedStates = useMemo(
    () => orderedStates.filter((state) => state.flag !== null && !state.isReady),
    [orderedStates],
  );

  const calibratedBlankCount = states.filter(
    (state) =>
      state.decision.kind === "blank" &&
      Boolean(state.frame.calibratedAltitude) &&
      (state.frame.obstruction?.outcome === "detected" ||
        state.frame.obstruction?.outcome === "uncertain"),
  ).length;

  const openSkyBlankCount = states.filter(
    (state) =>
      state.decision.kind === "blank" &&
      state.frame.obstruction?.outcome === "open-sky",
  ).length;

  const updateAltitude = (capturedAt: string, value: string) => {
    setConfirmingSave(false);
    setAltitudes((current) => ({ ...current, [capturedAt]: value }));
  };

  const applyCalibrated = () => {
    setConfirmingSave(false);
    setAltitudes((current) =>
      applyCalibratedSuggestions(frames, current),
    );
  };

  const applyOpenSky = () => {
    setConfirmingSave(false);
    setAltitudes((current) => applyOpenSkySuggestions(frames, current));
  };

  const attemptSave = () => {
    if (!summary.canSave) return;

    if (summary.unresolvedFlagged > 0) {
      setFilter("attention");
      setConfirmingSave(true);
      return;
    }

    onSave(buildReviewMeasurements(states));
  };

  const saveAnyway = () => {
    setConfirmingSave(false);
    onSave(buildReviewMeasurements(states));
  };

  const filterTabs: Array<{
    id: ReviewFilter;
    label: string;
    count: number;
  }> = [
    { id: "attention", label: "Needs attention", count: summary.attention },
    { id: "ready", label: "Ready", count: summary.measurements },
    { id: "all", label: "All", count: summary.total },
  ];

  return (
    <section className="space-y-4 rounded-xl border border-observatory-line p-3 sm:p-5">
      <div>
        <h3 className="text-lg font-semibold">Review horizon measurements</h3>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
          Flagged directions are reviewed first. Accept a calibrated estimate,
          confirm open sky as 0°, enter a measured altitude, or leave a
          direction blank to exclude it. Nothing is added to your horizon
          profile until you save below. A direction that already has a stored
          measurement shows the previous value, and a difference larger than
          the combined uncertainty is flagged as a possible change.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat
          label="Ready to save"
          value={summary.measurements}
          tone="text-green-700 dark:text-green-400"
        />
        <Stat
          label="Flagged unresolved"
          value={summary.unresolvedFlagged}
          tone={
            summary.unresolvedFlagged > 0
              ? "text-amber-700 dark:text-amber-300"
              : "text-gray-500"
          }
        />
        <Stat
          label="Invalid values"
          value={summary.invalid}
          tone={
            summary.invalid > 0
              ? "text-red-600 dark:text-red-400"
              : "text-gray-500"
          }
        />
        <Stat
          label="Directions"
          value={summary.total}
          tone="text-gray-700 dark:text-gray-200"
        />
      </div>

      <p
        className={`rounded-lg border p-2 text-sm ${
          summary.invalid > 0
            ? "border-red-300 text-red-700 dark:border-red-900 dark:text-red-300"
            : summary.unresolvedFlagged > 0
              ? "border-amber-300 text-amber-800 dark:border-amber-900 dark:text-amber-300"
              : "border-green-300 text-green-800 dark:border-green-900 dark:text-green-300"
        }`}
      >
        {summary.invalid > 0
          ? `Fix ${summary.invalid} invalid value${
              summary.invalid === 1 ? "" : "s"
            } before saving.`
          : summary.unresolvedFlagged > 0
            ? `${summary.unresolvedFlagged} flagged direction${
                summary.unresolvedFlagged === 1 ? "" : "s"
              } still need an altitude. You will confirm before saving without them.`
            : summary.flagged > 0
              ? "Every flagged direction has an entered altitude."
              : "No direction is flagged; enter or apply altitudes as needed."}
      </p>

      {(calibratedBlankCount > 0 || openSkyBlankCount > 0) && (
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {calibratedBlankCount > 0 && (
              <button
                type="button"
                onClick={applyCalibrated}
                className="min-h-11 rounded-lg border border-blue-300 px-3 py-2 text-sm font-medium dark:border-blue-800"
              >
                Apply calibrated values ({calibratedBlankCount})
              </button>
            )}
            {openSkyBlankCount > 0 && (
              <button
                type="button"
                onClick={applyOpenSky}
                className="min-h-11 rounded-lg border border-green-300 px-3 py-2 text-sm font-medium dark:border-green-800"
              >
                Mark open sky as 0° ({openSkyBlankCount})
              </button>
            )}
          </div>
          <p className="text-xs text-gray-500">
            Bulk actions fill blank directions only; entered values and existing
            decisions are kept.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {filterTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`min-h-9 rounded-full border px-3 py-1 text-xs font-medium ${
              filter === tab.id
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-gray-300 text-gray-700 dark:border-gray-700 dark:text-gray-200"
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {visibleStates.length === 0 ? (
        <p className="rounded-lg border border-observatory-line p-4 text-sm text-gray-500">
          {filter === "attention"
            ? "Nothing needs attention. Every flagged direction has an accepted altitude."
            : filter === "ready"
              ? "No directions have an altitude yet. Apply a suggestion or enter one below."
              : "No captured directions to review."}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visibleStates.map((state) => {
            const { frame, flag } = state;
            const analysis = frame.obstruction;
            const value = altitudes[frame.capturedAt] ?? "";
            const calibrated = frame.calibratedAltitude;
            const previousPoint = findComparableMeasurement(
              frame.azimuth,
              previous,
            );
            const nextAltitude =
              state.decision.kind === "measurement"
                ? state.decision.altitude
                : null;
            const change =
              previousPoint && nextAltitude !== null
                ? compareHorizonMeasurement(previousPoint, {
                    altitude: nextAltitude,
                    uncertaintyDegrees:
                      reviewMeasurementUncertaintyDegrees(frame),
                  })
                : null;

            return (
              <article
                key={`${frame.capturedAt}-${frame.azimuth}`}
                className={`overflow-hidden rounded-lg border ${cardBorderClass(
                  state,
                )}`}
              >
                <img
                  src={frame.imageDataUrl}
                  alt={`Captured skyline at ${Math.round(
                    frame.azimuth,
                  )} degrees`}
                  className="aspect-video w-full bg-black object-cover"
                />

                <div className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {direction(frame.azimuth)} ·{" "}
                        {Math.round(frame.azimuth)}°
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {detectionStatus(analysis)}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        state.isInvalid
                          ? "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                          : state.isReady
                            ? "border-green-300 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
                            : flag
                              ? flagBadgeClass(flag)
                              : "border-gray-300 bg-gray-50 text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
                      }`}
                    >
                      {state.isInvalid
                        ? "Invalid value"
                        : state.isReady
                          ? "Ready"
                          : flag
                            ? flagLabel(flag)
                            : "Skipped"}
                    </span>
                  </div>

                  {previousPoint && (
                    <div className="rounded-lg border border-gray-200 p-2 text-xs dark:border-gray-800">
                      <p>
                        Previous measurement:{" "}
                        <span className="font-semibold tabular-nums">
                          {previousPoint.altitude.toFixed(1)}°
                        </span>
                      </p>
                      <p className="mt-1 text-gray-500">
                        {previousPoint.measurement
                          ? formatMeasurementSource(previousPoint.measurement)
                          : "Stored without provenance"}
                        {previousPoint.measurement?.reviewed === false
                          ? " · not reviewed"
                          : ""}
                      </p>

                      {change?.changed && change.deltaDegrees !== null && (
                        <p className="mt-1 font-medium text-amber-700 dark:text-amber-300">
                          Changed by{" "}
                          {change.deltaDegrees > 0 ? "+" : ""}
                          {change.deltaDegrees.toFixed(1)}° since this
                          measurement (threshold ±
                          {change.thresholdDegrees.toFixed(1)}°). Accept it
                          only if the environment really changed.
                        </p>
                      )}

                      {change && !change.changed && (
                        <p className="mt-1 text-gray-500">
                          Difference is within the ±
                          {change.thresholdDegrees.toFixed(1)}° change
                          threshold; not flagged.
                        </p>
                      )}

                      {nextAltitude === null && (
                        <p className="mt-1 text-gray-500">
                          Leave this direction blank to keep the previous
                          measurement unchanged.
                        </p>
                      )}
                    </div>
                  )}

                  {analysis?.outcome === "open-sky" ? (
                    <div className="rounded-lg border border-green-300 p-2 dark:border-green-900">
                      <p className="text-xs text-green-800 dark:text-green-300">
                        Open sky detected. Confirm 0° only if this direction is
                        truly unobstructed.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          updateAltitude(frame.capturedAt, "0.0")
                        }
                        className="mt-2 min-h-9 rounded-lg border border-observatory-line px-2 py-1 text-xs font-medium"
                      >
                        Use 0°
                      </button>
                    </div>
                  ) : calibrated ? (
                    <div className="rounded-lg border border-observatory-line p-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs text-gray-500">
                            Calibrated skyline altitude
                          </p>
                          <p className="mt-1 font-semibold tabular-nums">
                            {calibrated.altitudeDegrees.toFixed(1)}° ±{" "}
                            {calibrated.uncertaintyDegrees.toFixed(1)}°
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateAltitude(
                              frame.capturedAt,
                              calibrated.obstructionAltitudeDegrees.toFixed(1),
                            )
                          }
                          className="min-h-9 shrink-0 rounded-lg border border-observatory-line px-2 py-1 text-xs font-medium"
                        >
                          Use this altitude
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">
                        Vertical FOV{" "}
                        {calibrated.verticalFovDegrees.toFixed(1)}°{" · "}
                        camera pitch{" "}
                        {calibrated.cameraPitchDegrees.toFixed(1)}°
                      </p>
                      {flag === "low-quality" && (
                        <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                          Capture quality was low; verify this value.
                        </p>
                      )}
                    </div>
                  ) : !analysis ? (
                    <p className="rounded-lg border border-observatory-line p-2 text-xs text-gray-500">
                      Analysis is unavailable for this frame. Enter a verified
                      altitude or leave this direction blank.
                    </p>
                  ) : analysis.outcome === "failed" ? (
                    <p className="rounded-lg border border-red-300 p-2 text-xs text-red-700 dark:border-red-900 dark:text-red-300">
                      Detection failed. Enter a verified altitude or leave this
                      direction blank.
                    </p>
                  ) : (
                    <p className="rounded-lg border border-observatory-line p-2 text-xs text-gray-500">
                      No calibrated altitude is available. Calibrate the camera
                      from a clear horizon, or enter a measured altitude.
                    </p>
                  )}

                  <label className="block text-sm">
                    <span className="mb-1 block text-gray-600 dark:text-gray-300">
                      Skyline altitude to save (degrees)
                    </span>
                    <input
                      type="number"
                      min="0"
                      max="90"
                      step="0.1"
                      inputMode="decimal"
                      aria-invalid={state.isInvalid}
                      value={value}
                      onChange={(event) =>
                        updateAltitude(
                          frame.capturedAt,
                          event.target.value,
                        )
                      }
                      placeholder="Leave blank to skip"
                      className="min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2"
                    />
                  </label>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={
                        state.isInvalid
                          ? "text-red-600 dark:text-red-400"
                          : state.isReady
                            ? "text-green-700 dark:text-green-400"
                            : "text-gray-500"
                      }
                    >
                      {state.isInvalid
                        ? "Invalid value — enter 0° to 90° or clear it."
                        : state.isReady
                          ? `Will save ${
                              state.decision.kind === "measurement"
                                ? state.decision.altitude.toFixed(1)
                                : ""
                            }°.`
                          : "Left blank — this direction will not be saved."}
                    </span>

                    {value.trim() !== "" && (
                      <button
                        type="button"
                        onClick={() =>
                          updateAltitude(frame.capturedAt, "")
                        }
                        className="shrink-0 underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  {frame.quality && (
                    <p
                      className={`text-xs ${
                        frame.quality.status === "good"
                          ? "text-green-700 dark:text-green-400"
                          : frame.quality.status === "fair"
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      Capture quality: {frame.quality.score}/100 ·{" "}
                      {frame.quality.status === "good"
                        ? "Good"
                        : frame.quality.status === "fair"
                          ? "Fair"
                          : "Poor"}
                      {frame.quality.recaptureRecommended
                        ? " · recapture recommended"
                        : ""}
                    </p>
                  )}

                  {analysis && (
                    <p className="text-xs text-gray-500">
                      Skyline row: {analysis.skylineYPercent.toFixed(1)}% down
                      the frame · detection confidence{" "}
                      {analysis.confidencePercent}%
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {confirmingSave && (
        <section className="space-y-2 rounded-xl border border-amber-400 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950">
          <h4 className="font-semibold text-amber-900 dark:text-amber-100">
            Save with {summary.unresolvedFlagged} flagged direction
            {summary.unresolvedFlagged === 1 ? "" : "s"} unresolved?
          </h4>
          <p className="text-sm text-amber-900/90 dark:text-amber-100/90">
            These directions have no entered altitude. Their current profile
            values will be kept unchanged:
          </p>
          <ul className="max-h-36 space-y-1 overflow-y-auto rounded-lg bg-white/60 p-2 text-xs dark:bg-black/20">
            {unresolvedFlaggedStates.map((state) => (
              <li key={`${state.frame.capturedAt}-${state.frame.azimuth}`}>
                <span className="font-medium">
                  {direction(state.frame.azimuth)} ·{" "}
                  {Math.round(state.frame.azimuth)}°
                </span>
                {" — "}
                {state.flag ? flagLabel(state.flag) : "needs review"}
              </li>
            ))}
          </ul>
          <p className="text-xs text-amber-900/80 dark:text-amber-100/80">
            Existing profile points within 7.5° of a saved direction are
            replaced.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => setConfirmingSave(false)}
              className="min-h-11 rounded-lg border border-amber-400 px-4 py-2 text-sm font-medium dark:border-amber-700"
            >
              Back to review
            </button>
            <button
              type="button"
              onClick={saveAnyway}
              className="min-h-11 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Save and leave {summary.unresolvedFlagged} unresolved
            </button>
          </div>
        </section>
      )}

      <div className="flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {summary.measurements} of {summary.total} directions ready to save.
          </p>
          <p className="text-xs text-gray-500">
            {summary.skipped} skipped · {summary.unresolvedFlagged} flagged
            unresolved
            {summary.invalid > 0
              ? ` · ${summary.invalid} invalid`
              : ""}
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          {onDiscard && (
            <button
              type="button"
              onClick={onDiscard}
              className="min-h-11 rounded-lg border border-observatory-line px-4 py-2 text-sm font-medium"
            >
              Discard scan
            </button>
          )}
          <button
            type="button"
            disabled={!summary.canSave}
            onClick={attemptSave}
            className="min-h-11 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {summary.unresolvedFlagged > 0
              ? `Review and save ${measurementLabel(summary.measurements)}`
              : `Save ${measurementLabel(summary.measurements)}`}
          </button>
        </div>
      </div>
    </section>
  );
}
