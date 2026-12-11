import type { SkyTargetPath } from "@/lib/skyTargetPath";

/**
 * The selected target's altitude through the next few hours, drawn from the
 * route's own samples. The shaded band is the measured horizon at each sampled
 * azimuth, so the point where the curve enters it is the same obstruction the
 * details card describes. Nothing here recalculates a position or a profile.
 */

const WIDTH = 320;
const HEIGHT = 108;
const PADDING = { top: 10, right: 10, bottom: 16, left: 28 };

export default function AltitudeStrip({
  path,
  targetName,
}: {
  path: SkyTargetPath;
  targetName: string;
}) {
  const { samples } = path;
  if (samples.length < 2) return null;

  const totalMinutes = samples[samples.length - 1].minutesFromNow;
  const highest = Math.max(
    10,
    ...samples.map((sample) => Math.max(sample.altitude, sample.horizonAltitude)),
  );
  const lowest = Math.min(0, ...samples.map((sample) => sample.altitude));
  const yMax = Math.min(90, Math.ceil(highest / 10) * 10);
  const yMin = Math.max(-30, Math.floor(lowest / 10) * 10);

  const plotWidth = WIDTH - PADDING.left - PADDING.right;
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const x = (minutes: number) =>
    PADDING.left + (minutes / totalMinutes) * plotWidth;
  const y = (altitude: number) =>
    PADDING.top + ((yMax - altitude) / (yMax - yMin)) * plotHeight;

  const hasObstruction = samples.some(
    (sample) => sample.horizonAltitude > 0.5,
  );

  /**
   * The obstruction is a band between the profile curve and the mathematical
   * horizon, matching the chart and the dome. Drawn first so the altitude
   * curve stays on top of the terrain it may pass behind.
   */
  const band = hasObstruction
    ? [
        ...samples.map(
          (sample) =>
            `${x(sample.minutesFromNow).toFixed(2)},${y(
              sample.horizonAltitude,
            ).toFixed(2)}`,
        ),
        ...[...samples].reverse().map(
          (sample) => `${x(sample.minutesFromNow).toFixed(2)},${y(0).toFixed(2)}`,
        ),
      ].join(" ")
    : null;

  const segments = samples.slice(0, -1).map((sample, index) => {
    const next = samples[index + 1];

    return {
      key: sample.minutesFromNow,
      blocked: sample.blocked || next.blocked,
      x1: x(sample.minutesFromNow),
      y1: y(sample.altitude),
      x2: x(next.minutesFromNow),
      y2: y(next.altitude),
    };
  });

  const hourly = samples.filter(
    (sample) => sample.minutesFromNow > 0 && sample.minutesFromNow % 60 === 0,
  );
  const start = samples[0];
  const end = samples[samples.length - 1];
  const obstructionNote = path.obscuredAt
    ? " Its path drops behind the measured horizon before the window ends."
    : "";

  return (
    <figure className="mt-3 max-w-md">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${targetName} altitude over the next ${
          path.hours
        } hours, from ${start.altitude.toFixed(
          0,
        )}° now to ${end.altitude.toFixed(0)}° at the end.${obstructionNote}`}
      >
        {band && (
          <>
            <polygon points={band} fill="#8ea3bb" opacity="0.13" />
            <polyline
              points={samples
                .map(
                  (sample) =>
                    `${x(sample.minutesFromNow).toFixed(2)},${y(
                      sample.horizonAltitude,
                    ).toFixed(2)}`,
                )
                .join(" ")}
              fill="none"
              stroke="#6f9fc4"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
          </>
        )}

        <line
          x1={PADDING.left}
          y1={y(0)}
          x2={WIDTH - PADDING.right}
          y2={y(0)}
          stroke="#334155"
          strokeDasharray="4 6"
          strokeWidth="1"
        />

        {segments.map((segment) => (
          <line
            key={`altitude-${segment.key}`}
            x1={segment.x1}
            y1={segment.y1}
            x2={segment.x2}
            y2={segment.y2}
            stroke={segment.blocked ? "#cf9b9b" : "#d8b56f"}
            strokeWidth="1.7"
            strokeLinecap="round"
            opacity={segment.blocked ? 0.85 : 0.95}
          />
        ))}

        {hourly.map((sample) => (
          <circle
            key={`hour-${sample.minutesFromNow}`}
            cx={x(sample.minutesFromNow)}
            cy={y(sample.altitude)}
            r="2"
            fill="#d8b56f"
            opacity="0.8"
          />
        ))}

        <circle
          cx={x(start.minutesFromNow)}
          cy={y(start.altitude)}
          r="3"
          fill="#ecd39d"
        />

        <g fontSize="10" fill="#94a3b8">
          <text x={PADDING.left - 6} y={y(0) + 3} textAnchor="end">
            0°
          </text>
          <text x={PADDING.left - 6} y={y(yMax) + 3} textAnchor="end">
            {yMax}°
          </text>
          <text x={x(0)} y={HEIGHT - 4} textAnchor="start">
            now
          </text>
          {hourly.map((sample) => (
            <text
              key={`hour-label-${sample.minutesFromNow}`}
              x={x(sample.minutesFromNow)}
              y={HEIGHT - 4}
              textAnchor={
                sample.minutesFromNow === totalMinutes ? "end" : "middle"
              }
            >
              +{sample.minutesFromNow / 60} h
            </text>
          ))}
        </g>
      </svg>

      <figcaption className="mt-1 text-[10px] leading-4 text-observatory-muted">
        Altitude over the next {path.hours} h;{" "}
        {hasObstruction
          ? "the shaded band is your measured horizon along this path."
          : "no measured obstruction along this path."}
      </figcaption>
    </figure>
  );
}
