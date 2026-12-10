"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import { useMemo, useState } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useHourlyWeather } from "@/hooks/useHourlyWeather";
import { useNow } from "@/hooks/useNow";
import { createHourlyWeatherProvider } from "@/lib/hourlyWeather";
import {
  buildSessionPlan,
  type ScheduleEntry,
} from "@/lib/sessionPlanner";
import { getRecommendationRatingLabel } from "@/lib/recommendations";
import ConditionsPanel from "@/components/recommendations/ConditionsPanel";
import AltitudeTimeline from "@/components/planner/AltitudeTimeline";

const SERIES_COLORS = [
  "#38bdf8",
  "#f472b6",
  "#facc15",
  "#4ade80",
  "#a78bfa",
  "#fb923c",
  "#22d3ee",
  "#f87171",
];

const DURATION_OPTIONS = [3, 4, 6, 8, 10];
const MIN_ALTITUDE_OPTIONS = [10, 15, 20, 25, 30];

type EntryStatus = "observed" | "skipped";

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatRange(start: Date, end: Date): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

function toDateInputValue(ms: number): string {
  const date = new Date(ms);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function statusTone(status: EntryStatus): string {
  return status === "observed"
    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
    : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";
}

export default function PlannerView() {
  const { location, horizon, bortleClass, telescopeId, eyepieceId } =
    useObservatory();

  const nowMs = useNow();
  const now = nowMs > 0 ? new Date(nowMs) : null;
  const [dateValue, setDateValue] = useState("");
  const [startTimeValue, setStartTimeValue] = useState("20:00");
  const [durationHours, setDurationHours] = useState(6);
  const [minAltitude, setMinAltitude] = useState(15);
  const [sessionStarted, setSessionStarted] = useState(false);
  const [manual, setManual] = useState<{ key: string; order: string[] }>({
    key: "",
    order: [],
  });
  const [statusState, setStatusState] = useState<{
    key: string;
    values: Record<string, EntryStatus>;
  }>({ key: "", values: {} });

  const {
    weather,
    loading: weatherLoading,
  } = useCurrentWeather(location.latitude, location.longitude);

  const { samples: hourlyWeather } = useHourlyWeather(
    location.latitude,
    location.longitude,
  );

  const weatherAt = useMemo(
    () => createHourlyWeatherProvider(hourlyWeather),
    [hourlyWeather],
  );

  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);

  const effectiveDateValue =
    dateValue || (nowMs > 0 ? toDateInputValue(nowMs) : null);

  const sessionStart = useMemo(() => {
    if (!effectiveDateValue) return null;

    const [year, month, day] = effectiveDateValue.split("-").map(Number);
    const [hours, minutes] = startTimeValue.split(":").map(Number);

    if (
      !Number.isFinite(year) ||
      !Number.isFinite(month) ||
      !Number.isFinite(day) ||
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes)
    ) {
      return null;
    }

    return new Date(year, month - 1, day, hours, minutes, 0, 0);
  }, [effectiveDateValue, startTimeValue]);

  const sessionWeather = useMemo(() => {
    if (!sessionStart) return weather;

    return weatherAt(sessionStart) ?? weather;
  }, [sessionStart, weather, weatherAt]);

  const sessionWeatherIsForecast = sessionWeather !== weather;

  const plan = useMemo(() => {
    if (!sessionStart) return null;

    const end = new Date(
      sessionStart.getTime() + durationHours * 3_600_000,
    );

    return buildSessionPlan(
      astronomicalObjects,
      location,
      horizon,
      sessionStart,
      end,
      bortleClass,
      {
        weather: sessionWeather,
        telescope,
        eyepiece,
        weatherAt,
        minAltitude,
      },
    );
  }, [
    sessionStart,
    durationHours,
    location,
    horizon,
    bortleClass,
    sessionWeather,
    telescope,
    eyepiece,
    weatherAt,
    minAltitude,
  ]);

  const planKey = sessionStart
    ? `${sessionStart.getTime()}-${durationHours}-${minAltitude}`
    : "";

  const orderedEntries = useMemo(() => {
    if (!plan) return [];

    if (manual.key !== planKey || manual.order.length === 0) {
      return plan.entries;
    }

    const index = new Map(manual.order.map((id, position) => [id, position]));

    return [...plan.entries].sort(
      (left, right) =>
        (index.get(left.object.id) ?? Number.MAX_SAFE_INTEGER) -
        (index.get(right.object.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [plan, manual, planKey]);

  const statuses = statusState.key === planKey ? statusState.values : {};

  const series = useMemo(() => {
    if (!plan) return [];

    return orderedEntries.map((entry, index) => {
      const target = plan.targets.find(
        (candidate) => candidate.object.id === entry.object.id,
      );

      return {
        id: entry.object.id,
        name: entry.object.name,
        color: SERIES_COLORS[index % SERIES_COLORS.length],
        points: (target?.samples ?? []).map((sample) => ({
          time: sample.time.getTime(),
          altitude: sample.altitude,
          obstruction: sample.obstructionAltitude,
        })),
      };
    });
  }, [plan, orderedEntries]);

  const moveEntry = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedEntries.length) return;

    const next = [...orderedEntries];
    [next[index], next[target]] = [next[target], next[index]];
    setManual({ key: planKey, order: next.map((entry) => entry.object.id) });
  };

  const markEntry = (id: string, status: EntryStatus) => {
    setStatusState((current) => {
      const values = current.key === planKey ? current.values : {};

      return { key: planKey, values: { ...values, [id]: status } };
    });
  };

  const currentEntry: ScheduleEntry | null =
    sessionStarted && now
      ? (orderedEntries.find(
          (entry) => now >= entry.start && now < entry.end,
        ) ?? null)
      : null;

  const nextEntry: ScheduleEntry | null =
    sessionStarted && now
      ? (orderedEntries.find((entry) => entry.start > now) ?? null)
      : null;

  const minutesUntil = (date: Date) =>
    Math.max(0, Math.round((date.getTime() - (now?.getTime() ?? 0)) / 60_000));

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="block text-xs font-medium text-observatory-muted">
            Night
            <input
              type="date"
              value={effectiveDateValue ?? ""}
              onChange={(event) => setDateValue(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Start time
            <input
              type="time"
              value={startTimeValue}
              onChange={(event) => setStartTimeValue(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Session length
            <select
              value={durationHours}
              onChange={(event) => setDurationHours(Number(event.target.value))}
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            >
              {DURATION_OPTIONS.map((hours) => (
                <option key={hours} value={hours}>
                  {hours} hours
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Minimum altitude
            <select
              value={minAltitude}
              onChange={(event) => setMinAltitude(Number(event.target.value))}
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            >
              {MIN_ALTITUDE_OPTIONS.map((altitude) => (
                <option key={altitude} value={altitude}>
                  {altitude}°
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="mt-2 text-[11px] leading-4 text-observatory-muted">
          Only targets above the minimum altitude, with the Sun below civil
          twilight, are scheduled. Times follow a ten-minute sweep.
        </p>
      </section>

      {plan && (
        <ConditionsPanel
          conditions={plan.conditions}
          weather={sessionWeather}
          weatherLoading={weatherLoading}
          weatherIsForecast={sessionWeatherIsForecast}
          bortleClass={bortleClass}
          compact
        />
      )}

      {!plan ? (
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          {sessionStart
            ? "Building the session plan…"
            : "Choose a night and a start time to build a plan."}
        </p>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Altitude timeline</h2>
                <p className="text-sm text-observatory-muted">
                  {formatRange(plan.start, plan.end)} · minimum{" "}
                  {plan.minAltitude}°
                </p>
              </div>
              <p className="text-sm text-observatory-muted">
                {plan.entries.length} scheduled target
                {plan.entries.length === 1 ? "" : "s"}
              </p>
            </div>

            <AltitudeTimeline
              start={plan.start}
              end={plan.end}
              series={series}
              minAltitude={plan.minAltitude}
              sunSamples={plan.sunSamples.map((sample) => ({
                time: sample.time.getTime(),
                altitude: sample.altitude,
              }))}
            />
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Observing schedule</h2>
                <p className="text-sm text-observatory-muted">
                  Ordered by when each target is usable and how soon its window
                  closes. Arrows reorder.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSessionStarted((current) => !current)}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-4 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
              >
                {sessionStarted ? "End session" : "Start session"}
              </button>
            </div>

            {sessionStarted && (
              <div className="rounded-xl border border-observatory-gold/40 bg-observatory-gold/5 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
                  Session in progress
                </p>

                {currentEntry ? (
                  <>
                    <p className="mt-1 text-lg font-semibold">
                      Now: {currentEntry.object.name}
                    </p>
                    <p className="text-sm text-observatory-muted">
                      {formatRange(currentEntry.start, currentEntry.end)} ·{" "}
                      {minutesUntil(currentEntry.end)} min left
                    </p>
                  </>
                ) : nextEntry ? (
                  <>
                    <p className="mt-1 text-lg font-semibold">
                      Next: {nextEntry.object.name}
                    </p>
                    <p className="text-sm text-observatory-muted">
                      Starts {formatTime(nextEntry.start)} · in{" "}
                      {minutesUntil(nextEntry.start)} min
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-observatory-muted">
                    No scheduled targets remain in this session.
                  </p>
                )}

                {currentEntry && (
                  <Link
                    href={`/sky?view=3d&target=${encodeURIComponent(currentEntry.object.id)}`}
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-observatory-gold underline underline-offset-2"
                  >
                    Find it in the 3D sky
                  </Link>
                )}
              </div>
            )}

            {orderedEntries.length === 0 ? (
              <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
                No targets clear your horizon and the {plan.minAltitude}°
                minimum during this window. Try a longer session, a lower
                minimum altitude, or another night.
              </p>
            ) : (
              <ol className="space-y-2">
                {orderedEntries.map((entry, index) => {
                  const status = statuses[entry.object.id];
                  const target = plan.targets.find(
                    (candidate) => candidate.object.id === entry.object.id,
                  );

                  return (
                    <li
                      key={entry.object.id}
                      className={`rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4 ${
                        status ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
                            {index + 1} · {formatRange(entry.start, entry.end)}
                          </p>
                          <h3 className="mt-0.5 text-base font-semibold">
                            {entry.object.name}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2">
                            <p className="text-xs capitalize text-observatory-muted">
                              {entry.object.type} ·{" "}
                              {getRecommendationRatingLabel(entry.rating)} · score{" "}
                              {entry.score}
                            </p>
                            <details className="group min-w-0">
                              <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 text-[11px] text-observatory-muted hover:text-observatory-text [&::-webkit-details-marker]:hidden">
                                Why · usable{" "}
                                {formatRange(entry.window.start, entry.window.end)}
                                <DisclosureChevron />
                              </summary>
                              <div className="pb-1">
                                <p className="text-xs leading-5 text-observatory-muted">
                                  {entry.reason}
                                </p>
                                <p className="mt-1 text-[11px] text-observatory-muted">
                                  Highest {entry.window.peakAltitude.toFixed(0)}°
                                  at {formatTime(entry.window.peakTime)}
                                </p>
                                {target?.firstAboveHorizon &&
                                  target.lastAboveHorizon && (
                                    <p className="mt-0.5 text-[11px] text-observatory-muted">
                                      Clears your horizon{" "}
                                      {formatRange(
                                        target.firstAboveHorizon,
                                        target.lastAboveHorizon,
                                      )}
                                      {target.firstAboveMinimum &&
                                        target.lastAboveMinimum &&
                                        ` · above ${plan.minAltitude}° ${formatRange(
                                          target.firstAboveMinimum,
                                          target.lastAboveMinimum,
                                        )}`}
                                    </p>
                                  )}
                              </div>
                            </details>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {status && (
                            <span
                              className={`rounded-full border px-2 py-1 text-[10px] font-medium ${statusTone(status)}`}
                            >
                              {status === "observed" ? "Observed" : "Skipped"}
                            </span>
                          )}

                          {status === "observed" && (
                            <Link
                              href={`/journal?object=${encodeURIComponent(entry.object.id)}&date=${encodeURIComponent(entry.start.toISOString())}`}
                              className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-3 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
                            >
                              Log observation
                            </Link>
                          )}

                          <Link
                            href={`/sky?view=3d&target=${encodeURIComponent(entry.object.id)}`}
                            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
                          >
                            3D
                          </Link>

                          <button
                            type="button"
                            onClick={() => markEntry(entry.object.id, "observed")}
                            className="inline-flex min-h-11 items-center rounded-full border border-emerald-500/40 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                          >
                            Observed
                          </button>

                          <button
                            type="button"
                            onClick={() => markEntry(entry.object.id, "skipped")}
                            className="inline-flex min-h-11 items-center rounded-full border border-amber-500/40 px-3 text-xs font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                          >
                            Skip
                          </button>

                          <button
                            type="button"
                            onClick={() => moveEntry(index, -1)}
                            disabled={index === 0}
                            aria-label={`Move ${entry.object.name} earlier`}
                            className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-observatory-line text-xs text-observatory-muted disabled:opacity-30 dark:text-observatory-text"
                          >
                            ↑
                          </button>

                          <button
                            type="button"
                            onClick={() => moveEntry(index, 1)}
                            disabled={index === orderedEntries.length - 1}
                            aria-label={`Move ${entry.object.name} later`}
                            className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-observatory-line text-xs text-observatory-muted disabled:opacity-30 dark:text-observatory-text"
                          >
                            ↓
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </>
      )}

      <footer className="border-t border-observatory-line pt-3 text-xs text-observatory-muted">
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 hover:text-observatory-text [&::-webkit-details-marker]:hidden">
            How this plan is built
                                <DisclosureChevron />
          </summary>
          <div className="space-y-1 pb-1">
            <p>
              The plan is a scheduling layer over the same assessment model used
              on the sky dashboard; scores are comparative, not probabilities.
              Times come from a ten-minute sweep and are approximate to that
              step.
            </p>
            <p>
              Weather uses the hourly Open-Meteo forecast when it covers the
              session; otherwise current conditions are held constant. Bortle
              class is held constant for the whole session.
            </p>
            <p>
              Marking a target observed or skipped only affects this page; it is
              not yet saved to an observation journal.
            </p>
          </div>
        </details>
      </footer>
    </div>
  );
}
