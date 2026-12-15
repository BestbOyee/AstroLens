"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import { useMemo } from "react";
import Link from "next/link";

import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useNow } from "@/hooks/useNow";
import { selectObservingGear } from "@/lib/equipmentGear";
import { getNakedEyeLimitForBortle } from "@/lib/optics";
import {
  buildEventCalendar,
  type EventRating,
} from "@/lib/astronomyEvents";
import {
  PLANETS,
  buildPhasePath,
  buildPlanetaryEquipmentAdvice,
  getPlanetSnapshot,
} from "@/lib/planetaryObservation";

const RATING_LABELS: Record<EventRating, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  "not-visible": "Not visible here",
};

const RATING_STYLES: Record<EventRating, string> = {
  excellent: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  good: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  fair: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  poor: "border-orange-500/40 bg-orange-500/10 text-orange-300",
  "not-visible": "border-observatory-line bg-observatory-900 text-observatory-muted",
};

function formatTime(date: Date | null): string {
  if (!date) return "—";

  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-observatory-line bg-observatory-950 p-2">
      <dt className="text-[10px] uppercase tracking-[0.12em] text-observatory-muted">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

function PhaseDisc({
  fraction,
  litSide,
}: {
  fraction: number;
  litSide: "left" | "right";
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Schematic disc, ${(fraction * 100).toFixed(0)} percent illuminated`}
      className="h-24 w-24 shrink-0 sm:h-32 sm:w-32"
    >
      <circle
        cx="50"
        cy="50"
        r="48"
        className="fill-observatory-900 stroke-observatory-line"
        strokeWidth="1"
      />
      <path d={buildPhasePath(fraction, litSide)} className="fill-amber-200" />
    </svg>
  );
}

function EyepieceView({
  planetArcmin,
  ringTilt,
  fieldDegrees,
}: {
  planetArcmin: number;
  ringTilt: number | null;
  fieldDegrees: number | null;
}) {
  const fieldArcmin = fieldDegrees === null ? null : fieldDegrees * 60;
  const size =
    fieldArcmin === null
      ? null
      : Math.max(2, (planetArcmin / fieldArcmin) * 180);

  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label="Planet size within the selected eyepiece field"
      className="h-28 w-28 shrink-0"
    >
      <circle
        cx="100"
        cy="100"
        r="95"
        className="fill-observatory-950 stroke-observatory-line"
        strokeWidth="1.5"
      />
      <line
        x1="100"
        y1="8"
        x2="100"
        y2="192"
        className="stroke-observatory-line/70"
        strokeWidth="0.75"
      />
      <line
        x1="8"
        y1="100"
        x2="192"
        y2="100"
        className="stroke-observatory-line/70"
        strokeWidth="0.75"
      />

      {size === null ? (
        <text
          x="100"
          y="104"
          textAnchor="middle"
          className="fill-observatory-muted text-[9px]"
        >
          No eyepiece
        </text>
      ) : (
        <>
          {ringTilt !== null && (
            <ellipse
              cx="100"
              cy="100"
              rx={Math.max(size, size * 2.27)}
              ry={Math.max(
                0.8,
                (Math.max(size, size * 2.27) *
                  Math.sin((Math.abs(ringTilt) * Math.PI) / 180)) /
                  2,
              )}
              className="fill-none stroke-amber-200/50"
              strokeWidth="1.2"
            />
          )}
          <circle cx="100" cy="100" r={size} className="fill-amber-200" />
        </>
      )}
    </svg>
  );
}

/**
 * Planetary detail view shown over the sky map. It is the former /planets page
 * reduced to the information a selection needs: phase, size, position, framing,
 * and the next event for that planet.
 */
export default function PlanetPanel({
  planetId,
  onSelectPlanet,
  onOpenIn3D,
  onClose,
}: {
  planetId: string;
  onSelectPlanet: (id: string) => void;
  onOpenIn3D: (id: string) => void;
  onClose: () => void;
}) {
  const { location, horizon, bortleClass, telescopeId, eyepieceId } =
    useObservatory();
  const nowMs = useNow();

  const { weather } = useCurrentWeather(location.latitude, location.longitude);
  const cloudCover = weather?.cloudCover ?? null;

  const minuteKey = nowMs > 0 ? Math.floor(nowMs / 60_000) : 0;
  const dayStartMs =
    nowMs > 0 ? Math.floor(nowMs / 86_400_000) * 86_400_000 : 0;

  // No fallback planet: an unknown id must not show another planet's sheet.
  const planet = PLANETS.find((entry) => entry.id === planetId) ?? null;

  const snapshot = useMemo(() => {
    if (!planet || minuteKey === 0) return null;

    return getPlanetSnapshot(
      planet,
      location,
      new Date(minuteKey * 60_000),
      horizon,
      cloudCover,
    );
  }, [minuteKey, planet, location, horizon, cloudCover]);

  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);

  // The active saved setup wins over the representative profiles, so this
  // sheet shows the same optics as the target card beside it.
  const { collection: equipmentCollection } = useEquipmentCollection();
  const gear = useMemo(
    () =>
      selectObservingGear(equipmentCollection, {
        nakedEyeLimitingMagnitude: getNakedEyeLimitForBortle(bortleClass),
        eyePupilMm: equipmentCollection.eyePupilMm ?? null,
      }),
    [equipmentCollection, bortleClass],
  );

  const advice = useMemo(
    () =>
      snapshot
        ? buildPlanetaryEquipmentAdvice(snapshot, telescope, eyepiece, gear)
        : null,
    [snapshot, telescope, eyepiece, gear],
  );

  const nextEvent = useMemo(() => {
    if (dayStartMs === 0 || !planet) return null;

    const calendar = buildEventCalendar(location, new Date(dayStartMs), {
      months: 12,
      horizon,
    });

    return (
      calendar.find(
        (event) =>
          (event.kind === "opposition" ||
            event.kind === "conjunction" ||
            event.kind === "elongation") &&
          event.title.includes(planet.name),
      ) ?? null
    );
  }, [dayStartMs, location, horizon, planet]);

  const litSide: "left" | "right" =
    snapshot?.elongationVisibility === "morning" ? "left" : "right";

  if (!planet) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-observatory-text">
          This link names a planet that is not in the list. Choose one below.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PLANETS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onSelectPlanet(entry.id)}
              className="min-h-11 rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
            >
              {entry.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-medium text-observatory-950"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold">
            {snapshot?.name ?? planet.name}
          </h2>
          {snapshot && (
            <p className="text-xs text-observatory-muted">
              {snapshot.phaseName} · mag {snapshot.magnitude.toFixed(1)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close planet details"
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-xl text-observatory-muted hover:bg-observatory-900 hover:text-observatory-text"
        >
          ×
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PLANETS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelectPlanet(entry.id)}
            aria-pressed={entry.id === planet.id}
            className={`min-h-10 rounded-full border px-2.5 text-[11px] font-medium ${
              entry.id === planet.id
                ? "border-observatory-gold/60 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line text-observatory-muted"
            }`}
          >
            {entry.name}
          </button>
        ))}
      </div>

      {!snapshot || !advice ? (
        <p className="rounded-lg border border-observatory-line p-4 text-center text-sm text-observatory-muted">
          Computing planet positions…
        </p>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <PhaseDisc
              fraction={snapshot.phaseFraction}
              litSide={litSide}
            />

            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-2">
              <Fact
                label="Illuminated"
                value={`${(snapshot.phaseFraction * 100).toFixed(0)}%`}
              />
              <Fact
                label="Angular size"
                value={`${snapshot.angularDiameterArcsec.toFixed(1)}″`}
              />
              <Fact
                label="Distance"
                value={`${snapshot.distanceAu.toFixed(2)} AU`}
              />
              <Fact
                label="Altitude"
                value={`${snapshot.altitude.toFixed(0)}°`}
              />
            </dl>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-2 py-0.5 font-medium ${RATING_STYLES[snapshot.rating]}`}
            >
              {RATING_LABELS[snapshot.rating]}
            </span>
            <span className="tabular-nums text-observatory-muted">
              Az {snapshot.azimuth.toFixed(0)}° · rises {formatTime(snapshot.rise)}{" "}
              · sets {formatTime(snapshot.set)}
            </span>
          </div>

          <p className="text-xs leading-5 text-observatory-muted">
            {snapshot.summary}
          </p>

          <div className="rounded-lg border border-observatory-line bg-observatory-950 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold">In the eyepiece</h3>
              <span className="text-[11px] tabular-nums text-observatory-muted">
                {advice.magnification === null
                  ? "No equipment"
                  : `${advice.magnification.toFixed(0)}×`}
              </span>
            </div>

            <div className="mt-2 flex items-center gap-3">
              <EyepieceView
                planetArcmin={advice.planetAngularSizeArcmin ?? 0}
                ringTilt={snapshot.ringTilt}
                fieldDegrees={advice.trueFieldOfViewDegrees}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs leading-5 text-observatory-muted">
                  {advice.summary}
                </p>
                {advice.planetFractionOfField !== null && (
                  <p className="text-[11px] tabular-nums text-observatory-muted">
                    {(advice.planetFractionOfField * 100).toFixed(1)}% of field
                    · useful {advice.recommendedMinMagnification}–
                    {advice.recommendedMaxMagnification}×
                  </p>
                )}
                {!advice.available && (
                  <Link
                    href={gear ? "/equipment" : "/settings#equipment"}
                    className="inline-flex min-h-11 items-center text-[11px] font-medium text-observatory-gold underline underline-offset-2"
                  >
                    {gear ? "Manage equipment" : "Choose a telescope"}
                  </Link>
                )}
              </div>
            </div>
          </div>

          {nextEvent && (
            <p className="text-xs text-observatory-muted">
              Next: {nextEvent.title} ·{" "}
              {nextEvent.time.toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}{" "}
              · {RATING_LABELS[nextEvent.visibility.rating]}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenIn3D(snapshot.id)}
              className="inline-flex min-h-11 items-center rounded-md border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
            >
              Open in 3D
            </button>
            <Link
              href={`/journal?object=${encodeURIComponent(snapshot.id)}`}
              className="inline-flex min-h-11 items-center rounded-md border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
            >
              Log observation
            </Link>
          </div>

          <details className="text-[11px] leading-4 text-observatory-muted group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
              How this is calculated
              <DisclosureChevron />
            </summary>
            <p className="pt-1">
              Angular diameter comes from the planet&apos;s equatorial radius
              and geocentric distance; phase is the illuminated fraction from
              the same geometry. The disc is schematic. Useful magnification is
              a rule of thumb (≈0.8–2× aperture in mm), not a guarantee. Rise,
              transit, and set are for today at this location; cloud cover is
              the current Open-Meteo value.
            </p>
          </details>
        </>
      )}
    </div>
  );
}
