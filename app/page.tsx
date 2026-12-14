"use client";

import { useMemo } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import SetupPrompt from "@/components/SetupPrompt";
import TimeZoneNote from "@/components/TimeZoneNote";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useNow } from "@/hooks/useNow";
import { useSatelliteTles } from "@/hooks/useSatelliteTles";
import { evaluateObservingReport } from "@/lib/recommendations";
import { buildEventCalendar, type AstronomyEvent } from "@/lib/astronomyEvents";
import { predictPasses, type SatellitePass } from "@/lib/satellitePasses";
import { TRACKED_SATELLITES } from "@/lib/satellitePasses";

const RATING_LABELS = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  poor: "Poor",
  "not-visible": "Not visible",
} as const;

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-observatory-line px-2.5 py-1 text-[11px] text-observatory-muted">
      {children}
    </span>
  );
}

export default function Home() {
  const {
    location,
    horizon,
    bortleClass,
    telescopeId,
    eyepieceId,
  } = useObservatory();
  const nowMs = useNow();

  const reference = useMemo(
    () => (nowMs > 0 ? new Date(nowMs) : null),
    [nowMs],
  );

  const { weather, error: weatherError } = useCurrentWeather(
    location.latitude,
    location.longitude,
  );

  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);

  const report = useMemo(() => {
    if (!reference) return null;

    return evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      reference,
      bortleClass,
      { weather, telescope, eyepiece },
    );
  }, [reference, location, horizon, bortleClass, weather, telescope, eyepiece]);

  const best = useMemo(
    () =>
      report
        ? report.recommendations
            .filter((recommendation) => recommendation.observable)
            .sort((left, right) => right.score - left.score)
            .slice(0, 3)
        : [],
    [report],
  );

  const nextEvent = useMemo<AstronomyEvent | null>(() => {
    if (!reference) return null;

    const dayStart = new Date(reference);
    dayStart.setHours(0, 0, 0, 0);

    const calendar = buildEventCalendar(location, dayStart, {
      months: 3,
      horizon,
    });

    return (
      calendar.find(
        (event) => event.time.getTime() >= reference.getTime() - 3_600_000,
      ) ?? null
    );
  }, [reference, location, horizon]);

  const { records } = useSatelliteTles();

  const nextPass = useMemo<SatellitePass | null>(() => {
    if (!reference) return null;

    const iss = TRACKED_SATELLITES[0];
    const record = records[iss.noradId];
    if (!record) return null;

    return (
      predictPasses(record, location, reference, {
        days: 3,
        minElevation: 10,
      }).find((pass) => pass.visible) ?? null
    );
  }, [records, location, reference]);

  const dateLabel = reference
    ? reference.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    : "";

  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Tonight
        </h1>
        <p className="mt-0.5 text-xs text-observatory-muted">
          {dateLabel}
          {reference ? ` · ${formatTime(reference)} your time` : ""} ·{" "}
          {location.latitude.toFixed(2)}°, {location.longitude.toFixed(2)}°
        </p>
      </header>

      <SetupPrompt />

      <TimeZoneNote />

      <div className="flex flex-wrap gap-1.5">
        {report ? (
          <>
            <Chip>{report.conditions.sun.label}</Chip>
            <Chip>
              Moon {Math.round(report.conditions.moon.illumination * 100)}%
            </Chip>
            <Chip>
              {weather
                ? `${weather.cloudCover.toFixed(0)}% cloud`
                : weatherError
                  ? "Weather unavailable"
                  : "Weather…"}
            </Chip>
            <Chip>Bortle {bortleClass}</Chip>
          </>
        ) : (
          <Chip>Calculating conditions…</Chip>
        )}
      </div>

      {report && report.horizonCoverage.level !== "surveyed" && (
        <p className="text-[11px] leading-5 text-observatory-muted">
          {report.horizonCoverage.summary}{" "}
          <Link
            href="/settings#horizon"
            className="font-medium text-observatory-gold underline underline-offset-2"
          >
            Measure your horizon
          </Link>
          .
        </p>
      )}

      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Best now</h2>
          <Link
            href="/sky"
            className="inline-flex min-h-9 items-center text-xs font-medium text-observatory-gold"
          >
            Open planetarium
          </Link>
        </div>

        {best.length === 0 ? (
          <p className="rounded-lg border border-observatory-line p-3 text-sm text-observatory-muted">
            Nothing is well placed under the current model.{" "}
            <Link href="/plan" className="underline underline-offset-2">
              Plan a later window
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-observatory-line rounded-xl border border-observatory-line bg-observatory-900">
            {best.map((recommendation) => (
              <li key={recommendation.object.id}>
                <Link
                  href={`/objects/${recommendation.object.id}`}
                  className="flex min-h-14 items-center justify-between gap-3 px-3 py-2 hover:bg-observatory-950/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {recommendation.object.name}
                    </p>
                    <p className="text-[11px] text-observatory-muted">
                      {recommendation.object.type} ·{" "}
                      {recommendation.object.position.altitude.toFixed(0)}° up
                      · {recommendation.visibilityStatus.replace("-", " ")}
                    </p>
                    {recommendation.limitations[0] && (
                      <p className="line-clamp-1 text-[11px] text-observatory-muted">
                        {recommendation.limitations[0]}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-observatory-gold">
                      {Math.round(recommendation.score)}
                    </span>
                    <span className="block text-[9px] uppercase tracking-[0.1em] text-observatory-muted">
                      index
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-observatory-muted">
            Next event
          </h2>
          {nextEvent ? (
            <>
              <p className="mt-1 text-sm font-medium">{nextEvent.title}</p>
              <p className="text-[11px] text-observatory-muted">
                {nextEvent.time.toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}{" "}
                · {formatTime(nextEvent.time)} ·{" "}
                {RATING_LABELS[nextEvent.visibility.rating]}
              </p>
              <Link
                href="/plan?tab=events"
                className="mt-1 inline-flex min-h-9 items-center text-xs font-medium text-observatory-gold"
              >
                All events
              </Link>
            </>
          ) : (
            <p className="mt-1 text-xs text-observatory-muted">
              No event found in the next three months.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-observatory-muted">
            Next visible ISS pass
          </h2>
          {nextPass ? (
            <>
              <p className="mt-1 text-sm font-medium">
                {nextPass.start.toLocaleDateString(undefined, {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })}{" "}
                · {formatTime(nextPass.start)}–{formatTime(nextPass.end)}
              </p>
              <p className="text-[11px] text-observatory-muted">
                Up to {nextPass.maxElevation.toFixed(0)}° ·{" "}
                {Math.round(nextPass.durationSeconds / 60)} min
              </p>
              <Link
                href="/plan?tab=passes"
                className="mt-1 inline-flex min-h-9 items-center text-xs font-medium text-observatory-gold"
              >
                All passes
              </Link>
            </>
          ) : (
            <p className="mt-1 text-xs text-observatory-muted">
              No visible pass in the next three days.{" "}
              <Link href="/plan?tab=passes" className="underline underline-offset-2">
                Pass list
              </Link>
            </p>
          )}
        </section>
      </div>

      <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
        <Link
          href="/settings#horizon"
          className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line bg-observatory-900 px-3 text-xs font-medium text-observatory-text"
        >
          Scan horizon
        </Link>
        <Link
          href="/plan"
          className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line bg-observatory-900 px-3 text-xs font-medium text-observatory-text"
        >
          Plan tonight
        </Link>
        <Link
          href="/journal"
          className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line bg-observatory-900 px-3 text-xs font-medium text-observatory-text"
        >
          Log observation
        </Link>
      </nav>

      <p className="text-[11px] leading-4 text-observatory-muted">
        Scores are comparative suitability indices from your horizon, sky
        brightness, Moon, weather, and equipment — not probabilities.
      </p>
    </main>
  );
}
