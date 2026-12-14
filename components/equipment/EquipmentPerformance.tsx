"use client";

import { useState } from "react";

import DisclosureChevron from "@/components/DisclosureChevron";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useObservatory } from "@/context/ObservatoryContext";
import type { ObservingGear } from "@/lib/equipmentGear";
import { selectObservingGear } from "@/lib/equipmentGear";
import {
  OPTICAL_FORMULAS,
  getNakedEyeLimitForBortle,
  type CalculationMethod,
} from "@/lib/optics";

function formatNumber(value: number | null, digits: number): string {
  return value === null ? "—" : value.toFixed(digits);
}

function MethodTag({ method }: { method: CalculationMethod }) {
  return (
    <span className="ml-1 rounded border border-observatory-line px-1 py-px text-[9px] uppercase tracking-wide text-observatory-muted">
      {method === "theoretical" ? "theory" : "approx"}
    </span>
  );
}

function Row({
  label,
  value,
  method,
  note,
}: {
  label: string;
  value: string;
  method?: CalculationMethod;
  note?: string | null;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wide text-observatory-muted">
        {label}
        {method && <MethodTag method={method} />}
      </dt>
      <dd className="truncate text-sm font-medium tabular-nums">{value}</dd>
      {note && (
        <p className="mt-0.5 text-[10px] leading-4 text-observatory-muted">
          {note}
        </p>
      )}
    </div>
  );
}

/** The active setup's calculated performance, with method and assumptions. */
export function EquipmentPerformance({ gear }: { gear: ObservingGear }) {
  const visual = gear.visual;
  const imaging = gear.imaging;

  return (
    <div className="space-y-3 rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Active setup performance</h2>
        <p className="text-[11px] text-observatory-muted">
          {gear.configurationName}
          {gear.telescope ? ` · ${gear.telescope.name}` : ""}
          {gear.eyepiece ? ` · ${gear.eyepiece.name}` : ""}
        </p>
      </div>

      {visual?.available ? (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Row
              label="Aperture (given)"
              value={
                visual.apertureMm === null
                  ? "—"
                  : `${formatNumber(visual.apertureMm, 0)} mm`
              }
            />
            <Row
              label="Effective focal length"
              value={
                visual.effectiveFocalLengthMm === null
                  ? "—"
                  : `${formatNumber(visual.effectiveFocalLengthMm, 0)} mm`
              }
              method="approximate"
              note={
                visual.combinedFactor !== null &&
                visual.combinedFactor !== 1
                  ? `Accessory factor ${visual.combinedFactor.toFixed(2)}×.`
                  : null
              }
            />
            <Row
              label="Focal ratio"
              value={
                visual.focalRatio === null
                  ? "—"
                  : `f/${formatNumber(visual.focalRatio, 1)}`
              }
              method="approximate"
            />
            <Row
              label="Eyepiece (given)"
              value={
                visual.eyepieceFocalLengthMm === null
                  ? "—"
                  : `${formatNumber(visual.eyepieceFocalLengthMm, 1)} mm`
              }
            />
            <Row
              label="Magnification"
              value={
                visual.magnification === null
                  ? "—"
                  : `${formatNumber(visual.magnification, 0)}×`
              }
              method="approximate"
            />
            <Row
              label="True field"
              value={
                visual.trueFieldDegrees === null
                  ? "—"
                  : `${formatNumber(visual.trueFieldDegrees, 2)}°`
              }
              method="approximate"
              note={
                visual.trueFieldMethod === "field-stop"
                  ? "From the field stop."
                  : visual.trueFieldMethod === "afov"
                    ? "Apparent-field estimate."
                    : null
              }
            />
            <Row
              label="Exit pupil"
              value={
                visual.exitPupilMm === null
                  ? "—"
                  : `${formatNumber(visual.exitPupilMm, 1)} mm`
              }
              method="approximate"
              note={
                visual.exitPupilCheck === "larger"
                  ? "Larger than your pupil."
                  : visual.exitPupilCheck === "unknown"
                    ? "Set your pupil below to compare."
                    : null
              }
            />
            <Row
              label="Dawes limit"
              value={
                visual.dawesLimitArcsec === null
                  ? "—"
                  : `${formatNumber(visual.dawesLimitArcsec, 2)}″`
              }
              method="theoretical"
            />
            <Row
              label="Collecting area"
              value={
                visual.lightGatheringAreaCm2 === null
                  ? "—"
                  : `${formatNumber(visual.lightGatheringAreaCm2, 0)} cm²`
              }
              method="theoretical"
            />
          </dl>

          {visual.limitingMagnitudeEstimate !== null && (
            <p className="text-[10px] leading-4 text-observatory-muted">
              Limiting magnitude ≈{" "}
              {formatNumber(visual.limitingMagnitudeEstimate, 1)} in a Bortle{" "}
              sky, from the aperture-to-pupil area ratio. This is an estimate:
              seeing, optical quality, magnification, and experience all shift
              it.
            </p>
          )}

          {visual.notes.length > 0 && (
            <ul className="space-y-1 text-[10px] leading-4 text-observatory-muted">
              {visual.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-[11px] leading-4 text-observatory-muted">
          Add a telescope and an eyepiece with focal lengths to see
          magnification, true field, and exit pupil. A value with no source
          specification is left blank rather than guessed.
        </p>
      )}

      {imaging && (
        <div className="space-y-2 border-t border-observatory-line/60 pt-3">
          <h3 className="text-xs font-semibold">
            Imaging: {gear.camera?.name ?? "no camera selected"}
          </h3>
          {imaging.available ? (
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Row
                label="Sensor (given)"
                value={`${formatNumber(imaging.sensorWidthMm, 1)} × ${formatNumber(imaging.sensorHeightMm, 1)} mm`}
              />
              <Row
                label="Field width"
                value={
                  imaging.widthDegrees === null
                    ? "—"
                    : `${formatNumber(imaging.widthDegrees, 2)}°`
                }
                method="approximate"
              />
              <Row
                label="Field height"
                value={
                  imaging.heightDegrees === null
                    ? "—"
                    : `${formatNumber(imaging.heightDegrees, 2)}°`
                }
                method="approximate"
              />
              <Row
                label="Field diagonal"
                value={
                  imaging.diagonalDegrees === null
                    ? "—"
                    : `${formatNumber(imaging.diagonalDegrees, 2)}°`
                }
                method="approximate"
              />
              <Row
                label="Image scale"
                value={
                  imaging.pixelScaleArcsecPerPixel === null
                    ? "—"
                    : `${formatNumber(imaging.pixelScaleArcsecPerPixel, 2)}″/px`
                }
                method="approximate"
              />
              <Row
                label="Resolution (given)"
                value={
                  imaging.megapixels === null
                    ? "—"
                    : `${formatNumber(imaging.megapixels, 1)} MP`
                }
              />
            </dl>
          ) : (
            <p className="text-[11px] leading-4 text-observatory-muted">
              Add sensor width, height, and pixel size, plus a telescope focal
              length, to calculate the imaging field and image scale.
            </p>
          )}
        </div>
      )}

      {gear.compatibility && (
        <div className="border-t border-observatory-line/60 pt-2">
          <p className="text-[11px]">
            <span className="font-medium">Compatibility:</span>{" "}
            <span
              className={
                gear.compatibility.status === "incompatible"
                  ? "text-observatory-blocked"
                  : gear.compatibility.status === "confirmed"
                    ? "text-emerald-300"
                    : "text-observatory-muted"
              }
            >
              {gear.compatibility.status === "confirmed"
                ? "confirmed for every check that ran"
                : gear.compatibility.status === "potential"
                  ? "possible, with unknowns"
                  : gear.compatibility.status === "incompatible"
                    ? "not compatible"
                    : "unknown"}
            </span>
          </p>
          {gear.compatibility.checks.length > 0 && (
            <ul className="mt-1 space-y-0.5 text-[10px] leading-4 text-observatory-muted">
              {gear.compatibility.checks.map((check) => (
                <li key={`${check.label}-${check.detail}`}>
                  {check.label}: {check.detail}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <details className="group rounded-lg border border-observatory-line/70 bg-observatory-950/40 px-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-observatory-muted [&::-webkit-details-marker]:hidden">
          How these are calculated
          <DisclosureChevron />
        </summary>
        <ul className="space-y-2 pb-3 text-[11px] leading-4 text-observatory-muted">
          {Object.values(OPTICAL_FORMULAS).map((entry) => (
            <li key={entry.label}>
              <span className="text-observatory-text">{entry.label}:</span>{" "}
              <code className="text-[10px]">{entry.formula}</code>.{" "}
              {entry.assumptions}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

/**
 * The page-level performance card for the active configuration, plus the
 * observer's pupil diameter. Nothing is shown when no setup is active, because
 * there is no saved configuration to describe.
 */
export default function EquipmentPerformancePanel() {
  const { collection, setEyePupil } = useEquipmentCollection();
  const { bortleClass } = useObservatory();
  const gear = selectObservingGear(collection, {
    nakedEyeLimitingMagnitude: getNakedEyeLimitForBortle(bortleClass),
    eyePupilMm: collection.eyePupilMm ?? null,
  });
  const [pupilDraft, setPupilDraft] = useState(
    collection.eyePupilMm === undefined ? "" : String(collection.eyePupilMm),
  );

  if (!gear) return null;

  function commitPupil() {
    const trimmed = pupilDraft.trim();

    if (trimmed.length === 0) {
      setEyePupil(null);
      return;
    }

    const parsed = Number.parseFloat(trimmed.replace(",", "."));
    if (!Number.isFinite(parsed)) return;

    setEyePupil(parsed);
  }

  return (
    <div className="space-y-2">
      <EquipmentPerformance gear={gear} />
      <label className="flex flex-wrap items-center gap-2 rounded-lg border border-observatory-line/70 bg-observatory-950/40 p-3 text-[11px] text-observatory-muted">
        <span className="font-medium text-observatory-text">
          Your dark-adapted pupil
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={pupilDraft}
          onChange={(event) => setPupilDraft(event.target.value)}
          onBlur={commitPupil}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commitPupil();
            }
          }}
          placeholder="e.g. 6.5"
          aria-label="Your dark-adapted pupil diameter in millimetres, optional"
          className="min-h-9 w-20 rounded-md border border-observatory-line bg-observatory-900 px-2 text-sm text-observatory-text"
        />
        <span>mm, optional.</span>
        <span>
          Used only to flag an exit pupil larger than your eye; it is not
          assumed if you leave it empty.
        </span>
      </label>
    </div>
  );
}
