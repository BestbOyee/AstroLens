"use client";

import { useMemo } from "react";

import type { SessionPlan } from "@/lib/sessionPlanner";
import {
  sessionTargetStatusLabel,
  type SessionTargetRecord,
} from "@/lib/observingSession";

const WIDTH = 760;
const LABEL_WIDTH = 118;
const PAD_RIGHT = 18;
const HEADER_HEIGHT = 46;
const ROW_HEIGHT = 30;
const FOOTER_HEIGHT = 22;
const PLOT_WIDTH = WIDTH - LABEL_WIDTH - PAD_RIGHT;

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

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatHour(time: number): string {
  return new Date(time).toLocaleTimeString(undefined, { hour: "numeric" });
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function statusGlyph(status: SessionTargetRecord["status"]): string {
  if (status === "observed") return "✓";
  if (status === "skipped") return "–";
  if (status === "unsuccessful") return "×";
  if (status === "saved") return "☆";

  return "";
}

interface BlockedSpan {
  start: number;
  end: number;
}

/** Contiguous samples where the object is above 0° but behind the horizon. */
function blockedSpans(
  samples: readonly {
    time: Date;
    altitude: number;
    obstructionAltitude: number;
  }[],
  stepMinutes: number,
): BlockedSpan[] {
  const spans: BlockedSpan[] = [];
  let open: BlockedSpan | null = null;

  for (const sample of samples) {
    const blocked =
      sample.altitude > 0 && sample.altitude <= sample.obstructionAltitude;
    const start = sample.time.getTime();
    const end = start + stepMinutes * 60_000;

    if (blocked) {
      if (open && open.end >= start) open.end = end;
      else {
        open = { start, end };
        spans.push(open);
      }
    } else {
      open = null;
    }
  }

  return spans;
}

/**
 * Session timeline: one row per planned target, with the usable window, the
 * scheduled block, blocked spans, twilight, and cloud cover. It reads the
 * samples from `buildSessionPlan`; it does not recalculate astronomy.
 */
export default function SessionTimeline({
  start,
  end,
  plan,
  targets,
  selectedId,
  onSelect,
  cloudSamples,
}: {
  start: Date;
  end: Date;
  plan: SessionPlan;
  targets: SessionTargetRecord[];
  selectedId: string | null;
  onSelect: (objectId: string) => void;
  cloudSamples: { time: number; cloudCover: number | null }[];
}) {
  const startMs = start.getTime();
  const endMs = Math.max(end.getTime(), startMs + 60_000);
  const rows = targets.length;
  const height =
    HEADER_HEIGHT + Math.max(1, rows) * ROW_HEIGHT + FOOTER_HEIGHT;

  const x = (time: number) =>
    LABEL_WIDTH + ((time - startMs) / (endMs - startMs)) * PLOT_WIDTH;

  const hourTicks = useMemo(() => {
    const ticks: number[] = [];
    const first = Math.ceil(startMs / 3_600_000) * 3_600_000;

    for (let time = first; time <= endMs; time += 3_600_000) {
      ticks.push(time);
    }

    return ticks;
  }, [startMs, endMs]);

  const twilightBands = useMemo(() => {
    const bands: { x: number; width: number; bright: boolean }[] = [];
    const span = Math.max(endMs - startMs, 60_000);
    const xAt = (time: number) =>
      LABEL_WIDTH + ((time - startMs) / span) * PLOT_WIDTH;

    for (let index = 1; index < plan.sunSamples.length; index += 1) {
      const previous = plan.sunSamples[index - 1];
      const current = plan.sunSamples[index];
      if (previous.altitude <= -18 && current.altitude <= -18) continue;

      const left = xAt(previous.time.getTime());
      const right = xAt(current.time.getTime());
      if (right <= left) continue;

      bands.push({
        x: left,
        width: right - left,
        bright: previous.altitude > -6 || current.altitude > -6,
      });
    }

    return bands;
  }, [plan.sunSamples, startMs, endMs]);

  const selected = targets.find((target) => target.objectId === selectedId);
  const selectedPlanTarget = selected
    ? plan.targets.find((target) => target.object.id === selected.objectId)
    : null;
  const selectedBlocked = selectedPlanTarget
    ? blockedSpans(selectedPlanTarget.samples, plan.stepMinutes ?? 10)
    : [];

  if (targets.length === 0) {
    return (
      <p className="rounded-xl border border-observatory-line bg-[#050914] p-6 text-center text-sm text-observatory-muted">
        No targets are scheduled for this session yet.
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-observatory-line bg-[#050914] p-3 text-observatory-text sm:p-4">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          role="img"
          aria-label="Session timeline with target windows, scheduled blocks, blocked periods, twilight, and cloud cover"
          className="h-auto w-full min-w-[680px]"
        >
          <rect
            x={LABEL_WIDTH}
            y={HEADER_HEIGHT}
            width={PLOT_WIDTH}
            height={Math.max(1, rows) * ROW_HEIGHT}
            fill="#0b1220"
          />

          {twilightBands.map((band, index) => (
            <rect
              key={`twilight-${index}`}
              x={band.x}
              y={HEADER_HEIGHT}
              width={band.width}
              height={Math.max(1, rows) * ROW_HEIGHT}
              fill="#38bdf8"
              opacity={band.bright ? 0.14 : 0.06}
            />
          ))}

          {hourTicks.map((time) => (
            <g key={`hour-${time}`}>
              <line
                x1={x(time)}
                x2={x(time)}
                y1={HEADER_HEIGHT}
                y2={HEADER_HEIGHT + Math.max(1, rows) * ROW_HEIGHT}
                stroke="#1e293b"
                strokeWidth={1}
              />
              <text
                x={x(time)}
                y={HEADER_HEIGHT - 8}
                textAnchor="middle"
                fontSize={10}
                fill="#94a3b8"
              >
                {formatHour(time)}
              </text>
            </g>
          ))}

          <text
            x={4}
            y={HEADER_HEIGHT - 8}
            fontSize={10}
            fill="#94a3b8"
          >
            Cloud
          </text>

          {cloudSamples.map((sample, index) => {
            const next = cloudSamples[index + 1];
            if (!next || sample.cloudCover === null) return null;

            const left = x(sample.time);
            const right = x(next.time);
            if (right <= left) return null;

            return (
              <rect
                key={`cloud-${sample.time}`}
                x={left}
                y={HEADER_HEIGHT - 18}
                width={right - left}
                height={7}
                fill="#94a3b8"
                opacity={clamp(sample.cloudCover / 100, 0, 1) * 0.8}
              />
            );
          })}

          {targets.map((record, index) => {
            const color = SERIES_COLORS[index % SERIES_COLORS.length];
            const rowY = HEADER_HEIGHT + index * ROW_HEIGHT;
            const planTarget = plan.targets.find(
              (target) => target.object.id === record.objectId,
            );
            const window = planTarget?.window ?? null;
            const blocked = planTarget
              ? blockedSpans(planTarget.samples, plan.stepMinutes ?? 10)
              : [];
            const isSelected = record.objectId === selectedId;
            const plannedStart = new Date(record.plannedStart).getTime();
            const plannedEnd = new Date(record.plannedEnd).getTime();

            return (
              <g
                key={record.objectId}
                role="button"
                tabIndex={0}
                aria-label={`${record.objectName}, ${sessionTargetStatusLabel(
                  record.status,
                )}, ${formatTime(new Date(record.plannedStart))} to ${formatTime(
                  new Date(record.plannedEnd),
                )}`}
                aria-pressed={isSelected}
                onClick={() => onSelect(record.objectId)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(record.objectId);
                  }
                }}
                className="cursor-pointer"
              >
                <rect
                  x={0}
                  y={rowY}
                  width={WIDTH}
                  height={ROW_HEIGHT}
                  fill={isSelected ? "#111c30" : "transparent"}
                />
                {isSelected && (
                  <rect
                    x={1}
                    y={rowY + 1}
                    width={WIDTH - 2}
                    height={ROW_HEIGHT - 2}
                    fill="none"
                    stroke="#d8b56f"
                    strokeWidth={1}
                    rx={4}
                  />
                )}

                <text
                  x={6}
                  y={rowY + 19}
                  fontSize={11}
                  fill={record.status === "planned" ? "#e2e8f0" : "#94a3b8"}
                >
                  {truncate(record.objectName, 16)}
                </text>

                {window && (
                  <rect
                    x={x(window.start.getTime())}
                    y={rowY + 9}
                    width={Math.max(
                      2,
                      x(window.end.getTime()) - x(window.start.getTime()),
                    )}
                    height={10}
                    rx={3}
                    fill={color}
                    opacity={0.22}
                  />
                )}

                <rect
                  x={x(plannedStart)}
                  y={rowY + 9}
                  width={Math.max(2, x(plannedEnd) - x(plannedStart))}
                  height={10}
                  rx={3}
                  fill={color}
                  opacity={record.status === "planned" ? 0.95 : 0.45}
                />

                {blocked.map((span) => (
                  <rect
                    key={`blocked-${span.start}`}
                    x={x(span.start)}
                    y={rowY + 22}
                    width={Math.max(1, x(span.end) - x(span.start))}
                    height={3}
                    fill="#b45454"
                    opacity={0.8}
                  />
                ))}

                {window && (
                  <circle
                    cx={x(window.peakTime.getTime())}
                    cy={rowY + 14}
                    r={2.5}
                    fill="#f8fafc"
                  />
                )}

                <text
                  x={WIDTH - 8}
                  y={rowY + 19}
                  textAnchor="end"
                  fontSize={11}
                  fill={record.status === "observed" ? "#4ade80" : "#94a3b8"}
                >
                  {statusGlyph(record.status)}
                </text>
              </g>
            );
          })}

          <line
            x1={LABEL_WIDTH}
            x2={WIDTH - PAD_RIGHT}
            y1={HEADER_HEIGHT + Math.max(1, rows) * ROW_HEIGHT}
            y2={HEADER_HEIGHT + Math.max(1, rows) * ROW_HEIGHT}
            stroke="#1e293b"
          />
          <text
            x={LABEL_WIDTH}
            y={height - 6}
            fontSize={10}
            fill="#94a3b8"
          >
            {formatTime(start)} – {formatTime(end)}
          </text>
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-observatory-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-observatory-gold" />
          Scheduled block
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-observatory-gold/25" />
          Usable window
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1 w-4 rounded-sm bg-[#b45454]" />
          Blocked by horizon
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-[#38bdf8]/20" />
          Twilight
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-sm bg-[#94a3b8]/60" />
          Cloud cover
        </span>
      </div>

      {selected ? (
        <div className="mt-3 rounded-lg border border-observatory-line bg-observatory-900/60 p-3 text-xs">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold">{selected.objectName}</p>
            <p className="text-observatory-muted">
              {sessionTargetStatusLabel(selected.status)}
              {selected.manual ? " · added manually" : ""}
            </p>
          </div>
          <p className="mt-1 text-observatory-muted">
            Scheduled {formatTime(new Date(selected.plannedStart))} –{" "}
            {formatTime(new Date(selected.plannedEnd))}
            {selectedPlanTarget?.window
              ? ` · usable ${formatTime(
                  selectedPlanTarget.window.start,
                )} – ${formatTime(selectedPlanTarget.window.end)}`
              : " · no usable window in this session"}
            {selectedPlanTarget?.window
              ? ` · peak ${selectedPlanTarget.window.peakAltitude.toFixed(
                  0,
                )}° at ${formatTime(selectedPlanTarget.window.peakTime)}`
              : ""}
          </p>
          {selectedBlocked.length > 0 && (
            <p className="mt-1 text-observatory-muted">
              Behind your horizon for{" "}
              {selectedBlocked
                .map(
                  (span) =>
                    `${formatTime(new Date(span.start))} – ${formatTime(
                      new Date(span.end),
                    )}`,
                )
                .join(", ")}
              .
            </p>
          )}
          <p className="mt-1 leading-5 text-observatory-muted">
            {selected.reason}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-observatory-muted">
          Tap a row to inspect its window, blocked periods, and reason.
        </p>
      )}
    </div>
  );
}
