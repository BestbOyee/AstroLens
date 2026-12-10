"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import { useMemo } from "react";
import Link from "next/link";

import type { AstronomicalObject } from "@/types/astronomy";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useNow } from "@/hooks/useNow";
import { evaluateObservingReport } from "@/lib/recommendations";

const STATUS_STYLES: Record<string, string> = {
  favorable: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  low: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  blocked: "border-observatory-blocked/50 bg-observatory-blocked/10 text-observatory-blocked",
  "below-horizon": "border-observatory-line bg-observatory-900 text-observatory-muted",
};

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * The same evaluation pipeline as the Sky chart, run for one object, so the
 * detail page cannot disagree with the card that linked here.
 */
export default function ObjectVisibility({
  object,
}: {
  object: AstronomicalObject;
}) {
  const { location, horizon, bortleClass, telescopeId, eyepieceId } =
    useObservatory();
  const nowMs = useNow();
  const { weather } = useCurrentWeather(location.latitude, location.longitude);

  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);

  const recommendation = useMemo(() => {
    if (nowMs === 0) return null;

    return (
      evaluateObservingReport(
        [object],
        location,
        horizon,
        new Date(nowMs),
        bortleClass,
        { weather, telescope, eyepiece },
      ).recommendations[0] ?? null
    );
  }, [object, nowMs, location, horizon, bortleClass, weather, telescope, eyepiece]);

  if (!recommendation) {
    return (
      <p className="rounded-lg border border-observatory-line p-3 text-sm text-observatory-muted">
        Calculating the current position…
      </p>
    );
  }

  const status = recommendation.visibilityStatus;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
            STATUS_STYLES[status] ?? STATUS_STYLES["below-horizon"]
          }`}
        >
          {status.replace("-", " ")}
        </span>
        <span className="text-xs tabular-nums text-observatory-muted">
          {recommendation.object.position.altitude.toFixed(0)}° up · az{" "}
          {recommendation.object.position.azimuth.toFixed(0)}°
        </span>
        {recommendation.transit && (
          <span className="text-xs tabular-nums text-observatory-muted">
            · transits {formatTime(recommendation.transit.time)}
          </span>
        )}
      </div>

      <p className="text-sm leading-6 text-observatory-text">
        {recommendation.explanation}
      </p>

      {recommendation.limitations.length > 0 && (
        <details className="rounded-lg border border-observatory-line px-3 group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium [&::-webkit-details-marker]:hidden">
            {recommendation.limitations.length} limitation
            {recommendation.limitations.length === 1 ? "" : "s"}
            <DisclosureChevron />
          </summary>
          <ul className="space-y-1 pb-2 text-xs leading-5 text-observatory-muted">
            {recommendation.limitations.map((limitation) => (
              <li key={limitation}>{limitation}</li>
            ))}
          </ul>
        </details>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/sky?view=3d&target=${encodeURIComponent(object.id)}`}
          className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Show in 3D
        </Link>
        <Link
          href="/sky"
          className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Sky chart
        </Link>
        <Link
          href={`/journal?object=${encodeURIComponent(object.id)}`}
          className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Log observation
        </Link>
      </div>

      <p className="text-[11px] leading-4 text-observatory-muted">
        The score is a comparative suitability index from your horizon, sky
        brightness, Moon, weather, and equipment — not a probability.
      </p>
    </section>
  );
}
