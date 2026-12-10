"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { CATALOG_STARS, CONSTELLATIONS } from "@/data/stars";
import { useObservatory } from "@/context/ObservatoryContext";
import {
  buildCatalogTargets,
  buildStarTargets,
} from "@/lib/skyCatalogTargets";
import { buildConstellationLabels } from "@/lib/constellationLabels";
import { buildHorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import {
  clampSkyTimeShift,
  formatSkyTimeShift,
  shiftSkyTime,
  SKY_TIME_SHIFT_LIMIT_MINUTES,
  SKY_TIME_SHIFT_STEP_MINUTES,
} from "@/lib/skyTime";
import {
  clampViewPitch,
  compassLabel,
  normalizeAzimuth,
} from "@/lib/skyCoordinates";
import { focusViewOnTarget } from "@/lib/skyObjectSearch";
import { buildSkyScene } from "@/lib/skyScene";
import {
  getNextPlanetaryEvent,
  type PlanetaryEventSummary,
} from "@/lib/planetaryObservation";

import SkyObjectFinder from "@/components/sky/SkyObjectFinder";
import SkyScene3D from "@/components/sky/SkyScene3D";

const MIN_FOV = 35;
const MAX_FOV = 95;
const DEFAULT_FOV = 75;
const LOOK_SENSITIVITY = 0.16;

function clampFov(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FOV;
  return Math.max(MIN_FOV, Math.min(MAX_FOV, value));
}

function pointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * The canvas renders on demand, so a new scene date needs an explicit frame;
 * otherwise the legend could update while the dome kept the previous sky.
 */
function SceneInvalidator({ previewTime }: { previewTime: Date }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    invalidate();
  }, [invalidate, previewTime]);

  return null;
}

/**
 * A camera-at-the-centre sky dome. Drag looks around, pinch or scroll changes
 * the field of view, and nothing rotates on its own.
 */
export default function SkyView3D({
  onOpenPlanet,
}: {
  /** Opens the planet sheet on the Sky route; the 3D card cannot own it. */
  onOpenPlanet?: (id: string) => void;
} = {}) {
  const { location, horizon } = useObservatory();

  const [fov, setFov] = useState(DEFAULT_FOV);
  const [now, setNow] = useState(() => new Date());
  const [timeShiftMinutes, setTimeShiftMinutes] = useState(0);
  const [showGrid, setShowGrid] = useState(false);
  const [showStarNames, setShowStarNames] = useState(false);
  const [showConstellationNames, setShowConstellationNames] =
    useState(false);
  const [deepLinkTargetId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;

    return new URLSearchParams(window.location.search).get("target");
  });

  const surfaceRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const lastDragRef = useRef<{ x: number; y: number } | null>(null);
  const pinchRef = useRef<{ distance: number; fov: number } | null>(null);
  const dragTravelRef = useRef(0);
  const pointerCapturedRef = useRef(false);
  const fovRef = useRef(fov);

  useEffect(() => {
    fovRef.current = fov;
  }, [fov]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);

    return () => window.clearInterval(timer);
  }, []);

  const previewTime = useMemo(
    () => shiftSkyTime(now, timeShiftMinutes),
    [now, timeShiftMinutes],
  );

  const previewTimeLabel = useMemo(
    () =>
      previewTime.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
    [previewTime],
  );

  const targets = useMemo(
    () =>
      buildCatalogTargets({
        objects: astronomicalObjects,
        location,
        date: previewTime,
        horizon,
      }),
    [location, previewTime, horizon],
  );

  const scene = useMemo(
    () =>
      buildSkyScene({
        location,
        date: previewTime,
        stars: CATALOG_STARS,
        constellations: CONSTELLATIONS,
        targets,
      }),
    [location, previewTime, targets],
  );

  const starTargets = useMemo(
    () => buildStarTargets({ stars: scene.stars, horizon }),
    [scene.stars, horizon],
  );

  const selectableTargets = useMemo(
    () => [...scene.targets, ...starTargets],
    [scene.targets, starTargets],
  );

  // A recommendation card hands off directly to the matching 3D target. The
  // URL is read once, so the initial camera and card do not need a state sync
  // effect after the scene has been positioned.
  const initialTarget = deepLinkTargetId
    ? selectableTargets.find((target) => target.id === deepLinkTargetId)
    : undefined;
  const [view, setView] = useState(() =>
    initialTarget
      ? focusViewOnTarget(initialTarget)
      : { yaw: 0, pitch: 14 },
  );
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(
    () => initialTarget?.id ?? null,
  );
  const [nextPlanetEvent, setNextPlanetEvent] =
    useState<PlanetaryEventSummary | null>(() =>
      initialTarget?.phaseFraction !== undefined
        ? getNextPlanetaryEvent(initialTarget.id, new Date())
        : null,
    );

  const blockedCount = scene.targets.filter(
    (target) => target.blocked,
  ).length;

  const selectedTarget = selectedTargetId
    ? selectableTargets.find((target) => target.id === selectedTargetId)
    : undefined;
  const selectedObject = selectedTarget
    ? astronomicalObjects.find((object) => object.id === selectedTarget.id)
    : undefined;
  const selectedMagnitude =
    selectedTarget?.magnitude ?? selectedObject?.magnitude;

  const selectedPlanetId =
    selectedTarget?.phaseFraction !== undefined ? selectedTarget.id : null;

  const constellationLabels = useMemo(
    () => buildConstellationLabels(CONSTELLATIONS, scene.stars),
    [scene.stars],
  );

  const horizonSilhouette = useMemo(
    () => buildHorizonSilhouette(horizon),
    [horizon],
  );

  const horizonSources = new Set(
    horizonSilhouette.samples.map((sample) => sample.source),
  );

  useEffect(() => {
    const node = surfaceRef.current;
    if (!node) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      setFov((current) => clampFov(current + event.deltaY * 0.05));
    };

    node.addEventListener("wheel", handleWheel, { passive: false });

    return () => node.removeEventListener("wheel", handleWheel);
  }, []);

  const handlePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    dragTravelRef.current = 0;
    pointerCapturedRef.current = false;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      lastDragRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const [first, second] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        distance: pointerDistance(first, second),
        fov: fovRef.current,
      };
      lastDragRef.current = null;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerCapturedRef.current = true;
    }
  };

  const handlePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!pointersRef.current.has(event.pointerId)) return;

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size >= 2) {
      const [first, second] = Array.from(pointersRef.current.values());
      const distance = pointerDistance(first, second);

      if (pinchRef.current && distance > 0) {
        setFov(
          clampFov(
            (pinchRef.current.fov * pinchRef.current.distance) / distance,
          ),
        );
      }
      return;
    }

    if (!lastDragRef.current) return;

    const deltaX = event.clientX - lastDragRef.current.x;
    const deltaY = event.clientY - lastDragRef.current.y;
    dragTravelRef.current += Math.hypot(deltaX, deltaY);

    // Capture only after the gesture becomes a drag. A plain tap must reach
    // the target sprites so it can open details instead of starting a look.
    if (
      dragTravelRef.current > 6 &&
      !pointerCapturedRef.current
    ) {
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerCapturedRef.current = true;
    }

    lastDragRef.current = { x: event.clientX, y: event.clientY };

    const sensitivity =
      LOOK_SENSITIVITY * (fovRef.current / DEFAULT_FOV);

    setView((current) => ({
      yaw: normalizeAzimuth(current.yaw + deltaX * sensitivity),
      pitch: clampViewPitch(current.pitch - deltaY * sensitivity),
    }));
  };

  // There is deliberately no onLostPointerCapture handler: a touch pointer
  // starts with implicit capture on the canvas, and moving capture to this
  // element at the drag threshold fires lostpointercapture. Treating that as
  // a pointer-up ended every touch drag after its first move.
  /** Arrow keys look around, +/− zoom, so the dome is usable without a mouse. */
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 3;

    switch (event.key) {
      case "ArrowLeft":
        setView((current) => ({
          ...current,
          yaw: normalizeAzimuth(current.yaw - step),
        }));
        break;
      case "ArrowRight":
        setView((current) => ({
          ...current,
          yaw: normalizeAzimuth(current.yaw + step),
        }));
        break;
      case "ArrowUp":
        setView((current) => ({
          ...current,
          pitch: clampViewPitch(current.pitch + step),
        }));
        break;
      case "ArrowDown":
        setView((current) => ({
          ...current,
          pitch: clampViewPitch(current.pitch - step),
        }));
        break;
      case "+":
      case "=":
        setFov((current) => clampFov(current - 5));
        break;
      case "-":
      case "_":
        setFov((current) => clampFov(current + 5));
        break;
      default:
        return;
    }

    event.preventDefault();
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      lastDragRef.current = { ...remaining };
    } else {
      lastDragRef.current = null;
    }
  };

  const faceNorth = () => setView({ yaw: 0, pitch: 0 });
  const lookUp = () =>
    setView((current) => ({ ...current, pitch: 82 }));

  const rememberPlanetEvent = (id: string) => {
    const target = selectableTargets.find((entry) => entry.id === id);

    setNextPlanetEvent(
      target && target.phaseFraction !== undefined
        ? getNextPlanetaryEvent(id, new Date())
        : null,
    );
  };

  const selectTarget = (id: string) => {
    if (dragTravelRef.current > 6) return;
    rememberPlanetEvent(id);
    setSelectedTargetId(id);
  };

  /**
   * A star is only selectable when the marker is actually visible; a star
   * hidden by the measured silhouette stays drawn for context but cannot be
   * picked through the obstruction.
   */
  const selectStar = (name: string) => {
    if (dragTravelRef.current > 6) return;

    const target = starTargets.find((entry) => entry.name === name);
    if (!target || target.blocked) return;

    setNextPlanetEvent(null);
    setSelectedTargetId(target.id);
  };

  /** Points the dome at an object or named star and opens its details card. */
  const focusTarget = (id: string) => {
    const target = selectableTargets.find((entry) => entry.id === id);
    if (!target) return;

    setView(focusViewOnTarget(target));
    rememberPlanetEvent(id);
    setSelectedTargetId(id);
  };

  return (
    <section className="space-y-3">
      <div
        ref={surfaceRef}
        role="application"
        aria-label="Interactive 3D sky dome with catalog stars, constellation lines, catalog objects, and a measured horizon silhouette. Objects clear of your measured horizon are marked in green; blocked objects are marked in muted red. Marker symbols distinguish object types. Tap a catalog object or named star to show its details over the dome. Named catalog stars can also be found below the dome. Drag to look around, or pinch or scroll to zoom. Layer toggles, an object finder, camera controls, and time controls are below the dome."
        className="relative h-[min(60vh,44rem)] min-h-80 w-full touch-none select-none overflow-hidden rounded-xl border border-observatory-line/80 bg-observatory-950 text-observatory-text max-[359px]:h-80 sm:h-[min(68vh,44rem)]"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
          }}
          camera={{
            fov,
            near: 0.1,
            far: 500,
            position: [0, 0, 0],
          }}
          onCreated={({ gl }) => {
            gl.setClearColor("#080d19");
          }}
        >
          <SceneInvalidator previewTime={previewTime} />

          <SkyScene3D
            yaw={view.yaw}
            pitch={view.pitch}
            fov={fov}
            stars={scene.stars}
            constellationSegments={scene.constellationSegments}
            targets={scene.targets}
            horizonSilhouette={horizonSilhouette}
            constellationLabels={constellationLabels}
            showGrid={showGrid}
            showStarNames={showStarNames}
            showConstellationNames={showConstellationNames}
            selectedTargetId={selectedTargetId}
            onSelectTarget={selectTarget}
            onSelectStar={selectStar}
          />
        </Canvas>

        {selectedTarget && (
          <div
            role="region"
            aria-live="polite"
            aria-label={`${selectedTarget.name} details`}
            onPointerDown={(event) => event.stopPropagation()}
            className="absolute inset-x-2 bottom-2 z-10 rounded-lg border border-observatory-line bg-observatory-950/95 p-3 text-observatory-text shadow-xl backdrop-blur-sm sm:bottom-3 sm:left-3 sm:right-auto sm:w-80"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-observatory-muted">
                  {selectedTarget.type}
                  {selectedMagnitude !== undefined &&
                    ` · V ${selectedMagnitude.toFixed(1)}`}
                  {selectedTarget.phaseName && ` · ${selectedTarget.phaseName}`}
                </p>
                <h2 className="mt-0.5 truncate text-base font-semibold">
                  {selectedTarget.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTargetId(null);
                  setNextPlanetEvent(null);
                }}
                aria-label="Close object details"
                className="-mr-1 -mt-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-xl text-observatory-muted hover:bg-observatory-900 hover:text-observatory-text"
              >
                ×
              </button>
            </div>

            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-observatory-muted">Altitude</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {selectedTarget.altitude.toFixed(1)}°
                </dd>
              </div>
              <div>
                <dt className="text-observatory-muted">Azimuth</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {selectedTarget.azimuth.toFixed(1)}°
                </dd>
              </div>
              <div>
                <dt className="text-observatory-muted">Status</dt>
                <dd
                  className={`mt-0.5 font-medium ${
                    selectedTarget.blocked
                      ? "text-observatory-blocked"
                      : "text-observatory-clear"
                  }`}
                >
                  {selectedTarget.blocked ? "Blocked" : "Clear"}
                </dd>
              </div>
            </dl>

            {selectedTarget.phaseFraction !== undefined && (
              <>
                <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-observatory-line/60 pt-2 text-xs">
                  <div>
                    <dt className="text-observatory-muted">Illuminated</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {(selectedTarget.phaseFraction * 100).toFixed(0)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-observatory-muted">Angular size</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {selectedTarget.angularDiameterArcsec?.toFixed(1)}″
                    </dd>
                  </div>
                </dl>

                {nextPlanetEvent && (
                  <p className="mt-1 text-[11px] text-observatory-muted">
                    Next: {nextPlanetEvent.title} ·{" "}
                    {nextPlanetEvent.time.toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                )}

                <p className="mt-1 text-[10px] leading-4 text-observatory-muted">
                  Disc size is exaggerated so the phase is visible on the whole
                  sky; the illuminated fraction is current.
                </p>
              </>
            )}

            {selectedObject?.description && (
              <p className="mt-2 line-clamp-2 text-xs leading-5 text-observatory-muted max-[359px]:hidden">
                {selectedObject.description}
              </p>
            )}

            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[11px] text-observatory-muted">
                {selectedTarget.blocked
                  ? "Below your measured horizon"
                  : "Above your measured horizon"}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => focusTarget(selectedTarget.id)}
                  className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-2.5 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
                >
                  Center
                </button>
                {selectedTarget.phaseFraction !== undefined && onOpenPlanet && (
                  <button
                    type="button"
                    onClick={() => onOpenPlanet(selectedTarget.id)}
                    className="inline-flex min-h-11 items-center text-xs font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
                  >
                    Planetary view
                  </button>
                )}
                {selectedObject && !selectedPlanetId && (
                  <Link
                    href={`/objects/${selectedObject.id}`}
                    className="inline-flex min-h-11 items-center text-xs font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
                  >
                    Full details
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
          <div className="inline-block rounded-lg border border-observatory-line/80 bg-observatory-950/90 px-2.5 py-2 backdrop-blur-sm sm:px-3">
            <div className="flex items-center gap-2">
              <span className="h-px w-4 bg-observatory-gold/80" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-observatory-gold">
                Sky dome
              </p>
            </div>
            <p className="mt-0.5 text-lg font-semibold tabular-nums sm:mt-1 sm:text-xl">
              {Math.round(view.yaw)}°{" "}
              <span className="text-observatory-gold">
                {compassLabel(view.yaw)}
              </span>
            </p>
            <p className="text-[10px] text-observatory-muted sm:text-[11px]">
              Pitch {Math.round(view.pitch)}° · FOV {Math.round(fov)}°
            </p>
          </div>
        </div>

      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Sky layers"
          className="flex flex-wrap items-center gap-1.5"
        >
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-observatory-muted">
            Layers
          </span>
          <button
            type="button"
            onClick={() => setShowGrid((current) => !current)}
            aria-pressed={showGrid}
            title="Toggle a 30° altitude and azimuth grid"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showGrid
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Grid
          </button>
          <button
            type="button"
            onClick={() => setShowStarNames((current) => !current)}
            aria-pressed={showStarNames}
            title="Toggle names for stars of magnitude 1.5 or brighter"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showStarNames
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Names
          </button>
          <button
            type="button"
            onClick={() => setShowConstellationNames((current) => !current)}
            aria-pressed={showConstellationNames}
            title="Toggle constellation names"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showConstellationNames
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Const.
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={faceNorth}
            className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-3 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            Face north
          </button>
          <button
            type="button"
            onClick={lookUp}
            className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-3 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            Zenith
          </button>
        </div>
      </div>

      <SkyObjectFinder targets={selectableTargets} onFocus={focusTarget} />

      <p className="text-[11px] text-observatory-muted">
        Drag to look · pinch or scroll to zoom · no auto-rotation
      </p>

      <div className="flex flex-col gap-2 rounded-xl border border-observatory-line/80 bg-observatory-900/80 px-3 py-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="min-w-0 sm:w-56">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-observatory-muted">
            Time preview
          </p>
          <p
            className="mt-0.5 truncate text-sm text-observatory-text"
            title={previewTimeLabel}
          >
            {previewTimeLabel}
            {timeShiftMinutes !== 0 && (
              <span className="ml-2 rounded-full border border-observatory-gold/30 bg-observatory-gold/10 px-2 py-0.5 text-[11px] font-medium text-observatory-gold">
                {formatSkyTimeShift(timeShiftMinutes)}
              </span>
            )}
          </p>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <div className="min-w-0 flex-1">
            <input
              type="range"
              min={-SKY_TIME_SHIFT_LIMIT_MINUTES}
              max={SKY_TIME_SHIFT_LIMIT_MINUTES}
              step={SKY_TIME_SHIFT_STEP_MINUTES}
              value={timeShiftMinutes}
              onChange={(event) =>
                setTimeShiftMinutes(
                  clampSkyTimeShift(Number(event.target.value)),
                )
              }
              aria-label="Preview time offset from now"
              aria-valuetext={formatSkyTimeShift(timeShiftMinutes)}
              className="h-11 w-full cursor-pointer accent-[#d8b56f]"
            />
            <div className="flex justify-between text-[10px] text-observatory-muted">
              <span>12h earlier</span>
              <span>12h later</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTimeShiftMinutes(0)}
            disabled={timeShiftMinutes === 0}
            className="min-h-11 shrink-0 rounded-md border border-observatory-line bg-observatory-950 px-3 py-2 text-xs font-medium text-observatory-gold hover:border-observatory-gold/50 disabled:cursor-default disabled:border-observatory-line/60 disabled:text-observatory-muted disabled:opacity-50"
          >
            Now
          </button>
        </div>
      </div>

      <div className="space-y-1.5 text-xs text-observatory-muted">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p>
            Same refracted sky model as the 2D chart, evaluated at the preview
            time.
          </p>
          <p className="tabular-nums">
            {location.latitude.toFixed(2)}°,{" "}
            {location.longitude.toFixed(2)}° · {scene.stars.length} stars ·{" "}
            {scene.constellationSegments.length} segments ·{" "}
            {scene.targets.length} objects
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-observatory-clear" />
            Clear of your measured horizon
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-observatory-blocked" />
            Blocked by your measured horizon
            {blockedCount > 0 ? ` (${blockedCount})` : ""}
          </span>
          <span>Marker shape identifies object type; tap a marker or named star for details</span>
        </div>

        {horizon.points.length === 0 ? (
          <p>
            No measured horizon saved; the skyline is open.{" "}
            <Link
              href="/settings#horizon"
              className="font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
            >
              Measure your horizon
            </Link>
            .
          </p>
        ) : !horizonSilhouette.hasSilhouette ? (
          <p>
            The saved horizon is flat at 0°; there is no obstruction
            silhouette to draw.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {horizonSources.has("measured") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#8ecae6]" />
                Measured direction
              </span>
            )}
            {horizonSources.has("interpolated") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#6f9fc4]" />
                Interpolated
              </span>
            )}
            {horizonSources.has("bounded") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#a99ac9]" />
                Wide-gap bound
              </span>
            )}
            {horizonSources.has("constant") && (
              <span>One measurement applied all around</span>
            )}
            {horizonSilhouette.uncertaintyMarkers.length > 0 && (
              <span>± caps mark recorded uncertainty</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}