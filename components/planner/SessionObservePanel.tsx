"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { getPositionedCatalogObject } from "@/lib/catalogPositions";
import {
  getLocalVisibilityLabel,
  assessLocalHorizon,
} from "@/lib/horizonVisibility";
import {
  sessionCounts,
  sessionStatusLabel,
  sessionTargetStatusLabel,
  type ObservingSession,
  type SessionTargetRecord,
  type SessionTargetStatus,
} from "@/lib/observingSession";
import type {
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

const OBJECTS_BY_ID = new Map(
  astronomicalObjects.map((object) => [object.id, object]),
);

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatRange(start: Date, end: Date): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60_000);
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

function TargetNotes({
  target,
  onSave,
}: {
  target: SessionTargetRecord;
  onSave: (notes: string) => void;
}) {
  const [value, setValue] = useState(target.notes);

  return (
    <div className="mt-3">
      <label className="block text-[11px] font-medium text-observatory-muted">
        Notes for this target
        <textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={2}
          maxLength={500}
          className="mt-1 block w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 py-2 text-sm text-observatory-text"
          placeholder="What did you see? Seeing, transparency, equipment notes…"
        />
      </label>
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

/**
 * Live observing mode.
 *
 * The current target is chosen from the saved schedule and the clock. Its
 * position is recomputed with the same catalog engine as the rest of the app,
 * and its local horizon state comes from the shared helper. No GPS, camera, or
 * orientation permission is needed.
 */
export default function SessionObservePanel({
  session,
  now,
  location,
  horizon,
  onStatus,
  onNotes,
  onComplete,
  onBackToPlan,
  onSelectTarget,
  selectedTargetId,
}: {
  session: ObservingSession;
  now: Date | null;
  location: ObserverLocation;
  horizon: HorizonProfile;
  onStatus: (objectId: string, status: SessionTargetStatus) => void;
  onNotes: (objectId: string, notes: string) => void;
  onComplete: () => void;
  onBackToPlan: () => void;
  onSelectTarget: (objectId: string) => void;
  selectedTargetId: string | null;
}) {
  const counts = sessionCounts(session);
  const targets = session.targets;

  const current = useMemo(() => {
    if (targets.length === 0) return null;

    const selected = selectedTargetId
      ? targets.find((target) => target.objectId === selectedTargetId)
      : null;
    if (selected) return selected;

    if (now) {
      const active = targets.find(
        (target) =>
          new Date(target.plannedStart).getTime() <= now.getTime() &&
          new Date(target.plannedEnd).getTime() > now.getTime() &&
          (target.status === "planned" || target.status === "saved"),
      );
      if (active) return active;

      const upcoming = targets.find(
        (target) =>
          new Date(target.plannedStart).getTime() > now.getTime() &&
          (target.status === "planned" || target.status === "saved"),
      );
      if (upcoming) return upcoming;
    }

    return (
      targets.find(
        (target) => target.status === "planned" || target.status === "saved",
      ) ?? targets[0]
    );
  }, [targets, selectedTargetId, now]);

  const next = useMemo(() => {
    if (!current) return null;
    const index = targets.indexOf(current);

    return (
      targets
        .slice(index + 1)
        .find(
          (target) =>
            target.status === "planned" || target.status === "saved",
        ) ?? null
    );
  }, [targets, current]);

  const live = useMemo(() => {
    if (!current || !now) return null;

    const object = OBJECTS_BY_ID.get(current.objectId);
    if (!object) return null;

    const positioned = getPositionedCatalogObject(object, location, now);
    if (!positioned) return null;

    const localHorizon = assessLocalHorizon(
      positioned.position.azimuth,
      positioned.position.altitude,
      horizon,
    );

    return { object, position: positioned.position, localHorizon };
  }, [current, now, location, horizon]);

  if (targets.length === 0) {
    return (
      <div className="space-y-3">
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          This session has no targets. Add targets in Plan, then return here.
        </p>
        <button
          type="button"
          onClick={onBackToPlan}
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-muted hover:text-observatory-text"
        >
          Back to Plan
        </button>
      </div>
    );
  }

  const plannedStart = new Date(session.start);
  const plannedEnd = new Date(session.end);
  const beforeStart = now ? now.getTime() < plannedStart.getTime() : false;
  const afterEnd = now ? now.getTime() > plannedEnd.getTime() : false;
  const remaining =
    current && now
      ? minutesBetween(now, new Date(current.plannedEnd))
      : null;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
              {sessionStatusLabel(session.status)} ·{" "}
              {formatRange(plannedStart, plannedEnd)}
            </p>
            <p className="mt-0.5 text-sm text-observatory-muted">
              {session.equipment.label} · {counts.observed} observed ·{" "}
              {counts.planned} remaining
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onBackToPlan}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
            >
              Plan
            </button>
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-3 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
            >
              Complete session
            </button>
          </div>
        </div>

        {beforeStart && (
          <p className="mt-2 rounded-lg border border-observatory-line px-3 py-2 text-xs text-observatory-muted">
            The session starts at {formatTime(plannedStart)}. You can still
            inspect targets and record results early.
          </p>
        )}
        {afterEnd && (
          <p className="mt-2 rounded-lg border border-observatory-line px-3 py-2 text-xs text-observatory-muted">
            The planned session ended at {formatTime(plannedEnd)}. Record any
            remaining results, then complete the session.
          </p>
        )}
      </section>

      {current && (
        <section className="rounded-xl border border-observatory-gold/40 bg-observatory-gold/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
                Current target
              </p>
              <h2 className="mt-0.5 text-xl font-semibold">
                {current.objectName}
              </h2>
              <p className="text-xs capitalize text-observatory-muted">
                {current.objectType} ·{" "}
                {formatRange(
                  new Date(current.plannedStart),
                  new Date(current.plannedEnd),
                )}
                {current.manual ? " · manual" : ""}
              </p>
            </div>
            <span
              className={`rounded-full border px-2 py-1 text-[10px] font-medium ${statusTone(
                current.status,
              )}`}
            >
              {sessionTargetStatusLabel(current.status)}
            </span>
          </div>

          {live ? (
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-observatory-muted">Altitude</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {live.position.altitude.toFixed(1)}°
                </p>
              </div>
              <div>
                <p className="text-[11px] text-observatory-muted">Azimuth</p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {live.position.azimuth.toFixed(1)}°
                </p>
              </div>
              <div>
                <p className="text-[11px] text-observatory-muted">
                  Local horizon
                </p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {live.localHorizon.obstructionAltitude.toFixed(1)}°{" "}
                  {live.localHorizon.direction}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-observatory-muted">
                  Window left
                </p>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {remaining === null
                    ? "—"
                    : remaining > 0
                      ? `${remaining} min`
                      : "Ended"}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-observatory-muted">
              Waiting for the clock to compute the live position.
            </p>
          )}

          {live && (
            <p className="mt-2 text-xs leading-5 text-observatory-muted">
              <span
                className={`font-semibold ${
                  live.localHorizon.state === "clear"
                    ? "text-observatory-clear"
                    : live.localHorizon.state === "marginal"
                      ? "text-amber-300"
                      : "text-observatory-blocked"
                }`}
              >
                {getLocalVisibilityLabel(live.localHorizon.state)}
              </span>
              {" · "}
              {live.localHorizon.summary}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/sky?target=${encodeURIComponent(current.objectId)}`}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-3 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
            >
              Locate in 3D sky
            </Link>
            {current.status === "observed" && (
              <Link
                href={`/journal?object=${encodeURIComponent(
                  current.objectId,
                )}&date=${encodeURIComponent(current.plannedStart)}`}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
              >
                Log in journal
              </Link>
            )}
            {next && (
              <button
                type="button"
                onClick={() => onSelectTarget(next.objectId)}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
              >
                Next target
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onStatus(current.objectId, "observed")}
              className="inline-flex min-h-11 items-center rounded-full border border-emerald-500/40 px-3 text-xs font-medium text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
            >
              Observed
            </button>
            <button
              type="button"
              onClick={() => onStatus(current.objectId, "skipped")}
              className="inline-flex min-h-11 items-center rounded-full border border-amber-500/40 px-3 text-xs font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
            >
              Skipped
            </button>
            <button
              type="button"
              onClick={() => onStatus(current.objectId, "unsuccessful")}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-blocked/40 px-3 text-xs font-medium text-observatory-blocked hover:bg-observatory-blocked/10"
            >
              Unsuccessful
            </button>
            <button
              type="button"
              onClick={() => onStatus(current.objectId, "saved")}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:bg-observatory-800 hover:text-observatory-text"
            >
              Save for another session
            </button>
          </div>

          <TargetNotes
            key={current.objectId}
            target={current}
            onSave={(notes) => onNotes(current.objectId, notes)}
          />
        </section>
      )}

      {next && (
        <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
            Next recommended target
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-base font-semibold">{next.objectName}</p>
              <p className="text-xs text-observatory-muted">
                {formatRange(
                  new Date(next.plannedStart),
                  new Date(next.plannedEnd),
                )}{" "}
                · {next.objectType}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTarget(next.objectId)}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
            >
              Make current
            </button>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
        <h2 className="text-sm font-semibold">Session targets</h2>
        <ul className="mt-2 divide-y divide-observatory-line">
          {targets.map((target) => (
            <li key={target.objectId}>
              <button
                type="button"
                onClick={() => onSelectTarget(target.objectId)}
                className="flex min-h-12 w-full items-center justify-between gap-2 py-2 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {target.objectName}
                  </span>
                  <span className="block text-[11px] text-observatory-muted">
                    {formatTime(new Date(target.plannedStart))} ·{" "}
                    {sessionTargetStatusLabel(target.status)}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusTone(
                    target.status,
                  )}`}
                >
                  {sessionTargetStatusLabel(target.status)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
