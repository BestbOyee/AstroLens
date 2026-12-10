"use client";

import { useMemo, useState } from "react";

export interface TimelineSeries {
  id: string;
  name: string;
  color: string;
  points: { time: number; altitude: number; obstruction: number }[];
}

const WIDTH = 760;
const HEIGHT = 300;
const PAD_LEFT = 42;
const PAD_RIGHT = 16;
const PAD_TOP = 16;
const PAD_BOTTOM = 34;
const PLOT_WIDTH = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = HEIGHT - PAD_TOP - PAD_BOTTOM;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatHour(time: number): string {
  return new Date(time).toLocaleTimeString(undefined, { hour: "numeric" });
}

/**
 * Altitude versus time for the planned targets.
 *
 * Solid lines are the target altitude; dashed lines are the obstruction
 * altitude at that target's azimuth, so a line is usable where it sits above
 * its own dashed companion. Twilight bands come from the sampled Sun altitude.
 */
export default function AltitudeTimeline({
  start,
  end,
  series,
  minAltitude,
  sunSamples,
}: {
  start: Date;
  end: Date;
  series: TimelineSeries[];
  minAltitude: number;
  sunSamples: { time: number; altitude: number }[];
}) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const startMs = start.getTime();
  const endMs = Math.max(end.getTime(), startMs + 60_000);

  const x = (time: number) =>
    PAD_LEFT + ((time - startMs) / (endMs - startMs)) * PLOT_WIDTH;
  const y = (altitude: number) =>
    PAD_TOP + ((90 - clamp(altitude, 0, 90)) / 90) * PLOT_HEIGHT;

  const hourTicks = useMemo(() => {
    const ticks: number[] = [];
    const first = Math.ceil(startMs / 3_600_000) * 3_600_000;

    for (let time = first; time <= endMs; time += 3_600_000) {
      ticks.push(time);
    }

    return ticks;
  }, [startMs, endMs]);

  const twilightBands: { x: number; width: number; bright: boolean }[] = [];

  for (let index = 1; index < sunSamples.length; index += 1) {
    const previous = sunSamples[index - 1];
    const current = sunSamples[index];
    if (previous.altitude <= -18 && current.altitude <= -18) continue;

    const left = x(previous.time);
    const right = x(current.time);
    if (right <= left) continue;

    twilightBands.push({
      x: left,
      width: right - left,
      bright: previous.altitude > -6 || current.altitude > -6,
    });
  }

  const toggle = (id: string) => {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);

      return next;
    });
  };

  if (series.length === 0) {
    return (
      <p className="rounded-xl border border-observatory-line bg-[#050914] p-6 text-center text-sm text-observatory-muted">
        No scheduled targets to plot.
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-observatory-line bg-[#050914] p-3 text-observatory-text sm:p-4">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Target altitude over the planned session, with twilight and the minimum observing altitude"
          className="h-auto w-full min-w-[600px]"
        >
          <defs>
            <clipPath id="altitude-plot">
              <rect
                x={PAD_LEFT}
                y={PAD_TOP}
                width={PLOT_WIDTH}
                height={PLOT_HEIGHT}
              />
            </clipPath>
          </defs>

          <rect
            x={PAD_LEFT}
            y={PAD_TOP}
            width={PLOT_WIDTH}
            height={PLOT_HEIGHT}
            fill="#0b1220"
          />

          {twilightBands.map((band, index) => (
            <rect
              key={`twilight-${index}`}
              x={band.x}
              y={PAD_TOP}
              width={band.width}
              height={PLOT_HEIGHT}
              fill="#38bdf8"
              opacity={band.bright ? 0.16 : 0.07}
            />
          ))}

          {[0, 30, 60, 90].map((altitude) => (
            <g key={`altitude-${altitude}`}>
              <line
                x1={PAD_LEFT}
                x2={PAD_LEFT + PLOT_WIDTH}
                y1={y(altitude)}
                y2={y(altitude)}
                stroke="#1e293b"
                strokeWidth={1}
              />
              <text
                x={PAD_LEFT - 8}
                y={y(altitude) + 4}
                textAnchor="end"
                fontSize={11}
                fill="#94a3b8"
              >
                {altitude}°
              </text>
            </g>
          ))}

          {hourTicks.map((time) => (
            <g key={`hour-${time}`}>
              <line
                x1={x(time)}
                x2={x(time)}
                y1={PAD_TOP}
                y2={PAD_TOP + PLOT_HEIGHT}
                stroke="#1e293b"
                strokeWidth={1}
              />
              <text
                x={x(time)}
                y={HEIGHT - 12}
                textAnchor="middle"
                fontSize={11}
                fill="#94a3b8"
              >
                {formatHour(time)}
              </text>
            </g>
          ))}

          <line
            x1={PAD_LEFT}
            x2={PAD_LEFT + PLOT_WIDTH}
            y1={y(minAltitude)}
            y2={y(minAltitude)}
            stroke="#f59e0b"
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <g clipPath="url(#altitude-plot)">
            {series.map((item) => {
              if (hidden.has(item.id) || item.points.length === 0) return null;

              const altitudePath = item.points
                .map(
                  (point, index) =>
                    `${index === 0 ? "M" : "L"} ${x(point.time).toFixed(1)} ${y(point.altitude).toFixed(1)}`,
                )
                .join(" ");
              const obstructionPath = item.points
                .map(
                  (point, index) =>
                    `${index === 0 ? "M" : "L"} ${x(point.time).toFixed(1)} ${y(point.obstruction).toFixed(1)}`,
                )
                .join(" ");

              return (
                <g key={item.id}>
                  <path
                    d={obstructionPath}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    opacity={0.45}
                  />
                  <path
                    d={altitudePath}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={2}
                  />
                </g>
              );
            })}
          </g>

          {/* Drawn last, with a backing plate, so no series line covers it and
              it stays inside the initial viewport of the scrollable chart. */}
          <rect
            x={PAD_LEFT + 3}
            y={y(minAltitude) - 15}
            width={70}
            height={14}
            rx={3}
            fill="#050914"
            opacity={0.85}
          />
          <text
            x={PAD_LEFT + 7}
            y={y(minAltitude) - 5}
            fontSize={11}
            fill="#fbbf24"
          >
            {minAltitude}° minimum
          </text>
        </svg>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {series.map((item) => {
          const isHidden = hidden.has(item.id);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggle(item.id)}
              aria-pressed={!isHidden}
              className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs ${
                isHidden
                  ? "border-observatory-line text-observatory-muted"
                  : "border-observatory-line text-observatory-text"
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-[11px] leading-4 text-observatory-muted">
        Solid lines are target altitude; dashed lines are the obstruction
        altitude at that target&apos;s azimuth. Shaded bands mark twilight, and
        the amber line is the minimum observing altitude.
      </p>
    </div>
  );
}
