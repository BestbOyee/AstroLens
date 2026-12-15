"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { STAR_CATALOG } from "@/lib/starCatalog";
import { getStarPosition } from "@/lib/starField";
import { getEyepiece, getTelescope } from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { useCurrentWeather } from "@/hooks/useCurrentWeather";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useHourlyWeather } from "@/hooks/useHourlyWeather";
import { selectObservingGear } from "@/lib/equipmentGear";
import { getNakedEyeLimitForBortle } from "@/lib/optics";
import { useNow } from "@/hooks/useNow";
import { useSavedTargets } from "@/hooks/useSavedTargets";
import {
  evaluateObservingReport,
  type ObservingRecommendation,
} from "@/lib/recommendations";
import { getPositionedCatalogObject } from "@/lib/catalogPositions";
import {
  buildCatalogTargets,
  buildStarTargets,
  starTargetId,
} from "@/lib/skyCatalogTargets";
import { buildSkyScene, type SkyScene } from "@/lib/skyScene";
import { buildHorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import {
  buildSkyTargetPath,
  describeSkyTargetPath,
} from "@/lib/skyTargetPath";
import {
  buildRecommendationCategories,
  filterRecommendations,
  RECOMMENDATION_FILTERS,
  type RecommendationFilter,
} from "@/lib/recommendationCategories";
import {
  assessLocalHorizon,
  findObjectObstructionCrossings,
  summarizeHorizonCoverage,
  type ObstructionCrossings,
} from "@/lib/horizonVisibility";
import {
  buildObservingWindows,
  type ObservingWindow,
} from "@/lib/observingWindows";
import { createHourlyWeatherProvider } from "@/lib/hourlyWeather";
import Sky3DLoader from "@/components/Sky3DLoader";
import PlanetPanel from "@/components/sky/PlanetPanel";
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
  crossings,
  referenceTime,
  referenceIsNow,
  saveControls,
}: {
  title: string;
  description: string;
  recommendations: ObservingRecommendation[];
  windows: Map<string, ObservingWindow | null>;
  crossings?: ReadonlyMap<string, ObstructionCrossings>;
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
            crossings={crossings?.get(recommendation.object.id) ?? null}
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
  // The clock is an external store rather than state set from an effect, so
  // the server render stays deterministic and the client re-renders once.
  const nowMs = useNow();
  // The report and six-hour sweep are expensive; keep their previous
  // once-a-minute cadence even though the shared clock ticks every 30 s.
  const clockMs = Math.floor(nowMs / 60_000) * 60_000;
  const [previewOffsetMinutes, setPreviewOffsetMinutes] = useState(0);
  const [filter, setFilter] = useState<RecommendationFilter>("best");
  const skySearch = useUrlSearch();
  const skyParams = useMemo(() => new URLSearchParams(skySearch), [skySearch]);
  const planetId = skyParams.get("planet");
  /** A sheet opens only for a planet this list knows; the Moon and the Sun do not. */
  const openPlanetId =
    planetId && PLANETS.some((planet) => planet.id === planetId)
      ? planetId
      : null;
  /** Selection lives in the URL so links can open the dome on a target. */
  const targetParam = skyParams.get("target");

  // Old share links carried ?view=2d|3d. The planetarium is the only sky view
  // now; drop the obsolete parameter instead of leaving it in the address bar.
  useEffect(() => {
    if (skyParams.has("view")) updateUrl({ view: null });
  }, [skyParams]);

  // An unknown `?planet=` value gets no sheet, so drop it from the address bar
  // instead of leaving a link that looks like it should open something.
  useEffect(() => {
    if (planetId !== null && !openPlanetId) updateUrl({ planet: null });
  }, [planetId, openPlanetId]);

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
    () =>
      clockMs
        ? shiftSkyTime(new Date(clockMs), previewOffsetMinutes)
        : null,
    [clockMs, previewOffsetMinutes],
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

  // The active saved setup, when there is one, drives the equipment factor and
  // the dome's field indicator. Without it the representative profiles stand in.
  const { collection: equipmentCollection } = useEquipmentCollection();
  const gear = useMemo(
    () =>
      selectObservingGear(equipmentCollection, {
        nakedEyeLimitingMagnitude: getNakedEyeLimitForBortle(bortleClass),
        eyePupilMm: equipmentCollection.eyePupilMm ?? null,
      }),
    [equipmentCollection, bortleClass],
  );

  const report = useMemo(() => {
    if (!referenceTime) return null;

    return evaluateObservingReport(
      astronomicalObjects,
      location,
      horizon,
      referenceTime,
      bortleClass,
      { weather: referenceWeather, telescope, eyepiece, gear },
    );
  }, [
    referenceTime,
    location,
    horizon,
    bortleClass,
    referenceWeather,
    telescope,
    eyepiece,
    gear,
  ]);

  const categories = useMemo(
    () =>
      report
        ? buildRecommendationCategories(report.recommendations, 4)
        : null,
    [report],
  );

  /** Coverage of the stored profile, from the same sampler the engine uses. */
  const horizonCoverage = useMemo(
    () => summarizeHorizonCoverage(horizon),
    [horizon],
  );

  const windows = useMemo(() => {
    if (!referenceTime) return new Map<string, ObservingWindow | null>();

    return buildObservingWindows(
      astronomicalObjects,
      location,
      horizon,
      referenceTime,
      bortleClass,
      { weather: referenceWeather, telescope, eyepiece, gear, weatherAt },
    );
  }, [
    referenceTime,
    location,
    horizon,
    bortleClass,
    referenceWeather,
    telescope,
    eyepiece,
    gear,
    weatherAt,
  ]);

  /**
   * Sampled local-obstruction crossings for targets that are not observable
   * now. Only these need a "when does it clear?" answer, so the sweep stays
   * small; the times are geometric samples, not a second score.
   */
  const crossings = useMemo(() => {
    const result = new Map<string, ObstructionCrossings>();
    if (!report || !referenceTime) return result;

    const candidates = report.recommendations
      .filter(
        (recommendation) =>
          recommendation.safetyWarning === null &&
          (recommendation.visibilityStatus === "blocked" ||
            recommendation.visibilityStatus === "below-horizon"),
      )
      .sort(
        (left, right) =>
          (left.transit?.minutesAway ?? Number.POSITIVE_INFINITY) -
          (right.transit?.minutesAway ?? Number.POSITIVE_INFINITY),
      )
      .slice(0, 24);

    for (const recommendation of candidates) {
      result.set(
        recommendation.object.id,
        findObjectObstructionCrossings(
          recommendation.object,
          location,
          horizon,
          referenceTime,
        ),
      );
    }

    return result;
  }, [report, referenceTime, location, horizon]);

  const filtered = useMemo(
    () =>
      report
        ? filterRecommendations(report.recommendations, filter, { windows })
        : [],
    [report, filter, windows],
  );

  const filterCounts = useMemo(() => {
    const counts = {} as Record<RecommendationFilter, number>;
    if (!report) return counts;

    for (const { id } of RECOMMENDATION_FILTERS) {
      counts[id] = filterRecommendations(report.recommendations, id, {
        windows,
      }).length;
    }

    return counts;
  }, [report, windows]);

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
   * Catalog targets are positioned here, not in the renderer, so the dome
   * draws exactly the objects the route selected at this instant.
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

  /** Named stars as selectable entries for the finder and details card. */
  const starTargets = useMemo(
    () => buildStarTargets({ stars: scene.stars, horizon }),
    [scene.stars, horizon],
  );

  /** The measured obstruction boundary, sampled once by the horizon engine. */
  const horizonSilhouette = useMemo(
    () => buildHorizonSilhouette(horizon),
    [horizon],
  );

  /** Recommendation scores annotate the selected target; they never move it. */
  const scoredScene = useMemo<SkyScene>(() => {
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

  const targetIsVisible =
    !targetParam ||
    scene.targets.some((target) => target.id === targetParam) ||
    starTargets.some((target) => target.id === targetParam);

  /**
   * The selected target's local horizon, from the same helper the report
   * used. The dome card shows this instead of recomputing obstruction logic.
   */
  const selectedHorizon = useMemo(() => {
    if (!referenceTime || !targetParam) return null;

    const target =
      scoredScene.targets.find((entry) => entry.id === targetParam) ??
      starTargets.find((entry) => entry.id === targetParam);
    if (!target) return null;

    return assessLocalHorizon(target.azimuth, target.altitude, horizon);
  }, [referenceTime, targetParam, scoredScene, starTargets, horizon]);

  const selectedCrossings = useMemo(() => {
    if (!referenceTime || !targetParam || !selectedHorizon) return null;
    if (
      selectedHorizon.state !== "blocked" &&
      selectedHorizon.state !== "below-mathematical-horizon"
    ) {
      return null;
    }

    const cached = crossings.get(targetParam);
    if (cached) return cached;

    const object = astronomicalObjects.find(
      (entry) => entry.id === targetParam,
    );
    if (!object) return null;

    return findObjectObstructionCrossings(
      object,
      location,
      horizon,
      referenceTime,
    );
  }, [
    referenceTime,
    targetParam,
    selectedHorizon,
    crossings,
    location,
    horizon,
  ]);

  /**
   * The selected target's next four hours, sampled by the same position
   * function that placed its marker. The dome draws it as a dotted arc, so
   * "can I still see it?" does not require moving the preview.
   */
  const selectedPath = useMemo(() => {
    if (!referenceTime || !targetParam || !targetIsVisible) return null;

    const star = STAR_CATALOG.find(
      (entry) => starTargetId(entry.name) === targetParam,
    );
    const object = star
      ? undefined
      : astronomicalObjects.find((entry) => entry.id === targetParam);

    if (!star && !object) return null;

    const positionAt = star
      ? (date: Date) => getStarPosition(star, location, date)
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

  /** Planet and target selection stay in the URL so all are shareable. */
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
   * Opening a planet in the dome sets the selection; the dome applies a target
   * that arrives while it is already mounted.
   */
  const openPlanetIn3D = (id: string) => {
    updateUrl({ target: id, planet: null });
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
              {nowMs ? `${favorableCount} well placed` : "Calculating…"}
              {" · "}Bortle {bortleClass}
              {referenceTime && !referenceIsNow
                ? ` · preview ${referenceTime.toLocaleTimeString(undefined, {
                    hour: "numeric",
                    minute: "2-digit",
                  })}`
                : ""}
            </p>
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
          No catalog object or star matches “{targetParam}”.
        </p>
      )}

      {referenceTime ? (
        <Sky3DLoader
          previewTime={referenceTime}
          stars={scene.stars}
          constellationSegments={scene.constellationSegments}
          targets={scoredScene.targets}
          starTargets={starTargets}
          horizonSilhouette={horizonSilhouette}
          targetPath={selectedPath}
          pathDescription={pathDescription}
          selectedTargetId={targetParam}
          onSelectTarget={selectTarget}
          onOpenPlanet={openPlanet}
          gear={gear}
          horizonCoverage={horizonCoverage}
          selectedHorizon={selectedHorizon}
          selectedCrossings={selectedCrossings}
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
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">
            {referenceIsNow
              ? "Recommendations"
              : `Recommendations at ${referenceTime?.toLocaleTimeString(
                  undefined,
                  { hour: "numeric", minute: "2-digit" },
                )}`}
          </h2>
          <Link
            href="/settings#horizon"
            className="inline-flex min-h-9 items-center text-xs font-medium text-observatory-gold underline underline-offset-2"
          >
            {horizonCoverage.level === "surveyed"
              ? "Review horizon profile"
              : "Measure your horizon"}
          </Link>
        </div>

        <p className="text-xs leading-5 text-observatory-muted">
          {horizonCoverage.summary}
        </p>

        <div
          role="group"
          aria-label="Filter recommendations"
          className="flex flex-wrap gap-1.5"
        >
          {RECOMMENDATION_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`min-h-11 rounded-full border px-3 text-xs font-medium ${
                filter === id
                  ? "border-observatory-gold/60 bg-observatory-gold/10 text-observatory-gold"
                  : "border-observatory-line text-observatory-muted hover:text-observatory-text"
              }`}
            >
              {label}
              {report ? ` (${filterCounts[id] ?? 0})` : ""}
            </button>
          ))}
        </div>

        {!referenceTime ? (
          <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
            Calculating recommendations...
          </p>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-observatory-line p-5 text-sm text-observatory-muted">
            {filter === "blocked"
              ? "No catalog targets are blocked by your stored horizon right now."
              : filter === "soon"
                ? "No target becomes usable in the next six hours under the current model."
                : "No targets match this filter under the current model."}
          </p>
        ) : filter === "best" ? (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filtered.slice(0, 4).map((recommendation, index) => (
              <RecommendationCard
                key={recommendation.object.id}
                recommendation={recommendation}
                rank={index + 1}
                window={windows.get(recommendation.object.id)}
                crossings={crossings.get(recommendation.object.id) ?? null}
                referenceTime={referenceTime}
                referenceIsNow={referenceIsNow}
                saved={isSaved(recommendation.object.id)}
                onToggleSave={toggleSavedTarget}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-observatory-line bg-observatory-900 px-3 sm:px-4">
            {filtered.map((recommendation) => (
              <RecommendationRow
                key={recommendation.object.id}
                recommendation={recommendation}
                window={windows.get(recommendation.object.id)}
                crossings={crossings.get(recommendation.object.id) ?? null}
                referenceTime={referenceTime}
                referenceIsNow={referenceIsNow}
                saved={isSaved(recommendation.object.id)}
                onToggleSave={toggleSavedTarget}
              />
            ))}
          </div>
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
          crossings={crossings}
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
            crossings={crossings}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
          />
          <RecommendationSection
            title="Best deep-sky targets"
            description="Galaxies, nebulae, and clusters; surface brightness matters more than integrated magnitude."
            recommendations={categories.deepSky}
            windows={windows}
            crossings={crossings}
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
              crossings={crossings}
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
            crossings={crossings}
            referenceTime={referenceTime}
            referenceIsNow={referenceIsNow}
            saveControls={saveControls}
          />
          <RecommendationSection
            title="Blocked or poorly positioned"
            description="Not recommended now; useful for planning."
            recommendations={categories.blockedOrPoor}
            windows={windows}
            crossings={crossings}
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

      {openPlanetId && (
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
              planetId={openPlanetId}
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
