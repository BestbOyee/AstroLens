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
import { formatAperture } from "@/lib/units";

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
    preferences,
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
    <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3/40">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Your equipment</h2>
          <p className="mt-0.5 text-xs text-observatory-muted">
            Choosing a telescope changes the suitability ranking.
          </p>
        </div>
        {telescope && magnification !== null && trueField !== null && (
          <p className="rounded-full border border-observatory-gold/30 bg-observatory-gold/10 px-2 py-1 text-[11px] font-medium text-observatory-gold">
            {magnification.toFixed(0)}× · {trueField.toFixed(2)}° field
          </p>
        )}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <label
            htmlFor="recommendation-telescope"
            className="block text-xs font-medium text-observatory-muted"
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
            className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm"
          >
            <option value="naked-eye">No telescope (naked eye)</option>
            {TELESCOPES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} ·{" "}
                {formatAperture(entry.apertureMm, preferences.units.aperture)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="recommendation-eyepiece"
            className="block text-xs font-medium text-observatory-muted"
          >
            Eyepiece
          </label>
          <select
            id="recommendation-eyepiece"
            value={eyepieceId}
            disabled={!telescope}
            onChange={(event) => setEyepieceId(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-transparent px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            {EYEPIECES.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name} · {entry.focalLengthMm} mm
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-4 text-observatory-muted">
        Representative equipment profiles, not verified product specifications.
        True field assumes a 52° apparent field for the selected eyepiece.
      </p>
    </section>
  );
}
