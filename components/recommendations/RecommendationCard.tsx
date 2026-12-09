import Link from "next/link";

import type { ObservingWindow } from "@/lib/observingWindows";
import SaveTargetButton from "@/components/recommendations/SaveTargetButton";
import {
  getRecommendationRatingLabel,
  getVisibilityStatusLabel,
  type ObservingRecommendation,
} from "@/lib/recommendations";

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Weekday-qualified when the window crosses into another local day. */
function formatWindowTime(date: Date, reference: Date): string {
  const time = formatTime(date);
  if (date.toDateString() === reference.toDateString()) return time;

  return `${date.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
}

function formatWindowRange(
  window: ObservingWindow,
  reference: Date,
  referenceIsNow: boolean,
): string {
  const start =
    window.startsNow && referenceIsNow
      ? "now"
      : formatWindowTime(window.start, reference);

  return `${start} – ${formatWindowTime(window.end, reference)}`;
}

/** Cloud cover at the peak sample, when the forecast covers that time. */
function formatPeakCloud(window: ObservingWindow): string {
  return window.peakCloudCover === null
    ? ""
    : ` · ${window.peakCloudCover.toFixed(0)}% cloud`;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, Math.round(minutes))} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = Math.round(minutes % 60);

  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} min`;
}

function scoreTone(score: number): string {
  if (score >= 70) return "bg-emerald-500";
  if (score >= 45) return "bg-sky-500";
  if (score >= 25) return "bg-amber-500";
  return "bg-rose-500";
}

function statusTone(status: ObservingRecommendation["visibilityStatus"]): string {
  if (status === "favorable") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (status === "low") {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }

  return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
}

function CategoryScore({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] text-gray-500 dark:text-gray-400">
          {label}
        </span>
        <span className="text-[11px] font-medium tabular-nums">
          {value === null ? "—" : value}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
        {value !== null && (
          <div
            className={`h-full rounded-full ${scoreTone(value)}`}
            style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
          />
        )}
      </div>
    </div>
  );
}

export function RecommendationCard({
  recommendation,
  rank,
  window,
  referenceTime,
  referenceIsNow = true,
  saved = false,
  onToggleSave,
}: {
  recommendation: ObservingRecommendation;
  rank?: number;
  /** Best sampled window from `buildObservingWindows`, when available. */
  window?: ObservingWindow | null;
  /** The time the window was computed from, for day labels and "now". */
  referenceTime?: Date;
  /** False when the dashboard is previewing a later time, not the clock. */
  referenceIsNow?: boolean;
  saved?: boolean;
  /** Omit to hide the save control. */
  onToggleSave?: (id: string) => void;
}) {
  const { object, equipment, transit } = recommendation;
  const ratingLabel = getRecommendationRatingLabel(recommendation.rating);
  const statusLabel = getVisibilityStatusLabel(
    recommendation.visibilityStatus,
  );

  return (
    <article className="min-w-0 rounded-xl border border-gray-300 bg-white/60 p-4 sm:p-5 dark:border-gray-700 dark:bg-gray-900/40">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-500 dark:text-gray-400">
              {rank ? `Rank #${rank} · ` : ""}
              {object.type}
            </p>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusTone(recommendation.visibilityStatus)}`}
            >
              {statusLabel}
            </span>
          </div>

          <h3 className="mt-1 text-lg font-semibold">{object.name}</h3>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            {recommendation.explanation}
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-2xl font-bold tabular-nums">
            {recommendation.score}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {ratingLabel}
          </p>
        </div>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
        <div
          className={`h-full rounded-full ${scoreTone(recommendation.score)}`}
          style={{ width: `${recommendation.score}%` }}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Altitude
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {object.position.altitude.toFixed(1)}°
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Azimuth
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {object.position.azimuth.toFixed(1)}°
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Motion
          </p>
          <p className="mt-0.5 font-semibold capitalize">
            {recommendation.motion === "near-transit"
              ? "Near transit"
              : recommendation.motion}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            Next transit
          </p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {transit
              ? `${formatTime(transit.time)} · ${formatDuration(transit.minutesAway)}`
              : "—"}
          </p>
        </div>
      </div>

      {window && referenceTime && (
        <p className="mt-3 text-xs leading-5 text-gray-600 dark:text-gray-300">
          <span className="font-medium">Best window: </span>
          {formatWindowRange(window, referenceTime, referenceIsNow)}
          {" · peaks "}
          {window.peakAltitude.toFixed(0)}° at{" "}
          {formatWindowTime(window.peakTime, referenceTime)}
          {formatPeakCloud(window)}
        </p>
      )}

      {recommendation.mainLimitation && (
        <p className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-200">
          <span className="font-semibold">Main limitation: </span>
          {recommendation.mainLimitation}
        </p>
      )}

      {equipment.available && (
        <p className="mt-3 text-xs leading-5 text-gray-600 dark:text-gray-300">
          <span className="font-medium">Equipment: </span>
          {equipment.summary}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          href={`/sky/3d?target=${encodeURIComponent(object.id)}`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-sky-700 underline underline-offset-2 hover:text-sky-600 dark:text-sky-300 dark:hover:text-sky-200"
        >
          Open in 3D sky
        </Link>
        <Link
          href={`/objects/${object.id}`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-gray-600 underline underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
        >
          Object details
        </Link>
        {onToggleSave && (
          <SaveTargetButton
            saved={saved}
            onToggle={() => onToggleSave(object.id)}
          />
        )}
      </div>

      <details className="mt-2 border-t border-gray-200 pt-3 dark:border-gray-700">
        <summary className="cursor-pointer text-sm font-medium">
          Why this target?
        </summary>

        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300">
              Positive factors
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-gray-600 dark:text-gray-300">
              {recommendation.positives.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300">
              Limitations
            </p>
            {recommendation.limitations.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-gray-600 dark:text-gray-300">
                {recommendation.limitations.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                No major limitation in the current model.
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          <CategoryScore
            label="Geometry"
            value={recommendation.categoryScores.geometric}
          />
          <CategoryScore
            label="Position"
            value={recommendation.categoryScores.position}
          />
          <CategoryScore
            label="Sky"
            value={recommendation.categoryScores.sky}
          />
          <CategoryScore
            label="Light pollution"
            value={recommendation.categoryScores.lightPollution}
          />
          <CategoryScore
            label="Moon"
            value={recommendation.categoryScores.moon}
          />
          <CategoryScore
            label="Equipment"
            value={recommendation.categoryScores.equipment}
          />
        </div>

        {(recommendation.surfaceBrightness !== null ||
          equipment.trueFieldOfViewDegrees !== null) && (
          <p className="mt-3 text-[11px] leading-5 text-gray-500 dark:text-gray-400">
            {recommendation.surfaceBrightness !== null &&
              `Mean surface brightness ${recommendation.surfaceBrightness.toFixed(1)} mag/arcsec² (derived from integrated magnitude and published angular size). `}
            {equipment.trueFieldOfViewDegrees !== null &&
              `Estimated true field ${equipment.trueFieldOfViewDegrees.toFixed(2)}°.`}
          </p>
        )}

        <p className="mt-3 text-[11px] leading-5 text-gray-500 dark:text-gray-400">
          The score is a comparative suitability index, not a probability of
          detection. Weather values are forecast-model estimates.
        </p>
      </details>
    </article>
  );
}

export function RecommendationRow({
  recommendation,
  window,
  referenceTime,
  referenceIsNow = true,
  saved = false,
  onToggleSave,
  onRemove,
}: {
  recommendation: ObservingRecommendation;
  window?: ObservingWindow | null;
  referenceTime?: Date;
  referenceIsNow?: boolean;
  saved?: boolean;
  onToggleSave?: (id: string) => void;
  /** Shown instead of the save toggle, for the saved-list section. */
  onRemove?: () => void;
}) {
  const { object, transit } = recommendation;

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-gray-200 py-3 last:border-0 dark:border-gray-700">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="truncate text-sm font-semibold">{object.name}</p>
          <span className="text-[11px] capitalize text-gray-500 dark:text-gray-400">
            {object.type}
          </span>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">
            {getVisibilityStatusLabel(recommendation.visibilityStatus)}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-gray-600 dark:text-gray-300">
          {recommendation.explanation}
        </p>
        {transit && (
          <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            Next transit {formatTime(transit.time)} ·{" "}
            {formatDuration(transit.minutesAway)}
          </p>
        )}
        {window && referenceTime && (
          <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
            Best window {formatWindowRange(window, referenceTime, referenceIsNow)}{" "}
            · peak{" "}
            {window.peakAltitude.toFixed(0)}°
            {formatPeakCloud(window)}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
        <span className="text-lg font-semibold tabular-nums">
          {recommendation.score}
        </span>
        {onToggleSave && (
          <SaveTargetButton
            saved={saved}
            compact
            onToggle={() => onToggleSave(object.id)}
          />
        )}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            Remove
          </button>
        )}
        {recommendation.visibilityStatus !== "below-horizon" && (
          <Link
            href={`/sky/3d?target=${encodeURIComponent(object.id)}`}
            className="inline-flex min-h-11 items-center text-xs font-medium text-sky-700 underline underline-offset-2 hover:text-sky-600 dark:text-sky-300 dark:hover:text-sky-200"
          >
            Open 3D
          </Link>
        )}
      </div>
    </div>
  );
}
