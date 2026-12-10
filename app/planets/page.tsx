"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useNow } from "@/hooks/useNow";
import {
  buildEventCalendar,
  type AstronomyEvent,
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
  excellent:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  good: "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  fair: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  poor: "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  "not-visible":
    "border-gray-400/40 bg-gray-500/10 text-gray-600 dark:text-gray-400",
};

function formatTime(date: Date | null): string {
  if (!date) return "—";

  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-gray-300 bg-white/40 p-2.5 dark:border-gray-700 dark:bg-gray-900/30">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-500 dark:text-gray-400">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-medium tabular-nums">{value}</p>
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
      aria-label={`Illustrated illuminated fraction ${(fraction * 100).toFixed(0)} percent`}
      className="h-32 w-32 shrink-0 sm:h-48 sm:w-48"
    >
      <circle
        cx="50"
        cy="50"
        r="48"
        className="fill-slate-800 stroke-slate-500"
        strokeWidth="1"
      />
      <path
        d={buildPhasePath(fraction, litSide)}
        className="fill-amber-100 dark:fill-amber-200"
      />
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
      aria-label="Planet size in the selected eyepiece field"
      className="h-44 w-44"
    >
      <circle
        cx="100"
        cy="100"
        r="95"
        className="fill-slate-950/60 stroke-slate-600"
        strokeWidth="1.5"
      />
      <line x1="100" y1="8" x2="100" y2="192" className="stroke-slate-700/70" strokeWidth="0.75" />
      <line x1="8" y1="100" x2="192" y2="100" className="stroke-slate-700/70" strokeWidth="0.75" />

      {size === null ? (
        <text
          x="100"
          y="104"
          textAnchor="middle"
          className="fill-slate-400 text-[9px]"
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
                (Math.max(size, size * 2.27) * Math.sin((Math.abs(ringTilt) * Math.PI) / 180)) / 2,
              )}
              className="fill-none stroke-amber-200/50"
              strokeWidth="1.2"
            />
          )}
          <circle
            cx="100"
            cy="100"
            r={size}
            className="fill-amber-100 dark:fill-amber-200"
          />
        </>
      )}
    </svg>
  );
}

export default function PlanetsPage() {
  const { location, horizon, telescopeId, eyepieceId } = useObservatory();
  const nowMs = useNow();
  const [selectedId, setSelectedId] = useState("jupiter");

  const { weather } = useCurrentWeather(location.latitude, location.longitude);
  const cloudCover = weather?.cloudCover ?? null;

  const minuteKey = nowMs > 0 ? Math.floor(nowMs / 60_000) : 0;
  const dayStartMs =
    nowMs > 0 ? Math.floor(nowMs / 86_400_000) * 86_400_000 : 0;

  const planet = PLANETS.find((entry) => entry.id === selectedId) ?? PLANETS[3];

  const snapshot = useMemo(() => {
    if (minuteKey === 0) return null;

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

  const advice = useMemo(
    () =>
      snapshot
        ? buildPlanetaryEquipmentAdvice(snapshot, telescope, eyepiece)
        : null,
    [snapshot, telescope, eyepiece],
  );

  const calendar = useMemo<AstronomyEvent[]>(() => {
    if (dayStartMs === 0) return [];

    return buildEventCalendar(location, new Date(dayStartMs), {
      months: 12,
      horizon,
    });
  }, [dayStartMs, location, horizon]);

  const events = useMemo(
    () =>
      calendar.filter(
        (event) =>
          (event.kind === "opposition" ||
            event.kind === "conjunction" ||
            event.kind === "elongation") &&
          event.title.includes(planet.name),
      ),
    [calendar, planet.name],
  );

  const litSide: "left" | "right" =
    snapshot?.elongationVisibility === "morning" ? "left" : "right";

  const moonText = snapshot
    ? `Moon ${(snapshot.moonIllumination * 100).toFixed(0)}% · ${snapshot.moonSeparation.toFixed(0)}° away`
    : "—";

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
          AstroLens Observatory
        </p>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Planetary Observation
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
              Apparent size, phase, position, rise and set, and equipment
              framing for the five bright planets, computed for your location
              and measured horizon.
            </p>
          </div>

          <div className="flex shrink-0 gap-2">
            <Link
              href="/events"
              className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Sky events
            </Link>
            <Link
              href="/sky/3d"
              className="inline-flex min-h-11 items-center rounded-full border border-sky-500/60 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950"
            >
              3D sky
            </Link>
          </div>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {PLANETS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setSelectedId(entry.id)}
            aria-pressed={entry.id === planet.id}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
              entry.id === planet.id
                ? "border-sky-500/60 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : "border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            }`}
          >
            {entry.name}
          </button>
        ))}
      </div>

      {!snapshot || !advice ? (
        <p className="rounded-xl border p-6 text-center text-sm text-gray-500">
          Computing planet positions...
        </p>
      ) : (
        <>
          <section className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
            <div className="rounded-xl border border-gray-300 bg-white/40 p-4 dark:border-gray-700 dark:bg-gray-900/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-bold">{snapshot.name}</h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {snapshot.phaseName} · {(snapshot.phaseFraction * 100).toFixed(0)}% illuminated ·
                    mag {snapshot.magnitude.toFixed(1)}
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${RATING_STYLES[snapshot.rating]}`}
                >
                  {RATING_LABELS[snapshot.rating]}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-3 sm:gap-4">
                <PhaseDisc
                  fraction={snapshot.phaseFraction}
                  litSide={litSide}
                />

                <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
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
                    label="Magnitude"
                    value={snapshot.magnitude.toFixed(1)}
                  />
                </div>
              </div>

              <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-gray-300">
                {snapshot.description}
              </p>
              <p className="mt-1 text-sm leading-6 text-gray-600 dark:text-gray-300">
                {snapshot.summary}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {moonText}
                {snapshot.cloudCover === null
                  ? ""
                  : ` · ${snapshot.cloudCover.toFixed(0)}% cloud`}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Fact
                  label="Altitude"
                  value={`${snapshot.altitude.toFixed(0)}°${
                    Math.abs(snapshot.clearAltitude - snapshot.altitude) > 0.5
                      ? ` (${snapshot.clearAltitude.toFixed(0)}° clear)`
                      : ""
                  }`}
                />
                <Fact
                  label="Azimuth"
                  value={`${snapshot.azimuth.toFixed(0)}°`}
                />
                <Fact label="Elongation" value={`${snapshot.elongationDegrees.toFixed(0)}°`} />
                <Fact
                  label="Sun altitude"
                  value={`${snapshot.sunAltitude.toFixed(0)}°`}
                />
                <Fact label="Rises" value={formatTime(snapshot.rise)} />
                <Fact
                  label="Transits"
                  value={
                    snapshot.transit
                      ? `${formatTime(snapshot.transit)}${
                          snapshot.transitAltitude === null
                            ? ""
                            : ` · ${snapshot.transitAltitude.toFixed(0)}°`
                        }`
                      : "—"
                  }
                />
                <Fact label="Sets" value={formatTime(snapshot.set)} />
              </div>

              {snapshot.ringTilt !== null && (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  Ring tilt {snapshot.ringTilt.toFixed(1)}° from edge-on.
                </p>
              )}
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-gray-300 bg-white/40 p-4 dark:border-gray-700 dark:bg-gray-900/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">In the eyepiece</h3>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400">
                    {advice.magnification === null
                      ? "No equipment selected"
                      : `${advice.magnification.toFixed(0)}×`}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-4">
                  <EyepieceView
                    planetArcmin={advice.planetAngularSizeArcmin ?? 0}
                    ringTilt={snapshot.ringTilt}
                    fieldDegrees={advice.trueFieldOfViewDegrees}
                  />

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-sm leading-5 text-gray-600 dark:text-gray-300">
                      {advice.summary}
                    </p>
                    {advice.planetFractionOfField !== null && (
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Planet covers{" "}
                        {(advice.planetFractionOfField * 100).toFixed(1)}% of
                        the field · useful{" "}
                        {advice.recommendedMinMagnification}–
                        {advice.recommendedMaxMagnification}×
                      </p>
                    )}
                    {!advice.available && (
                      <Link
                        href="/recommendations"
                        className="inline-flex text-xs font-medium text-sky-700 underline underline-offset-2 dark:text-sky-300"
                      >
                        Choose a telescope and eyepiece
                      </Link>
                    )}
                  </div>
                </div>

                {advice.notes.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs leading-5 text-gray-600 dark:text-gray-300">
                    {advice.notes.map((note) => (
                      <li key={note} className="flex gap-1.5">
                        <span aria-hidden="true" className="text-sky-500">
                          ·
                        </span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-gray-300 bg-white/40 p-4 dark:border-gray-700 dark:bg-gray-900/30">
                <h3 className="text-sm font-semibold">
                  Upcoming for {snapshot.name}
                </h3>

                {events.length === 0 ? (
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    No opposition, conjunction, or elongation in the next twelve
                    months.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {events.slice(0, 3).map((event) => (
                      <li key={event.id} className="text-xs leading-5">
                        <p className="font-medium">{event.title}</p>
                        <p className="text-gray-500 dark:text-gray-400">
                          {formatDate(event.time)} · {formatTime(event.time)} ·{" "}
                          {RATING_LABELS[event.visibility.rating]}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href={`/sky/3d?target=${encodeURIComponent(snapshot.id)}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-sky-500/50 px-3 text-xs font-medium text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                  >
                    Open in 3D sky
                  </Link>
                  <Link
                    href={`/journal?object=${encodeURIComponent(snapshot.id)}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
                  >
                    Log an observation
                  </Link>
                </div>
              </div>
            </div>
          </section>

          <footer className="space-y-1 border-t pt-4 text-xs text-gray-500 dark:text-gray-400">
            <p>
              Angular diameter is computed from each planet&apos;s equatorial
              radius and the current geocentric distance. Phase is the
              illuminated fraction from the same geometry; the disc is a
              schematic, not a rendered surface.
            </p>
            <p>
              Equipment advice uses the representative telescope and eyepiece
              profiles in AstroLens. The useful magnification range is a rule of
              thumb (about 0.8–2× the aperture in millimetres), not a guarantee;
              actual detail depends on seeing, collimation, and optical quality.
            </p>
            <p>
              Rise, transit, and set are for the current local day and location.
              Cloud cover is the current Open-Meteo reading, not a measurement
              at the eyepiece.
            </p>
          </footer>
        </>
      )}
    </main>
  );
}
