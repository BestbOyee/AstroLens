"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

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
  good: "border-observatory-gold/40 bg-observatory-gold/10 text-observatory-gold",
  fair: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  poor: "border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-300",
  "not-visible":
    "border-observatory-line/60 bg-observatory-800 text-observatory-muted dark:text-observatory-muted",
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
    <li className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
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

      <p className="mt-1 text-sm leading-5 text-observatory-muted">
        {event.description}
      </p>

      <p className="mt-1 text-xs leading-5 text-observatory-muted">
        {event.visibility.summary}
      </p>

      <ul className="mt-2 flex flex-wrap gap-1.5">
        {event.facts.map((fact) => (
          <li
            key={fact}
            className="rounded-full border border-observatory-line px-2 py-0.5 text-[10px] text-observatory-muted"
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
            href={`/sky?view=3d&target=${encodeURIComponent(event.skyTargetId)}`}
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-3 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
          >
            Open in 3D sky
          </Link>
        )}

        <Link
          href="/plan"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
        >
          Plan a session
        </Link>
      </div>
    </li>
  );
}

export default function EventsView() {
  const { location, horizon } = useObservatory();
  const nowMs = useNow();
  const [filter, setFilter] = useState<Filter>("all");
  const [range, setRange] = useState<"30d" | "12m">("30d");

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

  const visible = useMemo(() => {
    const cutoff = range === "30d" ? nowMs + 30 * 86_400_000 : Infinity;

    return upcoming.filter(
      (event) =>
        event.time.getTime() <= cutoff && matchesFilter(event, filter),
    );
  }, [upcoming, filter, range, nowMs]);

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
    <div className="space-y-5">
      <p className="text-xs text-observatory-muted">
        Next 12 months · {location.latitude.toFixed(3)}°,{" "}
        {location.longitude.toFixed(3)}° · {location.elevation ?? 0} m
      </p>

      {nextEvent && (
        <section className="rounded-xl border border-observatory-gold/40 bg-observatory-gold/5 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
            Next up
          </p>
          <p className="mt-1 text-lg font-semibold">{nextEvent.title}</p>
          <p className="text-sm text-observatory-muted">
            {formatDate(nextEvent.time)} · {formatTime(nextEvent.time)} ·{" "}
            {RATING_LABELS[nextEvent.visibility.rating]}
          </p>
          <p className="mt-1 text-xs leading-5 text-observatory-muted">
            {nextEvent.visibility.summary}
          </p>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Event range"
          className="flex rounded-lg border border-observatory-line p-0.5"
        >
          {([
            { id: "30d", label: "30 days" },
            { id: "12m", label: "12 months" },
          ] as const).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setRange(option.id)}
              aria-pressed={range === option.id}
              className={`min-h-10 rounded-md px-2.5 text-[11px] font-medium ${
                range === option.id
                  ? "bg-observatory-900 text-observatory-gold"
                  : "text-observatory-muted hover:text-observatory-text"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            aria-pressed={filter === option.id}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
              filter === option.id
                ? "border-observatory-gold/50 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {events.length === 0 ? (
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          Computing the event calendar for your location...
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          No events of this kind in the selected range.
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

      <details className="border-t border-observatory-line pt-3 text-xs text-observatory-muted group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
          How ratings work
          <DisclosureChevron />
        </summary>
        <div className="space-y-1.5 pt-1">
          <p>
            ZHR is an idealized rate under a dark sky with the radiant
            overhead, not a count you will see; local rates depend on radiant
            altitude, moonlight, weather, and light pollution.
          </p>
          <p>
            Eclipses and planetary events are computed with astronomy-engine
            for your location. An event is not visible when the target is below
            your measured horizon at its peak. Times are in your device time
            zone.
          </p>
          <p>
            Cloud cover comes from the hourly Open-Meteo forecast when it
            covers the event. Ratings combine horizon clearance, Moon
            interference, and cloud cover; they are comparative, not
            probabilities.
          </p>
        </div>
      </details>
    </div>
  );
}
