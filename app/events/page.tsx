"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { useObservatory } from "@/context/ObservatoryContext";
import { useHourlyWeather } from "@/hooks/useHourlyWeather";
import { useNow } from "@/hooks/useNow";
import { createHourlyWeatherProvider } from "@/lib/hourlyWeather";
import {
  buildEventCalendar,
  type AstronomyEvent,
  type EventKind,
  type EventRating,
} from "@/lib/astronomyEvents";

type Filter = "all" | "meteor" | "eclipse" | "planetary";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All events" },
  { id: "meteor", label: "Meteor showers" },
  { id: "eclipse", label: "Eclipses" },
  { id: "planetary", label: "Planetary" },
];

const KIND_LABELS: Record<EventKind, string> = {
  "meteor-shower": "Meteor shower",
  "lunar-eclipse": "Lunar eclipse",
  "solar-eclipse": "Solar eclipse",
  opposition: "Opposition",
  conjunction: "Conjunction",
  elongation: "Elongation",
};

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

function matchesFilter(event: AstronomyEvent, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "meteor") return event.kind === "meteor-shower";
  if (filter === "eclipse") {
    return event.kind === "lunar-eclipse" || event.kind === "solar-eclipse";
  }

  return (
    event.kind === "opposition" ||
    event.kind === "conjunction" ||
    event.kind === "elongation"
  );
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function monthKey(date: Date): string {
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function EventCard({ event }: { event: AstronomyEvent }) {
  return (
    <li className="rounded-xl border border-gray-300 bg-white/40 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
            {KIND_LABELS[event.kind]} · {formatDate(event.time)} ·{" "}
            {formatTime(event.time)}
          </p>
          <h3 className="mt-0.5 text-base font-semibold">{event.title}</h3>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-medium ${RATING_STYLES[event.visibility.rating]}`}
        >
          {RATING_LABELS[event.visibility.rating]}
        </span>
      </div>

      <p className="mt-1 text-sm leading-5 text-gray-600 dark:text-gray-300">
        {event.description}
      </p>

      <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-gray-300">
        {event.visibility.summary}
      </p>

      <ul className="mt-2 flex flex-wrap gap-1.5">
        {event.facts.map((fact) => (
          <li
            key={fact}
            className="rounded-full border border-gray-300 px-2 py-0.5 text-[10px] text-gray-600 dark:border-gray-600 dark:text-gray-300"
          >
            {fact}
          </li>
        ))}
      </ul>

      {event.safety && (
        <p className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-xs leading-5 text-red-700 dark:text-red-300">
          <span aria-hidden="true">⚠ </span>
          {event.safety}
        </p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        {event.skyTargetId && (
          <Link
            href={`/sky/3d?target=${encodeURIComponent(event.skyTargetId)}`}
            className="inline-flex min-h-11 items-center rounded-full border border-sky-500/50 px-3 text-xs font-medium text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
          >
            Open in 3D sky
          </Link>
        )}

        <Link
          href="/plan"
          className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          Plan a session
        </Link>
      </div>
    </li>
  );
}

export default function EventsPage() {
  const { location, horizon } = useObservatory();
  const nowMs = useNow();
  const [filter, setFilter] = useState<Filter>("all");

  const { samples: hourlyWeather } = useHourlyWeather(
    location.latitude,
    location.longitude,
  );

  const weatherAt = useMemo(
    () => createHourlyWeatherProvider(hourlyWeather),
    [hourlyWeather],
  );

  const dayStartMs =
    nowMs > 0 ? Math.floor(nowMs / 86_400_000) * 86_400_000 : 0;

  const events = useMemo(() => {
    if (dayStartMs === 0) return [];

    return buildEventCalendar(location, new Date(dayStartMs), {
      months: 12,
      horizon,
      weatherAt,
    });
  }, [dayStartMs, location, horizon, weatherAt]);

  const upcoming = useMemo(
    () =>
      events.filter(
        (event) => event.time.getTime() >= nowMs - 3_600_000,
      ),
    [events, nowMs],
  );

  const visible = useMemo(
    () => upcoming.filter((event) => matchesFilter(event, filter)),
    [upcoming, filter],
  );

  const groups = useMemo(() => {
    const map = new Map<string, AstronomyEvent[]>();

    for (const event of visible) {
      const key = monthKey(event.time);
      const list = map.get(key);

      if (list) {
        list.push(event);
      } else {
        map.set(key, [event]);
      }
    }

    return [...map.entries()];
  }, [visible]);

  const nextEvent = upcoming[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
          AstroLens Observatory
        </p>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Sky Events
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
              Meteor showers, eclipses, oppositions, conjunctions, and
              elongations for the next twelve months, evaluated for your
              location and horizon.
            </p>
          </div>

          <div className="flex shrink-0 gap-2">
            <Link
              href="/sky"
              className="inline-flex min-h-11 items-center rounded-full border border-sky-500/60 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950"
            >
              Sky dashboard
            </Link>
          </div>
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400">
          {location.latitude.toFixed(3)}°, {location.longitude.toFixed(3)}° ·{" "}
          {location.elevation ?? 0} m
        </p>
      </header>

      {nextEvent && (
        <section className="rounded-xl border border-sky-500/40 bg-sky-500/5 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-600 dark:text-sky-300">
            Next up
          </p>
          <p className="mt-1 text-lg font-semibold">{nextEvent.title}</p>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            {formatDate(nextEvent.time)} · {formatTime(nextEvent.time)} ·{" "}
            {RATING_LABELS[nextEvent.visibility.rating]}
          </p>
          <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-gray-300">
            {nextEvent.visibility.summary}
          </p>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            aria-pressed={filter === option.id}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
              filter === option.id
                ? "border-sky-500/60 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                : "border-gray-300 text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {events.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-gray-500">
          Computing the event calendar for your location...
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border p-6 text-center text-sm text-gray-500">
          No events of this kind in the next twelve months.
        </p>
      ) : (
        <div className="space-y-5">
          {groups.map(([month, monthEvents]) => (
            <section key={month} className="space-y-2">
              <h2 className="text-lg font-semibold">{month}</h2>
              <ul className="space-y-2">
                {monthEvents.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <footer className="space-y-1 border-t pt-4 text-xs text-gray-500 dark:text-gray-400">
        <p>
          Meteor shower ZHR is an idealized rate under a dark sky with the
          radiant overhead. It is not a prediction of how many meteors you will
          see; local rates depend on the radiant altitude, moonlight, weather,
          and light pollution.
        </p>
        <p>
          Eclipses, oppositions, conjunctions, and elongations are computed with
          astronomy-engine for your selected location. Times are local, and an
          event is marked not visible when the target is below your horizon at
          its peak.
        </p>
        <p>
          Cloud cover comes from the hourly Open-Meteo forecast when it covers
          the event; otherwise it is omitted. Ratings combine altitude above
          your measured horizon, Moon interference, and cloud cover, and are
          comparative rather than probabilities. Times are shown in your
          device time zone.
        </p>
      </footer>
    </main>
  );
}
