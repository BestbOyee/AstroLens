"use client";

import { useState } from "react";

import DisclosureChevron from "@/components/DisclosureChevron";
import {
  sessionCounts,
  sessionStatusLabel,
  sessionTargetStatusLabel,
  type ObservingSession,
} from "@/lib/observingSession";

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusTone(status: ObservingSession["status"]): string {
  if (status === "completed") {
    return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "active") {
    return "border-observatory-gold/50 bg-observatory-gold/10 text-observatory-gold";
  }

  return "border-observatory-line text-observatory-muted";
}

export default function SessionHistoryPanel({
  sessions,
  error,
  onOpen,
  onDelete,
  onComplete,
}: {
  sessions: ObservingSession[];
  error: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onComplete: (id: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (sessions.length === 0) {
    return (
      <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
        No saved sessions yet. Build a schedule in Plan and save it to keep a
        history.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-lg border border-amber-500/40 p-2.5 text-xs text-amber-300">
          {error}
        </p>
      )}

      {sessions.map((session) => {
        const counts = sessionCounts(session);
        const start = new Date(session.start);
        const end = new Date(session.end);

        return (
          <article
            key={session.id}
            className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
                  {formatDate(session.start)} · {formatTime(start)} –{" "}
                  {formatTime(end)}
                </p>
                <h2 className="mt-0.5 text-base font-semibold">
                  {session.location.latitude.toFixed(2)}°,{" "}
                  {session.location.longitude.toFixed(2)}° · Bortle{" "}
                  {session.bortleClass}
                </h2>
                <p className="text-xs text-observatory-muted">
                  {session.equipment.label} · {counts.total} targets ·{" "}
                  {counts.observed} observed · {counts.skipped} skipped ·{" "}
                  {counts.unsuccessful} unsuccessful
                </p>
              </div>
              <span
                className={`rounded-full border px-2 py-1 text-[10px] font-medium ${statusTone(
                  session.status,
                )}`}
              >
                {sessionStatusLabel(session.status)}
              </span>
            </div>

            {session.notes && (
              <p className="mt-2 line-clamp-2 text-xs leading-5 text-observatory-muted">
                {session.notes}
              </p>
            )}

            <details className="group mt-2 border-t border-observatory-line pt-2">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-xs font-medium text-observatory-muted hover:text-observatory-text [&::-webkit-details-marker]:hidden">
                Targets and results
                <DisclosureChevron />
              </summary>
              <ul className="mt-1 divide-y divide-observatory-line">
                {session.targets.map((target) => (
                  <li
                    key={target.objectId}
                    className="flex flex-wrap items-baseline justify-between gap-x-2 py-1.5 text-xs"
                  >
                    <span className="min-w-0">
                      <span className="font-medium">{target.objectName}</span>
                      <span className="text-observatory-muted">
                        {" "}
                        · {formatTime(new Date(target.plannedStart))}
                      </span>
                    </span>
                    <span className="text-observatory-muted">
                      {sessionTargetStatusLabel(target.status)}
                      {target.notes ? ` · ${target.notes}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </details>

            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpen(session.id)}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-gold/50 px-3 text-xs font-medium text-observatory-gold hover:bg-observatory-gold/10"
              >
                Open session
              </button>
              {session.status !== "completed" && (
                <button
                  type="button"
                  onClick={() => onComplete(session.id)}
                  className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
                >
                  Mark completed
                </button>
              )}
              {confirmId === session.id ? (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(session.id);
                    setConfirmId(null);
                  }}
                  className="inline-flex min-h-11 items-center rounded-full border border-observatory-blocked/50 px-3 text-xs font-medium text-observatory-blocked"
                >
                  Confirm delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmId(session.id)}
                  className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:text-observatory-text"
                >
                  Delete
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
