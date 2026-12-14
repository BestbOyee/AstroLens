import type { ObservingWindow } from "@/lib/observingWindows";
import type { ObservingRecommendation } from "@/lib/recommendations";

export type RecommendationFilter = "best" | "visible" | "soon" | "blocked";

export const RECOMMENDATION_FILTERS: readonly {
  id: RecommendationFilter;
  label: string;
}[] = [
  { id: "best", label: "Best now" },
  { id: "visible", label: "Visible now" },
  { id: "soon", label: "Soon" },
  { id: "blocked", label: "Blocked" },
];

export interface RecommendationFilterOptions {
  /** Six-hour windows from `buildObservingWindows`, keyed by object id. */
  windows?: ReadonlyMap<string, ObservingWindow | null>;
  /** Maximum rows to return; omitted means all. */
  limit?: number;
}

/**
 * Practical list filters for the existing recommendations view. Every filter
 * reads the single report and the shared planning sweep; it never re-scores.
 *
 * - `best`: observable targets that are favorably placed, highest index first.
 * - `visible`: every target currently observable, highest index first.
 * - `soon`: not observable now, but a sampled later window or a clearing
 *   transit exists within the planning range.
 * - `blocked`: hidden by the stored local horizon (not merely below the
 *   mathematical horizon), soonest clearing or transit first.
 */
export function filterRecommendations(
  recommendations: readonly ObservingRecommendation[],
  filter: RecommendationFilter,
  options: RecommendationFilterOptions = {},
): ObservingRecommendation[] {
  const byScore = [...recommendations].sort(
    (left, right) => right.score - left.score,
  );

  let result: ObservingRecommendation[];

  if (filter === "best") {
    result = byScore.filter(
      (recommendation) =>
        recommendation.observable &&
        recommendation.visibilityStatus === "favorable",
    );
  } else if (filter === "visible") {
    result = byScore.filter((recommendation) => recommendation.observable);
  } else if (filter === "soon") {
    result = recommendations
      .filter((recommendation) => {
        if (recommendation.observable) return false;
        if (recommendation.safetyWarning !== null) return false;

        const window = options.windows?.get(recommendation.object.id) ?? null;
        if (window && !window.startsNow) return true;

        return (
          recommendation.transit !== null &&
          recommendation.transit.clearsObstruction &&
          recommendation.transit.minutesAway <= 6 * 60
        );
      })
      .sort((left, right) => {
        const leftStart =
          options.windows?.get(left.object.id)?.start.getTime() ??
          left.transit?.time.getTime() ??
          Number.POSITIVE_INFINITY;
        const rightStart =
          options.windows?.get(right.object.id)?.start.getTime() ??
          right.transit?.time.getTime() ??
          Number.POSITIVE_INFINITY;

        return leftStart - rightStart || right.score - left.score;
      });
  } else {
    result = recommendations
      .filter(
        (recommendation) =>
          recommendation.visibilityStatus === "blocked" &&
          recommendation.safetyWarning === null,
      )
      .sort((left, right) => {
        const leftStart =
          options.windows?.get(left.object.id)?.start.getTime() ??
          left.transit?.time.getTime() ??
          Number.POSITIVE_INFINITY;
        const rightStart =
          options.windows?.get(right.object.id)?.start.getTime() ??
          right.transit?.time.getTime() ??
          Number.POSITIVE_INFINITY;

        return leftStart - rightStart || right.score - left.score;
      });
  }

  return options.limit === undefined
    ? result
    : result.slice(0, Math.max(0, Math.floor(options.limit)));
}

export interface RecommendationCategories {
  bestNow: ObservingRecommendation[];
  planetary: ObservingRecommendation[];
  deepSky: ObservingRecommendation[];
  equipment: ObservingRecommendation[];
  upcoming: ObservingRecommendation[];
  blockedOrPoor: ObservingRecommendation[];
}

/**
 * Groups the single assessment list for presentation. An object can appear in
 * more than one category, but empty categories are returned as empty arrays so
 * the UI can omit them.
 */
export function buildRecommendationCategories(
  recommendations: readonly ObservingRecommendation[],
  limit: number = 4,
): RecommendationCategories {
  const safeLimit = Math.max(1, Math.floor(limit));
  const byScore = [...recommendations].sort(
    (left, right) => right.score - left.score,
  );
  const observable = byScore.filter((recommendation) => recommendation.observable);

  const bestNow = observable
    .filter((recommendation) => recommendation.visibilityStatus === "favorable")
    .slice(0, safeLimit);

  const planetary = observable
    .filter(
      (recommendation) =>
        recommendation.object.type === "planet" ||
        recommendation.object.type === "moon",
    )
    .slice(0, safeLimit);

  const deepSky = observable
    .filter(
      (recommendation) =>
        recommendation.object.type === "galaxy" ||
        recommendation.object.type === "nebula" ||
        recommendation.object.type === "cluster",
    )
    .slice(0, safeLimit);

  const equipment = observable
    .filter(
      (recommendation) =>
        recommendation.equipment.available &&
        recommendation.equipment.factor >= 0.5,
    )
    .sort(
      (left, right) =>
        (right.equipment.score ?? 0) - (left.equipment.score ?? 0) ||
        right.score - left.score,
    )
    .slice(0, safeLimit);

  const upcoming = byScore
    .filter(
      (recommendation) =>
        !recommendation.observable &&
        recommendation.safetyWarning === null &&
        recommendation.transit !== null &&
        recommendation.transit.clearsObstruction &&
        recommendation.transit.minutesAway <= 6 * 60,
    )
    .sort(
      (left, right) =>
        (left.transit?.minutesAway ?? Number.POSITIVE_INFINITY) -
        (right.transit?.minutesAway ?? Number.POSITIVE_INFINITY),
    )
    .slice(0, safeLimit);

  const blockedOrPoor = byScore
    .filter(
      (recommendation) =>
        recommendation.visibilityStatus === "below-horizon" ||
        recommendation.visibilityStatus === "blocked" ||
        recommendation.visibilityStatus === "low",
    )
    .sort((left, right) => {
      const severity = {
        blocked: 0,
        "below-horizon": 1,
        low: 2,
        favorable: 3,
      } as const;

      return severity[left.visibilityStatus] - severity[right.visibilityStatus];
    })
    .slice(0, safeLimit * 2);

  return {
    bestNow,
    planetary,
    deepSky,
    equipment,
    upcoming,
    blockedOrPoor,
  };
}
