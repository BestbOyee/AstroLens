"use client";

function formatOffset(minutes: number): string {
  if (minutes <= 0) return "Now";

  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours === 0) return `+${remainder} min`;
  if (remainder === 0) return `+${hours} h`;

  return `+${hours} h ${remainder} min`;
}

/**
 * Scrubber for evaluating the dashboard at a later time.
 *
 * It only changes the reference time passed to the existing evaluation model;
 * it does not introduce a second scoring path.
 */
export default function TimePreviewControl({
  referenceTime,
  offsetMinutes,
  maxMinutes,
  stepMinutes,
  onChange,
  onReset,
}: {
  referenceTime: Date;
  offsetMinutes: number;
  maxMinutes: number;
  stepMinutes: number;
  onChange: (minutes: number) => void;
  onReset: () => void;
}) {
  const inputId = "sky-preview-time";
  const isPreview = offsetMinutes > 0;

  return (
    <section className="rounded-xl border border-gray-300 bg-white/40 p-3 sm:p-4 dark:border-gray-700 dark:bg-gray-900/30">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <label htmlFor={inputId} className="text-sm font-semibold">
          Preview time
        </label>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {formatOffset(offsetMinutes)} ·{" "}
          {referenceTime.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <input
          id={inputId}
          type="range"
          min={0}
          max={maxMinutes}
          step={stepMinutes}
          value={offsetMinutes}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-valuetext={`${formatOffset(offsetMinutes)}, ${referenceTime.toLocaleTimeString(
            undefined,
            { hour: "numeric", minute: "2-digit" },
          )}`}
          className="h-11 w-full accent-sky-500"
        />
        <button
          type="button"
          onClick={onReset}
          disabled={!isPreview}
          className="min-h-11 shrink-0 rounded-full border border-gray-300 px-3 text-xs font-medium hover:bg-gray-100 disabled:opacity-40 dark:border-gray-600 dark:hover:bg-gray-800"
        >
          Now
        </button>
      </div>

      <p className="mt-1 text-[11px] leading-4 text-gray-500 dark:text-gray-400">
        Target positions, the Sun, the Moon, and the planning sweep are
        recomputed for this time. Weather uses the hourly forecast when it
        covers the hour.
      </p>
    </section>
  );
}
