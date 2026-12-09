"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import {
  evaluateObservingReport,
  type ObservingRecommendation,
} from "@/lib/recommendations";
import { buildRecommendationCategories } from "@/lib/recommendationCategories";
import SkyMap from "@/components/SkyMap";
import ConditionsPanel from "@/components/recommendations/ConditionsPanel";
import {
  RecommendationCard,
  RecommendationRow,
} from "@/components/recommendations/RecommendationCard";
import TelescopeSelector from "@/components/recommendations/TelescopeSelector";

function RecommendationSection({
  title,
  description,
  recommendations,
}: {
  title: string;
  description: string;
  recommendations: ObservingRecommendation[];
}) {
  if (recommendations.length === 0) return null;

  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {description}
        </p>
      </div>
      <div className="rounded-xl border border-gray-300 bg-white/40 px-3 sm:px-4 dark:border-gray-700 dark:bg-gray-900/30">
        {recommendations.map((recommendation) => (
          <RecommendationRow
            key={recommendation.object.id}
            recommendation={recommendation}
          />
        ))}
      </div>
    </section>
  );
}

export default function SkyPage() {
  const {
    location,
    horizon,
    bortleClass,
    telescopeId,
    eyepieceId,
  } = useObservatory();
  const [now, setNow] = useState<Date | null>(null);

  const {
    weather,
    loading: weatherLoading,
    error: weatherError,
    lastUpdated: weatherLastUpdated,
  } = useCurrentWeather(location.latitude, location.longitude);

  const telescope = getTelescope(telescopeId);
  const eyepiece = getEyepiece(eyepieceId);

  useEffect(() => {
    setNow(new Date());

    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);

    return () => window.clearInterval(timer);
  }, []);

  const report = useMemo(() => {
    if (!now) return null;

    return evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      now,
      bortleClass,
      { weather, telescope, eyepiece },
    );
  }, [
    now,
    location,
    horizon,
    bortleClass,
    weather,
    telescope,
    eyepiece,
  ]);

  const categories = useMemo(
    () =>
      report
        ? buildRecommendationCategories(report.recommendations, 4)
        : null,
    [report],
  );

  const skyMapTargets = useMemo(
    () =>
      report
        ? report.recommendations
            .filter((recommendation) => recommendation.observable)
            .map((recommendation) => ({
              id: recommendation.object.id,
              name: recommendation.object.name,
              type: recommendation.object.type,
              altitude: recommendation.object.position.altitude,
              azimuth: recommendation.object.position.azimuth,
              score: recommendation.score,
            }))
        : [],
    [report],
  );

  const favorableCount =
    report?.recommendations.filter(
      (recommendation) => recommendation.visibilityStatus === "favorable",
    ).length ?? 0;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
          AstroLens Observatory
        </p>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              Explore the Sky
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
              What is worth observing from your location right now, given your
              horizon, sky brightness, weather, Moon, and equipment.
            </p>
          </div>

          <Link
            href="/sky/3d"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-sky-500/60 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950"
          >
            3D sky
          </Link>
        </div>

        <div className="flex flex-wrap gap-2 pt-1 text-xs">
          <span className="rounded-full border px-3 py-2">
            Bortle {bortleClass}
          </span>
          <span className="rounded-full border px-3 py-2">
            {location.latitude.toFixed(2)}°, {location.longitude.toFixed(2)}°
          </span>
          <span className="rounded-full border px-3 py-2">
            {now ? now.toLocaleTimeString() : "Calculating..."}
          </span>
          <span className="rounded-full border px-3 py-2">
            {telescope
              ? `${telescope.name}${eyepiece ? ` · ${eyepiece.name}` : ""}`
              : "Naked eye"}
          </span>
        </div>
      </header>

      {report && (
        <ConditionsPanel
          conditions={report.conditions}
          weather={weather}
          weatherLoading={weatherLoading}
          bortleClass={bortleClass}
        />
      )}

      <TelescopeSelector />

      {weatherError && (
        <p className="rounded-lg border border-amber-500/40 p-3 text-sm text-amber-800 dark:text-amber-300">
          Weather data is unavailable. Recommendations still use the
          astronomical model, but they do not include cloud, humidity, or wind.
        </p>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Your sky right now</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Select a highlighted target for its altitude, azimuth, and score.
            </p>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {now ? `${favorableCount} favorably placed` : "Loading"}
          </p>
        </div>

        {now ? (
          <SkyMap
            targets={skyMapTargets}
            location={location}
            date={now}
          />
        ) : (
          <div className="rounded-xl border p-8 text-center text-sm text-gray-500">
            Calculating the current sky...
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">Best targets right now</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Ranked by the combined suitability index. Expand a card to see the
            separate geometric, sky, light-pollution, Moon, and equipment
            factors.
          </p>
        </div>

        {!now ? (
          <p className="rounded-xl border p-5 text-sm text-gray-500">
            Calculating recommendations...
          </p>
        ) : categories && categories.bestNow.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {categories.bestNow.map((recommendation, index) => (
              <RecommendationCard
                key={recommendation.object.id}
                recommendation={recommendation}
                rank={index + 1}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border p-5 text-sm text-gray-500">
            No targets are favorably placed under the current model. Check the
            upcoming-transit and blocked sections below.
          </p>
        )}
      </section>

      {categories && (
        <div className="space-y-5">
          <RecommendationSection
            title="Best planetary and lunar targets"
            description="Solar-system targets ranked with the same suitability model."
            recommendations={categories.planetary}
          />
          <RecommendationSection
            title="Best deep-sky targets"
            description="Galaxies, nebulae, and clusters; surface brightness matters more than integrated magnitude."
            recommendations={categories.deepSky}
          />
          {telescope && (
            <RecommendationSection
              title={`Best for the ${telescope.name}`}
              description="Targets that also fit the estimated magnification and true field of the selected eyepiece."
              recommendations={categories.equipment}
            />
          )}
          <RecommendationSection
            title="Best position within six hours"
            description="Currently blocked or below the horizon, but their next transit clears your modeled horizon."
            recommendations={categories.upcoming}
          />
          <RecommendationSection
            title="Blocked or poorly positioned"
            description="Not ordinary recommendations right now; useful for planning and understanding the limitation."
            recommendations={categories.blockedOrPoor}
          />
        </div>
      )}

      <footer className="space-y-1 border-t pt-4 text-xs text-gray-500 dark:text-gray-400">
        <p>
          Scores are transparent heuristics for comparing targets, not
          probabilities of detection. Geometric blockage is a hard gate; weather,
          Moon, light pollution, and equipment are soft factors.
        </p>
        {weatherLastUpdated && (
          <p>
            Weather retrieved{" "}
            {weatherLastUpdated.toLocaleTimeString()}. Open-Meteo values are
            forecast-model estimates.
          </p>
        )}
        <p>
          Telescope and eyepiece profiles are representative examples, not
          verified product specifications.
        </p>
      </footer>
    </main>
  );
}
