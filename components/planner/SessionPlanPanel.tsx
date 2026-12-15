"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import DisclosureChevron from "@/components/DisclosureChevron";
import { astronomicalObjects } from "@/data/objects";
import {
  SESSION_OBJECTIVES,
  sessionCounts,
  sessionTargetStatusLabel,
  type ObservingSession,
  type SessionFormState,
  type SessionObjective,
  type SessionTargetRecord,
  type SessionTargetStatus,
} from "@/lib/observingSession";
import type { HorizonCoverage } from "@/lib/horizonVisibility";
import type { SessionPlan } from "@/lib/sessionPlanner";
import { getRecommendationRatingLabel } from "@/lib/recommendations";
import SessionTimeline from "@/components/planner/SessionTimeline";

const DURATION_OPTIONS = [3, 4, 6, 8, 10];
const MIN_ALTITUDE_OPTIONS = [10, 15, 20, 25, 30];

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatRange(start: Date, end: Date): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

function SessionNotes({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (notes: string) => void;
}) {
  const [value, setValue] = useState(initial);

  return (
    <div>
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        rows={2}
        maxLength={2000}
        aria-label="Session notes"
        placeholder="Conditions, what worked, what to try next time…"
        className="block w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 py-2 text-sm text-observatory-text"
      />
      <button
        type="button"
        onClick={() => onSave(value)}
        className="mt-1 inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 hover:text-observatory-text"
      >
        Save notes
      </button>
    </div>
  );
}

function statusTone(status: SessionTargetStatus): string {
  if (status === "observed") {
    return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "unsuccessful") {
    return "border-observatory-blocked/40 bg-observatory-blocked/10 text-observatory-blocked";
  }
  if (status === "skipped" || status === "saved") {
    return "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }

  return "border-observatory-line text-observatory-muted";
}

export default function SessionPlanPanel({
  form,
  onFormChange,
  plan,
  targets,
  session,
  equipmentLabel,
  equipmentGeneral,
  horizonCoverage,
  updateNotice,
  onDismissNotice,
  onSave,
  onStartObserving,
  onOpenObserve,
  onStatus,
  onAddManual,
  onSessionNotes,
  cloudSamples,
}: {
  form: SessionFormState;
  onFormChange: (patch: Partial<SessionFormState>) => void;
  plan: SessionPlan | null;
  targets: SessionTargetRecord[];
  session: ObservingSession | null;
  equipmentLabel: string;
  equipmentGeneral: boolean;
  horizonCoverage: HorizonCoverage;
  updateNotice: string[];
  onDismissNotice: () => void;
  onSave: () => void;
  onStartObserving: () => void;
  onOpenObserve: () => void;
  onStatus: (objectId: string, status: SessionTargetStatus) => void;
  onAddManual: (objectId: string) => void;
  onSessionNotes: (notes: string) => void;
  cloudSamples: { time: number; cloudCover: number | null }[];
}) {
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [manualId, setManualId] = useState("");
  const counts = session ? sessionCounts(session) : null;
  const durationOptions = useMemo(() => {
    const options = new Set(DURATION_OPTIONS);
    options.add(form.durationHours);
    return [...options].sort((left, right) => left - right);
  }, [form.durationHours]);

  const manualOptions = useMemo(
    () =>
      astronomicalObjects
        .filter(
          (object) =>
            // A session runs in darkness, so the Sun is never a usable target.
            object.id !== "sun" &&
            !targets.some((target) => target.objectId === object.id),
        )
        .sort((left, right) => left.name.localeCompare(right.name)),
    [targets],
  );

  const toggleObjective = (objective: SessionObjective) => {
    if (objective === "any") {
      onFormChange({ objectives: ["any"] });
      return;
    }

    const withoutAny = form.objectives.filter((entry) => entry !== "any");
    const next = withoutAny.includes(objective)
      ? withoutAny.filter((entry) => entry !== objective)
      : [...withoutAny, objective];

    onFormChange({ objectives: next.length > 0 ? next : ["any"] });
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="block text-xs font-medium text-observatory-muted">
            Night
            <input
              type="date"
              value={form.date}
              onChange={(event) => onFormChange({ date: event.target.value })}
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Start time
            <input
              type="time"
              value={form.startTime}
              onChange={(event) =>
                onFormChange({ startTime: event.target.value })
              }
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            />
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Length
            <select
              value={form.durationHours}
              onChange={(event) =>
                onFormChange({ durationHours: Number(event.target.value) })
              }
              className="mt-1 block min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
            >
              {durationOptions.map((hours) => (
                <option key={hours} value={hours}>
                  {hours} hours
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-observatory-muted">
            Minimum altitude
            <select
              value={form.minAltitude}
              onChange={(event) =>
                onFormChange({ minAltitude: Number(event.target.value) })
              }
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

        <div className="mt-3">
          <p className="text-xs font-medium text-observatory-muted">
            Objectives
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {SESSION_OBJECTIVES.map((objective) => {
              const active = form.objectives.includes(objective.id);

              return (
                <button
                  key={objective.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleObjective(objective.id)}
                  className={`min-h-11 rounded-full border px-3 text-xs font-medium ${
                    active
                      ? "border-observatory-gold/60 bg-observatory-gold/10 text-observatory-gold"
                      : "border-observatory-line text-observatory-muted hover:text-observatory-text"
                  }`}
                >
                  {objective.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-observatory-line/70 bg-observatory-950/50 p-2.5 text-xs">
          <p className="font-medium">
            Equipment: {equipmentLabel}
          </p>
          <p className="mt-0.5 text-observatory-muted">
            {equipmentGeneral
              ? "No telescope or saved setup is active, so general observing assumptions apply."
              : "The active saved setup drives the equipment factor and field checks."}{" "}
            <Link
              href="/equipment"
              className="font-medium text-observatory-gold underline underline-offset-2"
            >
              Change equipment
            </Link>
          </p>
        </div>

        <p className="mt-2 text-[11px] leading-4 text-observatory-muted">
          {horizonCoverage.summary} Only targets above the minimum altitude,
          clear of your horizon, and with the Sun below civil twilight are
          scheduled. Times come from a ten-minute sweep.
        </p>
      </section>

      {updateNotice.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-200"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">The schedule changed</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {updateNotice.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <p className="mt-1 text-[11px]">
                Your saved results and manual targets are kept. Save the
                session to accept the new schedule.
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissNotice}
              className="min-h-9 shrink-0 rounded-md border border-amber-500/40 px-2 text-[11px] font-medium"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={!plan || plan.entries.length === 0}
          className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950 disabled:opacity-40"
        >
          {session ? "Update saved plan" : "Save session"}
        </button>

        {session && (
          <button
            type="button"
            onClick={onStartObserving}
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-4 text-sm font-medium text-observatory-gold hover:bg-observatory-gold/10"
          >
            Start observing
          </button>
        )}

        {session && (
          <button
            type="button"
            onClick={onOpenObserve}
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-muted hover:text-observatory-text"
          >
            Open Observe
          </button>
        )}

        {session && counts && (
          <span className="text-xs text-observatory-muted">
            {counts.observed} observed · {counts.planned} remaining
          </span>
        )}
      </div>

      {!plan ? (
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          Choose a night and a start time to build a schedule.
        </p>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Session timeline</h2>
                <p className="text-sm text-observatory-muted">
                  {formatRange(plan.start, plan.end)} · minimum{" "}
                  {plan.minAltitude}°
                </p>
              </div>
              <p className="text-sm text-observatory-muted">
                {targets.length} target{targets.length === 1 ? "" : "s"}
              </p>
            </div>

            <SessionTimeline
              start={plan.start}
              end={plan.end}
              plan={plan}
              targets={targets}
              selectedId={selectedTargetId}
              onSelect={setSelectedTargetId}
              cloudSamples={cloudSamples}
            />
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">Observing schedule</h2>
              <p className="text-sm text-observatory-muted">
                Ordered by when each target is usable and how soon its window
                closes. Each row explains its place.
              </p>
            </div>

            {targets.length === 0 ? (
              <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
                No targets clear your horizon and the {plan.minAltitude}°
                minimum during this window. Try a longer session, a lower
                minimum altitude, another objective, or another night.
              </p>
            ) : (
              <ol className="space-y-2">
                {targets.map((record, index) => {
                  const planTarget = plan.targets.find(
                    (target) => target.object.id === record.objectId,
                  );
                  const isSelected = record.objectId === selectedTargetId;

                  return (
                    <li
                      key={record.objectId}
                      className={`rounded-xl border bg-observatory-900 p-3 sm:p-4 ${
                        isSelected
                          ? "border-observatory-gold/50"
                          : "border-observatory-line"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
                            {index + 1} ·{" "}
                            {formatRange(
                              new Date(record.plannedStart),
                              new Date(record.plannedEnd),
                            )}
                            {record.manual ? " · manual" : ""}
                          </p>
                          <h3 className="mt-0.5 text-base font-semibold">
                            {record.objectName}
                          </h3>
                          <p className="text-xs capitalize text-observatory-muted">
                            {record.objectType} ·{" "}
                            {getRecommendationRatingLabel(
                              record.rating as Parameters<
                                typeof getRecommendationRatingLabel
                              >[0],
                            )}{" "}
                            · score {record.score}
                          </p>

                          <details className="group mt-1">
                            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 text-[11px] text-observatory-muted hover:text-observatory-text [&::-webkit-details-marker]:hidden">
                              Why this target, and when it is usable
                              <DisclosureChevron />
                            </summary>
                            <div className="pb-1">
                              <p className="text-xs leading-5 text-observatory-muted">
                                {record.reason}
                              </p>
                              {planTarget?.window && (
                                <p className="mt-1 text-[11px] text-observatory-muted">
                                  Usable{" "}
                                  {formatRange(
                                    planTarget.window.start,
                                    planTarget.window.end,
                                  )}{" "}
                                  · highest{" "}
                                  {planTarget.window.peakAltitude.toFixed(0)}°
                                  at{" "}
                                  {formatTime(planTarget.window.peakTime)}
                                </p>
                              )}
                              {planTarget?.firstAboveHorizon &&
                                planTarget.lastAboveHorizon && (
                                  <p className="mt-0.5 text-[11px] text-observatory-muted">
                                    Clears your horizon{" "}
                                    {formatRange(
                                      planTarget.firstAboveHorizon,
                                      planTarget.lastAboveHorizon,
                                    )}
                                  </p>
                                )}
                            </div>
                          </details>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2 py-1 text-[10px] font-medium ${statusTone(
                              record.status,
                            )}`}
                          >
                            {sessionTargetStatusLabel(record.status)}
                          </span>

                          {record.status === "observed" && (
                            <Link
                              href={`/journal?object=${encodeURIComponent(
                                record.objectId,
                              )}&date=${encodeURIComponent(
                                record.plannedStart,
                              )}`}
                              className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-3 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
                            >
                              Log observation
                            </Link>
                          )}

                          <Link
                            href={`/sky?target=${encodeURIComponent(
                              record.objectId,
                            )}`}
                            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 hover:text-observatory-text"
                          >
                            3D
                          </Link>

                          <button
                            type="button"
                            onClick={() => onStatus(record.objectId, "observed")}
                            className="inline-flex min-h-11 items-center rounded-full border border-emerald-500/40 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                          >
                            Observed
                          </button>

                          <button
                            type="button"
                            onClick={() => onStatus(record.objectId, "skipped")}
                            className="inline-flex min-h-11 items-center rounded-full border border-amber-500/40 px-3 text-xs font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                          >
                            Skip
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onStatus(record.objectId, "unsuccessful")
                            }
                            className="inline-flex min-h-11 items-center rounded-full border border-observatory-blocked/40 px-3 text-xs font-medium text-observatory-blocked hover:bg-observatory-blocked/10"
                          >
                            Unsuccessful
                          </button>

                          <button
                            type="button"
                            onClick={() => onStatus(record.objectId, "saved")}
                            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 hover:text-observatory-text"
                          >
                            Save for later
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
            <h2 className="text-sm font-semibold">Session notes</h2>
            <p className="mt-0.5 text-xs text-observatory-muted">
              Notes are saved with the session when you save them.
            </p>
            <div className="mt-2">
              <SessionNotes
                key={session?.id ?? "draft"}
                initial={session?.notes ?? ""}
                onSave={onSessionNotes}
              />
            </div>
          </section>

          <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
            <h2 className="text-sm font-semibold">Add a target manually</h2>
            <p className="mt-0.5 text-xs text-observatory-muted">
              Manual targets stay in the session even when the generated
              schedule changes.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <select
                value={manualId}
                onChange={(event) => setManualId(event.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-observatory-line bg-observatory-950 px-3 text-sm text-observatory-text"
                aria-label="Catalog object to add"
              >
                <option value="">Choose an object…</option>
                {manualOptions.map((object) => (
                  <option key={object.id} value={object.id}>
                    {object.name} ({object.type})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!manualId}
                onClick={() => {
                  if (!manualId) return;
                  onAddManual(manualId);
                  setManualId("");
                }}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-muted hover:bg-observatory-800 hover:text-observatory-text disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </section>
        </>
      )}

      <footer className="border-t border-observatory-line pt-3 text-xs text-observatory-muted">
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 hover:text-observatory-text [&::-webkit-details-marker]:hidden">
            How this schedule is built
            <DisclosureChevron />
          </summary>
          <div className="space-y-1 pb-1">
            <p>
              The schedule is a planning layer over the same assessment model
              used on the sky dashboard; scores are comparative, not
              probabilities. Times come from a ten-minute sweep and are
              approximate to that step.
            </p>
            <p>
              Targets are ordered by how soon their usable window closes and by
              their peak suitability. A target is scheduled only while it is
              above your minimum altitude, clear of your measured horizon, and
              the Sun is below civil twilight.
            </p>
            <p>
              Weather uses the hourly Open-Meteo forecast when it covers the
              session; otherwise current conditions are held constant. Bortle
              class is held constant for the whole session.
            </p>
            <p>
              Saving keeps your results and manual targets. A rebuilt schedule
              never resets an observed, skipped, or unsuccessful target.
            </p>
          </div>
        </details>
      </footer>
    </div>
  );
}
