"use client";

import {
  EYEPIECES,
  TELESCOPES,
  getEyepiece,
  getMagnification,
  getTelescope,
  getTrueFieldOfViewDegrees,
} from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";

/**
 * Selects representative equipment for the shared recommendation context.
 * The profiles are illustrative, not verified product specifications.
 */
export default function TelescopeSelector() {
  const {
    telescopeId,
    setTelescopeId,
    eyepieceId,
    setEyepieceId,
  } = useObservatory();
  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);
  const magnification =
    telescope && eyepiece ? getMagnification(telescope, eyepiece) : null;
  const trueField =
    telescope && eyepiece
      ? getTrueFieldOfViewDegrees(telescope, eyepiece)
      : null;

  return (
    <section className="rounded-xl border border-gray-300 bg-white/60 p-3 dark:border-gray-700 dark:bg-gray-900/40">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Your equipment</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            Choosing a telescope changes the suitability ranking.
          </p>
        </div>
        {telescope && magnification !== null && trueField !== null && (
          <p className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300">
            {magnification.toFixed(0)}× · {trueField.toFixed(2)}° field
          </p>
        )}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <label
            htmlFor="recommendation-telescope"
            className="block text-xs font-medium text-gray-600 dark:text-gray-300"
          >
            Telescope
          </label>
          <select
            id="recommendation-telescope"
            value={telescopeId ?? "naked-eye"}
            onChange={(event) => {
              setTelescopeId(
                event.target.value === "naked-eye"
                  ? null
                  : event.target.value,
              );
            }}
            className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-gray-700"
          >
            <option value="naked-eye">No telescope (naked eye)</option>
            {TELESCOPES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} · {entry.apertureMm} mm
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="recommendation-eyepiece"
            className="block text-xs font-medium text-gray-600 dark:text-gray-300"
          >
            Eyepiece
          </label>
          <select
            id="recommendation-eyepiece"
            value={eyepieceId}
            disabled={!telescope}
            onChange={(event) => setEyepieceId(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700"
          >
            {EYEPIECES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} · {entry.focalLengthMm} mm
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
        Representative equipment profiles, not verified product specifications.
        True field assumes a 52° apparent field for the selected eyepiece.
      </p>
    </section>
  );
}
