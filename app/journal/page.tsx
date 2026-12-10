"use client";

import { Suspense, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { astronomicalObjects } from "@/data/objects";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useObservationJournal } from "@/hooks/useObservationJournal";
import { useSavedTargets } from "@/hooks/useSavedTargets";
import {
  computeJournalStats,
  filterObservations,
  localDateKey,
  type JournalFilters,
  type Observation,
  type ObservationDraft,
} from "@/lib/observationJournal";
import ObservationForm from "@/components/journal/ObservationForm";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatMonth(month: string): string {
  const [year, value] = month.split("-").map(Number);

  return new Date(year, value - 1, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "2-digit",
  });
}

function toDateTimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {detail && (
        <p className="mt-0.5 text-[11px] text-observatory-muted">
          {detail}
        </p>
      )}
    </div>
  );
}

function JournalContent() {
  const searchParams = useSearchParams();
  const prefillObjectId = searchParams.get("object") ?? undefined;
  const prefillDate = searchParams.get("date");
  const prefillObservedAt = prefillDate
    ? toDateTimeLocalValue(prefillDate)
    : undefined;

  const { location } = useObservatory();
  const { weather } = useCurrentWeather(location.latitude, location.longitude);
  const { observations, error, add, update, remove } = useObservationJournal();
  const {
    targets: savedTargets,
    remove: removeSavedTarget,
    clear: clearSavedTargets,
  } = useSavedTargets();

  const [formState, setFormState] = useState<
    { mode: "new" } | { mode: "edit"; observation: Observation } | null
  >(() => (prefillObjectId ? { mode: "new" } : null));
  const [filters, setFilters] = useState<JournalFilters>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const stats = useMemo(
    () => computeJournalStats(observations),
    [observations],
  );
  const filtered = useMemo(
    () => filterObservations(observations, filters),
    [observations, filters],
  );

  const typeOptions = useMemo(
    () => [...new Set(observations.map((entry) => entry.objectType))].sort(),
    [observations],
  );
  // Naked-eye records store a null telescope name, which the filter compares
  // against "none"; the option label is the readable form.
  const telescopeOptions = useMemo(() => {
    const names = new Set(observations.map((entry) => entry.telescopeName));
    const options = [...names]
      .filter((name): name is string => name !== null)
      .sort()
      .map((name) => ({ value: name, label: name }));

    return names.has(null)
      ? [...options, { value: "none", label: "Naked eye" }]
      : options;
  }, [observations]);

  const maxMonthCount = Math.max(
    1,
    ...stats.byMonth.map((entry) => entry.count),
  );

  const handleSubmit = (draft: ObservationDraft) => {
    if (formState?.mode === "edit") {
      update(formState.observation.id, draft);
    } else {
      add(draft);
    }

    setFormState(null);
  };

  const exportJournal = () => {
    const blob = new Blob([JSON.stringify(observations, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `astrolens-journal-${localDateKey(new Date().toISOString())}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Journal
            </h1>
            <p className="mt-0.5 text-xs text-observatory-muted">
              {observations.length} observation
              {observations.length === 1 ? "" : "s"} · stored in this browser
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFormState({ mode: "new" })}
              className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-xs font-medium text-observatory-950 hover:bg-observatory-gold/90"
            >
              New observation
            </button>
            {observations.length > 0 && (
              <button
                type="button"
                onClick={exportJournal}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
              >
                Export JSON
              </button>
            )}
          </div>
        </div>
      </header>

      {savedTargets.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Saved objects</h2>
            <button
              type="button"
              onClick={clearSavedTargets}
              className="inline-flex min-h-9 items-center text-xs font-medium text-observatory-muted underline underline-offset-2 hover:text-observatory-text"
            >
              Clear all
            </button>
          </div>

          <ul className="divide-y divide-observatory-line rounded-xl border border-observatory-line bg-observatory-900">
            {savedTargets.map((target) => {
              const object = astronomicalObjects.find(
                (entry) => entry.id === target.id,
              );

              return (
                <li
                  key={target.id}
                  className="flex min-h-14 items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {object?.name ?? target.id}
                    </p>
                    <p className="text-[11px] text-observatory-muted">
                      {object?.type ?? "unknown type"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      href="/sky"
                      className="inline-flex min-h-11 items-center px-2 text-xs font-medium text-observatory-gold"
                    >
                      Sky
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeSavedTarget(target.id)}
                      aria-label={`Remove ${object?.name ?? target.id} from saved objects`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-observatory-muted hover:text-observatory-text"
                    >
                      ×
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {error && (
        <p className="rounded-lg border border-amber-500/40 p-3 text-sm text-amber-800 dark:text-amber-300">
          {error}
        </p>
      )}

      {formState && (
        <ObservationForm
          key={
            formState.mode === "edit" ? formState.observation.id : "new-entry"
          }
          initial={
            formState.mode === "edit" ? formState.observation : undefined
          }
          defaultObjectId={prefillObjectId}
          defaultObservedAt={prefillObservedAt}
          weather={weather}
          onSubmit={handleSubmit}
          onCancel={() => setFormState(null)}
        />
      )}

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Your observatory</h2>
          <p className="text-sm text-observatory-muted">
            Built from {stats.total} recorded observation
            {stats.total === 1 ? "" : "s"}.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <StatCard label="Observations" value={String(stats.total)} />
          <StatCard label="Unique objects" value={String(stats.uniqueObjects)} />
          <StatCard label="Sessions" value={String(stats.sessions)} />
          <StatCard
            label="Located"
            value={
              stats.successRate === null ? "—" : `${stats.successRate}%`
            }
            detail={`${stats.located} of ${stats.total}`}
          />
          <StatCard
            label="Most observed"
            value={stats.topObject?.name ?? "—"}
            detail={
              stats.topObject
                ? `${stats.topObject.count} observation${stats.topObject.count === 1 ? "" : "s"}`
                : undefined
            }
          />
          <StatCard
            label="Most-used telescope"
            value={stats.topTelescope?.name ?? "—"}
            detail={
              stats.topTelescope
                ? `${stats.topTelescope.count} observation${stats.topTelescope.count === 1 ? "" : "s"}`
                : undefined
            }
          />
        </div>

        {stats.byMonth.length > 0 && (
          <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
              Observations by month
            </p>
            <div className="mt-3 flex items-end gap-2 overflow-x-auto">
              {stats.byMonth.map((entry) => (
                <div
                  key={entry.month}
                  className="flex w-12 shrink-0 flex-col items-center gap-1"
                >
                  <div
                    className="w-full rounded-t bg-observatory-gold/70"
                    style={{
                      height: `${Math.max(
                        4,
                        (entry.count / maxMonthCount) * 64,
                      )}px`,
                    }}
                    title={`${entry.count} observation${entry.count === 1 ? "" : "s"}`}
                  />
                  <span className="text-[10px] text-observatory-muted">
                    {formatMonth(entry.month)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">History</h2>
            <p className="text-sm text-observatory-muted">
              {filtered.length} of {observations.length} observation
              {observations.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <div className="grid gap-2 rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs font-medium text-observatory-muted">
            Search
            <input
              type="search"
              value={filters.query ?? ""}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  query: event.target.value,
                }))
              }
              placeholder="Object or notes"
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Category
            <select
              value={filters.type ?? "all"}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  type: event.target.value,
                }))
              }
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            >
              <option value="all">All categories</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Telescope
            <select
              value={filters.telescope ?? "all"}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  telescope: event.target.value,
                }))
              }
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            >
              <option value="all">All equipment</option>
              {telescopeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            From
            <input
              type="date"
              value={filters.from ?? ""}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  from: event.target.value || undefined,
                }))
              }
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            To
            <input
              type="date"
              value={filters.to ?? ""}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  to: event.target.value || undefined,
                }))
              }
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="flex min-h-11 items-center gap-2 text-xs font-medium text-observatory-muted">
            <input
              type="checkbox"
              checked={filters.locatedOnly ?? false}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  locatedOnly: event.target.checked,
                }))
              }
              className="h-5 w-5 accent-observatory-gold"
            />
            Located only
          </label>

          <button
            type="button"
            onClick={() => setFilters({})}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
          >
            Clear filters
          </button>
        </div>

        {observations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-observatory-line p-8 text-center">
            <p className="text-sm font-medium">No observations yet.</p>
            <p className="mt-1 text-sm text-observatory-muted">
              Log your first observation to start building a personal record of
              what you have actually seen.
            </p>
            <button
              type="button"
              onClick={() => setFormState({ mode: "new" })}
              className="mt-3 inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-medium text-observatory-950 hover:bg-observatory-gold/90"
            >
              Log an observation
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
            No observations match these filters.
          </p>
        ) : (
          <ul className="space-y-2">
            {filtered.map((observation) => (
              <li
                key={observation.id}
                className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
                      {formatDateTime(observation.observedAt)}
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold">
                      <Link
                        href={`/objects/${observation.objectId}`}
                        className="underline underline-offset-2 hover:text-observatory-gold"
                      >
                        {observation.objectName}
                      </Link>
                    </h3>
                    <p className="text-xs capitalize text-observatory-muted">
                      {observation.objectType} · Bortle{" "}
                      {observation.bortleClass}
                      {observation.cloudCover !== null &&
                        ` · ${Math.round(observation.cloudCover)}% cloud`}
                      {observation.telescopeName
                        ? ` · ${observation.telescopeName}`
                        : " · Naked eye"}
                      {observation.telescopeName && observation.eyepieceName
                        ? ` · ${observation.eyepieceName}`
                        : ""}
                      {observation.magnification !== null
                        ? ` · ${observation.magnification}×`
                        : ""}
                    </p>
                    {(observation.seeing !== "unknown" ||
                      observation.transparency !== "unknown") && (
                      <p className="mt-0.5 text-[11px] text-observatory-muted">
                        Seeing {observation.seeing} · transparency{" "}
                        {observation.transparency}
                      </p>
                    )}
                    {observation.notes && (
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-observatory-text">
                        {observation.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-1 text-[10px] font-medium ${
                        observation.located
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {observation.located ? "Located" : "Not located"}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setFormState({ mode: "edit", observation })
                      }
                      className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
                    >
                      Edit
                    </button>

                    {deletingId === observation.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            remove(observation.id);
                            setDeletingId(null);
                          }}
                          className="inline-flex min-h-11 items-center rounded-full border border-rose-500/50 px-3 text-xs font-medium text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingId(null)}
                          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeletingId(observation.id)}
                        className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {observation.sketchDataUrl && (
                  <Image
                    src={observation.sketchDataUrl}
                    alt={`Sketch of ${observation.objectName}`}
                    width={320}
                    height={240}
                    unoptimized
                    className="mt-3 h-auto w-full max-w-xs rounded-lg border border-observatory-line"
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="space-y-1 border-t pt-4 text-xs text-observatory-muted">
        <p>
          Records are stored in this browser only. Use Export JSON to keep a
          backup.
        </p>
        <p>
          Statistics count recorded observations only; recommendations and
          planned sessions are never included.
        </p>
      </footer>
    </main>
  );
}

export default function JournalPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-6xl px-3 py-8 text-sm text-observatory-muted">
          Loading journal...
        </main>
      }
    >
      <JournalContent />
    </Suspense>
  );
}
