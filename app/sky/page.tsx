"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { CATALOG_STARS } from "@/data/stars";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useHourlyWeather } from "@/hooks/useHourlyWeather";
import { useSavedTargets } from "@/hooks/useSavedTargets";
import {
  evaluateObservingReport,
  type ObservingRecommendation,
} from "@/lib/recommendations";
import {
  getCatalogPositions,
  getPositionedCatalogObject,
} from "@/lib/catalogPositions";
import { getDeepSkyPosition } from "@/lib/astronomy";
import {
  buildCatalogTargets,
  buildStarTargets,
  starTargetId,
  STAR_TARGET_ID_PREFIX,
} from "@/lib/skyCatalogTargets";
import { buildSkyScene, type SkyScene } from "@/lib/skyScene";
import { buildHorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import {
  buildSkyTargetPath,
  describeSkyTargetPath,
} from "@/lib/skyTargetPath";
import { buildRecommendationCategories } from "@/lib/recommendationCategories";
import {
  buildObservingWindows,
  type ObservingWindow,
} from "@/lib/observingWindows";
import { createHourlyWeatherProvider } from "@/lib/hourlyWeather";
import SkyMap from "@/components/SkyMap";
import Sky3DLoader from "@/components/Sky3DLoader";
import PlanetPanel from "@/components/sky/PlanetPanel";
import SkyObjectFinder from "@/components/sky/SkyObjectFinder";
import ConditionsPanel from "@/components/recommendations/ConditionsPanel";
import {
  RecommendationCard,
  RecommendationRow,
} from "@/components/recommendations/RecommendationCard";
import TimePreviewControl from "@/components/recommendations/TimePreviewControl";
import TimeZoneNote from "@/components/TimeZoneNote";
import { updateUrl, useUrlSearch } from "@/lib/urlState";
import {
  shiftSkyTime,
  SKY_TIME_SHIFT_LIMIT_MINUTES,
  SKY_TIME_SHIFT_STEP_MINUTES,
} from "@/lib/skyTime";
import { PLANETS } from "@/lib/planetaryObservation";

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
        <p className="text-xs text-observatory-muted">
          {description}
        </p>
      </div>
      <div className="rounded-xl border border-observatory-line bg-observatory-900 px-3 sm:px-4">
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
  const skySearch = useUrlSearch();
  const skyParams = useMemo(() => new URLSearchParams(skySearch), [skySearch]);
  const viewMode: "2d" | "3d" =
    skyParams.get("view") === "3d" ? "3d" : "2d";
  const planetId = skyParams.get("planet");
  /** The selected target lives in the URL, so both views read the same one. */
  const targetParam = skyParams.get("target");

  const { toggle: toggleSavedTarget, isSaved } = useSavedTargets();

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
    () => (now ? shiftSkyTime(now, previewOffsetMinutes) : null),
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

  /**
   * One scene for both views. Catalog targets are positioned on the route, so
   * the 2D chart and the dome render the same stars, segments, and objects at
   * the same instant instead of each building its own.
   */
  const catalogTargets = useMemo(
    () =>
      referenceTime
        ? buildCatalogTargets({
            objects: astronomicalObjects,
            location,
            date: referenceTime,
            horizon,
          })
        : [],
    [referenceTime, location, horizon],
  );

  const scene = useMemo<SkyScene>(() => {
    if (!referenceTime) {
      return { stars: [], constellationSegments: [], targets: [] };
    }

    return buildSkyScene({
      location,
      date: referenceTime,
      targets: catalogTargets,
    });
  }, [referenceTime, location, catalogTargets]);

  /** Named stars as selectable entries; the chart and the dome share this list. */
  const starTargets = useMemo(
    () => buildStarTargets({ stars: scene.stars, horizon }),
    [scene.stars, horizon],
  );

  /** The measured obstruction boundary, sampled once by the horizon engine. */
  const horizonSilhouette = useMemo(
    () => buildHorizonSilhouette(horizon),
    [horizon],
  );

  /** Recommendation scores annotate the chart; they never reposition a target. */
  const chartScene = useMemo<SkyScene>(() => {
    if (!report) return scene;

    const scoreById = new Map(
      report.recommendations.map((item) => [item.object.id, item.score]),
    );

    return {
      ...scene,
      targets: scene.targets.map((target) => ({
        ...target,
        score: scoreById.get(target.id),
      })),
    };
  }, [scene, report]);

  /** Everything either view can select, for the chart's name search. */
  const finderTargets = useMemo(
    () => [...chartScene.targets, ...starTargets],
    [chartScene.targets, starTargets],
  );

  /** Resolves a `?target=` link, including objects that have already set. */
  const targetPosition = useMemo(() => {
    if (!referenceTime || !targetParam) return undefined;

    return getCatalogPositions(
      [...astronomicalObjects],
      location,
      referenceTime,
    ).find((object) => object.id === targetParam);
  }, [referenceTime, targetParam, location]);

  const targetIsVisible =
    !targetParam ||
    scene.targets.some((target) => target.id === targetParam) ||
    starTargets.some((target) => target.id === targetParam);

  /** A named-star deep link whose star has set has no target entry to show. */
  const missingTargetStar =
    targetParam?.startsWith(STAR_TARGET_ID_PREFIX) && !targetIsVisible
      ? CATALOG_STARS.find(
          (star) => starTargetId(star.name) === targetParam,
        )
      : undefined;

  /**
   * The selected target's next four hours, sampled by the same position
   * function that placed its marker. The chart and the dome draw it as a
   * dotted arc, so "can I still see it?" does not require moving the preview.
   */
  const selectedPath = useMemo(() => {
    if (!referenceTime || !targetParam || !targetIsVisible) return null;

    const star = CATALOG_STARS.find(
      (entry) => starTargetId(entry.name) === targetParam,
    );
    const object = star
      ? undefined
      : astronomicalObjects.find((entry) => entry.id === targetParam);

    if (!star && !object) return null;

    const positionAt = star
      ? (date: Date) =>
          getDeepSkyPosition(
            star.rightAscension,
            star.declination,
            location,
            date,
          )
      : (date: Date) =>
          getPositionedCatalogObject(object!, location, date)?.position ?? {
            altitude: Number.NaN,
            azimuth: Number.NaN,
          };

    return buildSkyTargetPath({ positionAt, date: referenceTime, horizon });
  }, [referenceTime, targetParam, targetIsVisible, location, horizon]);

  const pathDescription =
    selectedPath && referenceTime
      ? describeSkyTargetPath(selectedPath, referenceTime)
      : null;

  const favorableCount =
    report?.recommendations.filter(
      (recommendation) => recommendation.visibilityStatus === "favorable",
    ).length ?? 0;

  /** View, planet, and target selection stay in the URL so all are shareable. */
  const changeView = (mode: "2d" | "3d") => {
    updateUrl({ view: mode === "3d" ? "3d" : null });
  };

  const selectTarget = (id: string | null) => {
    updateUrl({ target: id });
  };

  const openPlanet = (id: string) => {
    updateUrl({ planet: id });
  };

  const closePlanet = () => {
    updateUrl({ planet: null });
  };

  /**
   * Switching to the dome from a planet sets the mode and the selection; the
   * dome applies a target that arrives while it is already mounted.
   */
  const openPlanetIn3D = (id: string) => {
    updateUrl({ view: "3d", target: id, planet: null });
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Sky
            </h1>
            <p className="text-xs text-observatory-muted">
              {now ? `${favorableCount} well placed` : "Calculating…"}
              {" · "}Bortle {bortleClass}
              {referenceTime && !referenceIsNow
                ? ` · preview ${referenceTime.toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}`
                : ""}
            </p>
          </div>

          <div
            role="group"
            aria-label="Sky view"
            className="flex rounded-lg border border-observatory-line bg-observatory-900 p-0.5"
          >
            {(["2d", "3d"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => changeView(mode)}
                aria-pressed={viewMode === mode}
                className={`min-h-10 rounded-md px-3 text-xs font-medium ${
                  viewMode === mode
                    ? "bg-observatory-950 text-observatory-gold"
                    : "text-observatory-muted hover:text-observatory-text"
                }`}
              >
                {mode === "2d" ? "2D chart" : "3D dome"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <Link
            href="/settings#location"
            className="inline-flex min-h-9 items-center rounded-full border border-observatory-line px-2.5 text-observatory-muted hover:text-observatory-text"
          >
            {location.latitude.toFixed(2)}°, {location.longitude.toFixed(2)}°
          </Link>
          <Link
            href="/settings#equipment"
            className="inline-flex min-h-9 items-center rounded-full border border-observatory-line px-2.5 text-observatory-muted hover:text-observatory-text"
          >
            {telescope
              ? `${telescope.name}${eyepiece ? ` · ${eyepiece.name}` : ""}`
              : "Naked eye"}
          </Link>
          <Link
            href="/journal"
            className="inline-flex min-h-9 items-center rounded-full border border-observatory-line px-2.5 text-observatory-muted hover:text-observatory-text"
          >
            Saved
          </Link>
        </div>
      </header>

      <TimeZoneNote />

      {weatherError && (
        <p className="rounded-lg border border-amber-500/40 p-2.5 text-xs text-amber-300">
          Weather unavailable — the astronomical model still runs.
        </p>
      )}

      {referenceTime && targetParam && !targetIsVisible && (
        <p
          role="status"
          className="rounded-lg border border-observatory-line bg-observatory-900 px-3 py-2 text-xs text-observatory-muted"
        >
          {targetPosition ? (
            <>
              <span className="font-medium text-observatory-text">
                {targetPosition.name}
              </span>{" "}
              is below the horizon at the preview time (
              {targetPosition.position.altitude.toFixed(0)}°), so nothing is
              drawn for it. Move the preview time, or{" "}
              <Link
                href={`/objects/${targetPosition.id}`}
                className="font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
              >
                see its next window
              </Link>
              .
            </>
          ) : missingTargetStar ? (
            <>
              <span className="font-medium text-observatory-text">
                {missingTargetStar.name}
              </span>{" "}
              is below the horizon at the preview time, so nothing is drawn
              for it. Move the preview time to see it.
            </>
          ) : (
            <>No catalog object matches “{targetParam}”.</>
          )}
        </p>
      )}

      {viewMode === "2d" ? (
        <section className="space-y-2" aria-label="Sky chart">
          {referenceTime ? (
            <SkyMap
              scene={chartScene}
              starTargets={starTargets}
              horizonSilhouette={horizonSilhouette}
              targetPath={selectedPath}
              pathDescription={pathDescription}
              selectedId={targetParam}
              onSelect={selectTarget}
              onOpenIn3D={(id) => updateUrl({ view: "3d", target: id })}
              onOpenPlanet={openPlanet}
            />
          ) : (
            <div className="flex h-80 items-center justify-center rounded-xl border border-observatory-line text-sm text-observatory-muted">
              Calculating the current sky…
            </div>
          )}
          {referenceTime && (
            <SkyObjectFinder targets={finderTargets} onFocus={selectTarget} />
          )}
        </section>
      ) : referenceTime ? (
        <Sky3DLoader
          previewTime={referenceTime}
          stars={scene.stars}
          constellationSegments={scene.constellationSegments}
          targets={scene.targets}
          starTargets={starTargets}
          horizonSilhouette={horizonSilhouette}
          targetPath={selectedPath}
          pathDescription={pathDescription}
          selectedTargetId={targetParam}
          onSelectTarget={selectTarget}
          onOpenPlanet={openPlanet}
        />
      ) : (
        <div className="flex h-80 items-center justify-center rounded-xl border border-observatory-line text-sm text-observatory-muted">
          Calculating the current sky…
        </div>
      )}

      {referenceTime && (
        <TimePreviewControl
          referenceTime={referenceTime}
          offsetMinutes={previewOffsetMinutes}
          minMinutes={-SKY_TIME_SHIFT_LIMIT_MINUTES}
          maxMinutes={SKY_TIME_SHIFT_LIMIT_MINUTES}
          stepMinutes={SKY_TIME_SHIFT_STEP_MINUTES}
          onChange={setPreviewOffsetMinutes}
          onReset={() => setPreviewOffsetMinutes(0)}
        />
      )}

      <section aria-label="Planets" className="space-y-2">
        <h2 className="text-sm font-semibold">Planets</h2>
        <div className="flex flex-wrap gap-1.5">
          {PLANETS.map((planet) => (
            <button
              key={planet.id}
              type="button"
              onClick={() => openPlanet(planet.id)}
              className="min-h-10 rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            >
              {planet.name}
            </button>
          ))}
        </div>
      </section>

      {report && (
        <details className="group rounded-xl border border-observatory-line bg-observatory-900/60 px-3">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 text-xs [&::-webkit-details-marker]:hidden">
            <span className="font-medium">Conditions</span>
            <span className="text-observatory-muted">
              {report.conditions.sun.label}
              {referenceWeather
                ? ` · ${referenceWeather.cloudCover.toFixed(0)}% cloud`
                : ""}
            </span>
            <DisclosureChevron />
          </summary>
          <div className="pb-2">
            <ConditionsPanel
              conditions={report.conditions}
              weather={referenceWeather}
              weatherLoading={weatherLoading}
              weatherIsForecast={referenceWeatherIsForecast}
              bortleClass={bortleClass}
            />
          </div>
        </details>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {referenceIsNow
            ? "Best right now"
            : `Best at ${referenceTime?.toLocaleTimeString(undefined, {
                hour: "numeric",
                minute: "2-digit",
              })}`}
        </h2>

        {!referenceTime ? (
          <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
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
          <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
            No targets are favorably placed under the current model. Check the
            upcoming-transit and blocked sections below.
          </p>
        )}
      </section>

      <details className="group rounded-xl border border-observatory-line bg-observatory-900/60 px-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          More targets, planning, and blocked objects
          <DisclosureChevron />
        </summary>

        <div className="space-y-4 pt-2">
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
            description="Not recommended now; useful for planning."
            recommendations={categories.blockedOrPoor}
            windows={windows}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
          />
        </div>
      )}
        </div>
      </details>

      <details className="group border-t border-observatory-line pt-2 text-xs text-observatory-muted">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
          Model notes
          <DisclosureChevron />
        </summary>
        <div className="space-y-1">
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
        </div>
      </details>

      {planetId && (
        <>
          <button
            type="button"
            aria-label="Close planet details"
            onClick={closePlanet}
            className="fixed inset-0 z-[55] cursor-default bg-black/60"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Planet details"
            onKeyDown={(event) => {
              if (event.key === "Escape") closePlanet();
            }}
            className="fixed inset-x-0 bottom-0 z-[60] max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-observatory-line bg-observatory-900 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[28rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border"
          >
            <PlanetPanel
              planetId={planetId}
              onSelectPlanet={openPlanet}
              onOpenIn3D={openPlanetIn3D}
              onClose={closePlanet}
            />
          </div>
        </>
      )}
    </main>
  );
}
