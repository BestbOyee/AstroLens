"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useHourlyWeather } from "@/hooks/useHourlyWeather";
import { useSavedTargets } from "@/hooks/useSavedTargets";
import {
  evaluateObservingReport,
  type ObservingRecommendation,
} from "@/lib/recommendations";
import { buildRecommendationCategories } from "@/lib/recommendationCategories";
import {
  buildObservingWindows,
  type ObservingWindow,
} from "@/lib/observingWindows";
import { createHourlyWeatherProvider } from "@/lib/hourlyWeather";
import SkyMap from "@/components/SkyMap";
import ConditionsPanel from "@/components/recommendations/ConditionsPanel";
import {
  RecommendationCard,
  RecommendationRow,
} from "@/components/recommendations/RecommendationCard";
import TelescopeSelector from "@/components/recommendations/TelescopeSelector";
import TimePreviewControl from "@/components/recommendations/TimePreviewControl";

/** How far ahead the preview scrubber reaches, matching the planning sweep. */
const PREVIEW_MAX_MINUTES = 360;
const PREVIEW_STEP_MINUTES = 10;

interface SaveControls {
  isSaved: (id: string) => boolean;
  onToggle: (id: string) => void;
}

function RecommendationSection({
  title,
  description,
  recommendations,
  windows,
  referenceTime,
  referenceIsNow,
  saveControls,
}: {
  title: string;
  description: string;
  recommendations: ObservingRecommendation[];
  windows: Map<string, ObservingWindow | null>;
  referenceTime: Date;
  referenceIsNow: boolean;
  saveControls: SaveControls;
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
            window={windows.get(recommendation.object.id)}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saved={saveControls.isSaved(recommendation.object.id)}
            onToggleSave={saveControls.onToggle}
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
  const [previewOffsetMinutes, setPreviewOffsetMinutes] = useState(0);

  const {
    targets: savedTargets,
    toggle: toggleSavedTarget,
    remove: removeSavedTarget,
    clear: clearSavedTargets,
    isSaved,
  } = useSavedTargets();

  const saveControls = useMemo<SaveControls>(
    () => ({ isSaved, onToggle: toggleSavedTarget }),
    [isSaved, toggleSavedTarget],
  );

  const {
    weather,
    loading: weatherLoading,
    error: weatherError,
    lastUpdated: weatherLastUpdated,
  } = useCurrentWeather(location.latitude, location.longitude);

  const {
    samples: hourlyWeather,
    error: hourlyWeatherError,
    lastUpdated: hourlyWeatherLastUpdated,
  } = useHourlyWeather(location.latitude, location.longitude);

  const weatherAt = useMemo(
    () => createHourlyWeatherProvider(hourlyWeather),
    [hourlyWeather],
  );

  const referenceTime = useMemo(
    () =>
      now ? new Date(now.getTime() + previewOffsetMinutes * 60_000) : null,
    [now, previewOffsetMinutes],
  );

  /**
   * Current conditions at the clock time, hourly forecast when previewing.
   * `weatherAt` returns a new object per call, so identity tells us whether the
   * forecast actually covered the preview hour or we fell back.
   */
  const referenceWeather = useMemo(() => {
    if (!referenceTime || previewOffsetMinutes === 0) return weather;

    return weatherAt(referenceTime) ?? weather;
  }, [referenceTime, previewOffsetMinutes, weather, weatherAt]);

  const referenceWeatherIsForecast =
    previewOffsetMinutes > 0 && referenceWeather !== weather;
  const referenceIsNow = previewOffsetMinutes === 0;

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
    if (!referenceTime) return null;

    return evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      referenceTime,
      bortleClass,
      { weather: referenceWeather, telescope, eyepiece },
    );
  }, [
    referenceTime,
    location,
    horizon,
    bortleClass,
    referenceWeather,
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

  const windows = useMemo(() => {
    if (!referenceTime) return new Map<string, ObservingWindow | null>();

    return buildObservingWindows(
      astronomicalObjects,
      location,
      horizon,
      referenceTime,
      bortleClass,
      { weather: referenceWeather, telescope, eyepiece, weatherAt },
    );
  }, [
    referenceTime,
    location,
    horizon,
    bortleClass,
    referenceWeather,
    telescope,
    eyepiece,
    weatherAt,
  ]);

  const laterPlan = useMemo(() => {
    if (!report) return [];

    return report.recommendations
      .map((recommendation) => ({
        recommendation,
        window: windows.get(recommendation.object.id) ?? null,
      }))
      .filter(
        (
          item,
        ): item is {
          recommendation: ObservingRecommendation;
          window: ObservingWindow;
        } =>
          item.window !== null &&
          !item.window.startsNow &&
          !item.recommendation.observable,
      )
      .sort(
        (left, right) =>
          left.window.start.getTime() - right.window.start.getTime() ||
          right.window.peakScore - left.window.peakScore,
      )
      .slice(0, 5);
  }, [report, windows]);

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

  const savedRecommendations = useMemo(() => {
    if (!report) return [];

    return savedTargets
      .map((target) =>
        report.recommendations.find(
          (recommendation) => recommendation.object.id === target.id,
        ),
      )
      .filter(
        (recommendation): recommendation is ObservingRecommendation =>
          recommendation !== undefined,
      );
  }, [report, savedTargets]);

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
            {referenceTime
              ? `${referenceIsNow ? "" : "Preview "}${referenceTime.toLocaleTimeString()}`
              : "Calculating..."}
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
          weather={referenceWeather}
          weatherLoading={weatherLoading}
          weatherIsForecast={referenceWeatherIsForecast}
          bortleClass={bortleClass}
        />
      )}

      {referenceTime && (
        <TimePreviewControl
          referenceTime={referenceTime}
          offsetMinutes={previewOffsetMinutes}
          maxMinutes={PREVIEW_MAX_MINUTES}
          stepMinutes={PREVIEW_STEP_MINUTES}
          onChange={setPreviewOffsetMinutes}
          onReset={() => setPreviewOffsetMinutes(0)}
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
            <h2 className="text-xl font-semibold">
              {referenceIsNow
                ? "Your sky right now"
                : `Your sky at ${referenceTime?.toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}`}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Select a highlighted target for its altitude, azimuth, and score.
            </p>
          </div>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {now ? `${favorableCount} favorably placed` : "Loading"}
          </p>
        </div>

        {referenceTime ? (
          <SkyMap
            targets={skyMapTargets}
            location={location}
            date={referenceTime}
          />
        ) : (
          <div className="rounded-xl border p-8 text-center text-sm text-gray-500">
            Calculating the current sky...
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-semibold">
            {referenceIsNow
              ? "Best targets right now"
              : `Best targets at ${referenceTime?.toLocaleTimeString(undefined, {
                  hour: "numeric",
                  minute: "2-digit",
                })}`}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Ranked by the combined suitability index. Expand a card to see the
            separate geometric, sky, light-pollution, Moon, and equipment
            factors.
          </p>
        </div>

        {!referenceTime ? (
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
                window={windows.get(recommendation.object.id)}
                referenceTime={referenceTime}
                referenceIsNow={referenceIsNow}
                saved={isSaved(recommendation.object.id)}
                onToggleSave={toggleSavedTarget}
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

      {referenceTime && savedRecommendations.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Saved targets</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Kept in this browser across sessions. Status and scores are
                recomputed for the selected time.
              </p>
            </div>
            <button
              type="button"
              onClick={clearSavedTargets}
              className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-3 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Clear all
            </button>
          </div>
          <div className="rounded-xl border border-gray-300 bg-white/40 px-3 sm:px-4 dark:border-gray-700 dark:bg-gray-900/30">
            {savedRecommendations.map((recommendation) => (
              <RecommendationRow
                key={recommendation.object.id}
                recommendation={recommendation}
                window={windows.get(recommendation.object.id)}
                referenceTime={referenceTime}
                referenceIsNow={referenceIsNow}
                onRemove={() => removeSavedTarget(recommendation.object.id)}
              />
            ))}
          </div>
        </section>
      )}

      {referenceTime && laterPlan.length > 0 && (
        <RecommendationSection
          title="Coming up in the next six hours"
          description="Not usable at the selected time, but this sweep finds a later window. Times are approximate: the Sun and Moon are recomputed every ten minutes, cloud cover follows the hourly forecast when available, and Bortle class is held constant."
          recommendations={laterPlan.map((item) => item.recommendation)}
          windows={windows}
          referenceTime={referenceTime}
          referenceIsNow={referenceIsNow}
          saveControls={saveControls}
        />
      )}

      {categories && referenceTime && (
        <div className="space-y-5">
          <RecommendationSection
            title="Best planetary and lunar targets"
            description="Solar-system targets ranked with the same suitability model."
            recommendations={categories.planetary}
            windows={windows}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
          />
          <RecommendationSection
            title="Best deep-sky targets"
            description="Galaxies, nebulae, and clusters; surface brightness matters more than integrated magnitude."
            recommendations={categories.deepSky}
            windows={windows}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
          />
          {telescope && (
            <RecommendationSection
              title={`Best for the ${telescope.name}`}
              description="Targets that also fit the estimated magnification and true field of the selected eyepiece."
              recommendations={categories.equipment}
              windows={windows}
              referenceTime={referenceTime}
              referenceIsNow={referenceIsNow}
              saveControls={saveControls}
            />
          )}
          <RecommendationSection
            title="Best position within six hours"
            description="Currently blocked or below the horizon, but their next transit clears your modeled horizon."
            recommendations={categories.upcoming}
            windows={windows}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
          />
          <RecommendationSection
            title="Blocked or poorly positioned"
            description="Not ordinary recommendations right now; useful for planning and understanding the limitation."
            recommendations={categories.blockedOrPoor}
            windows={windows}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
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
        {hourlyWeatherLastUpdated && (
          <p>
            Planning windows use the hourly Open-Meteo forecast retrieved{" "}
            {hourlyWeatherLastUpdated.toLocaleTimeString()}; hours beyond the
            forecast fall back to current conditions.
          </p>
        )}
        {hourlyWeatherError && (
          <p>
            The hourly forecast is unavailable, so planning windows hold the
            current cloud cover constant.
          </p>
        )}
        {!referenceIsNow && referenceTime && (
          <p>
            Previewing {referenceTime.toLocaleTimeString()}. Positions, the Sun,
            the Moon, and the planning sweep are recomputed for that time;{" "}
            {referenceWeatherIsForecast
              ? "weather comes from the hourly forecast for that hour."
              : "the hourly forecast does not cover that hour, so current conditions are held constant."}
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
