"use client";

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

export default function PlanPage() {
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
    <main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
          AstroLens Observatory
        </p>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Session Planner
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
              Turn the recommendations into a chronological plan for one night,
              using your location, measured horizon, sky brightness, weather,
              Moon, and equipment.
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
      </header>

      <section className="rounded-xl border border-gray-300 bg-white/40 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Night
            <input
              type="date"
              value={effectiveDateValue ?? ""}
              onChange={(event) => setDateValue(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </label>

          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Start time
            <input
              type="time"
              value={startTimeValue}
              onChange={(event) => setStartTimeValue(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            />
          </label>

          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Session length
            <select
              value={durationHours}
              onChange={(event) => setDurationHours(Number(event.target.value))}
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            >
              {DURATION_OPTIONS.map((hours) => (
                <option key={hours} value={hours}>
                  {hours} hours
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
            Minimum altitude
            <select
              value={minAltitude}
              onChange={(event) => setMinAltitude(Number(event.target.value))}
              className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
            >
              {MIN_ALTITUDE_OPTIONS.map((altitude) => (
                <option key={altitude} value={altitude}>
                  {altitude}°
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="mt-2 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
          Targets are scheduled only when the assessment model says they are
          observable, they are above the minimum altitude, and the Sun is below
          civil twilight. Times are accurate to the ten-minute sweep.
        </p>
      </section>

      {plan && (
        <ConditionsPanel
          conditions={plan.conditions}
          weather={sessionWeather}
          weatherLoading={weatherLoading}
          weatherIsForecast={sessionWeatherIsForecast}
          bortleClass={bortleClass}
        />
      )}

      {!plan ? (
        <p className="rounded-xl border p-6 text-center text-sm text-gray-500">
          Building the session plan...
        </p>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Altitude timeline</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {formatRange(plan.start, plan.end)} · minimum{" "}
                  {plan.minAltitude}°
                </p>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400">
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
                <h2 className="text-xl font-semibold">Observing schedule</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Ordered by when each target is usable and how soon its window
                  closes. Reorder manually if you prefer.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSessionStarted((current) => !current)}
                className="inline-flex min-h-11 items-center rounded-full border border-sky-500/60 px-4 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950"
              >
                {sessionStarted ? "End session" : "Start session"}
              </button>
            </div>

            {sessionStarted && (
              <div className="rounded-xl border border-sky-500/40 bg-sky-500/5 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-600 dark:text-sky-300">
                  Session in progress
                </p>

                {currentEntry ? (
                  <>
                    <p className="mt-1 text-lg font-semibold">
                      Now: {currentEntry.object.name}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      {formatRange(currentEntry.start, currentEntry.end)} ·{" "}
                      {minutesUntil(currentEntry.end)} min left
                    </p>
                  </>
                ) : nextEntry ? (
                  <>
                    <p className="mt-1 text-lg font-semibold">
                      Next: {nextEntry.object.name}
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      Starts {formatTime(nextEntry.start)} · in{" "}
                      {minutesUntil(nextEntry.start)} min
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                    No scheduled targets remain in this session.
                  </p>
                )}

                {currentEntry && (
                  <Link
                    href={`/sky/3d?target=${encodeURIComponent(currentEntry.object.id)}`}
                    className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-sky-700 underline underline-offset-2 dark:text-sky-300"
                  >
                    Find it in the 3D sky
                  </Link>
                )}
              </div>
            )}

            {orderedEntries.length === 0 ? (
              <p className="rounded-xl border p-5 text-sm text-gray-500">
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
                      className={`rounded-xl border border-gray-300 bg-white/40 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30 ${
                        status ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
                            {index + 1} · {formatRange(entry.start, entry.end)}
                          </p>
                          <h3 className="mt-0.5 text-base font-semibold">
                            {entry.object.name}
                          </h3>
                          <p className="text-xs capitalize text-gray-500 dark:text-gray-400">
                            {entry.object.type} ·{" "}
                            {getRecommendationRatingLabel(entry.rating)} · score{" "}
                            {entry.score}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-gray-300">
                            {entry.reason}
                          </p>
                          <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                            Usable {formatRange(entry.window.start, entry.window.end)}{" "}
                            · highest {entry.window.peakAltitude.toFixed(0)}° at{" "}
                            {formatTime(entry.window.peakTime)}
                          </p>
                          {target?.firstAboveHorizon &&
                            target.lastAboveHorizon && (
                              <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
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
                              className="inline-flex min-h-11 items-center rounded-full border border-sky-500/50 px-3 text-xs font-medium text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                            >
                              Log observation
                            </Link>
                          )}

                          <Link
                            href={`/sky/3d?target=${encodeURIComponent(entry.object.id)}`}
                            className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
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
                            className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-gray-300 text-xs text-gray-600 disabled:opacity-30 dark:border-gray-600 dark:text-gray-300"
                          >
                            ↑
                          </button>

                          <button
                            type="button"
                            onClick={() => moveEntry(index, 1)}
                            disabled={index === orderedEntries.length - 1}
                            aria-label={`Move ${entry.object.name} later`}
                            className="inline-flex min-h-11 w-11 items-center justify-center rounded-full border border-gray-300 text-xs text-gray-600 disabled:opacity-30 dark:border-gray-600 dark:text-gray-300"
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

      <footer className="space-y-1 border-t pt-4 text-xs text-gray-500 dark:text-gray-400">
        <p>
          The plan is a scheduling layer over the same assessment model used on
          the sky dashboard; scores are comparative, not probabilities. Times
          come from a ten-minute sweep and are approximate to that step.
        </p>
        <p>
          Weather uses the hourly Open-Meteo forecast when it covers the
          session; otherwise current conditions are held constant. Bortle class
          is held constant for the whole session.
        </p>
        <p>
          Marking a target observed or skipped only affects this page; it is not
          yet saved to an observation journal.
        </p>
      </footer>
    </main>
  );
}
