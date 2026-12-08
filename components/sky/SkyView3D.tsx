"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { CATALOG_STARS, CONSTELLATIONS } from "@/data/stars";
import { useObservatory } from "@/context/ObservatoryContext";
import { buildCatalogTargets } from "@/lib/skyCatalogTargets";
import { buildHorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import {
  clampViewPitch,
  compassLabel,
  normalizeAzimuth,
} from "@/lib/skyCoordinates";
import { buildSkyScene } from "@/lib/skyScene";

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
 * A camera-at-the-centre sky dome. Drag looks around, pinch or scroll changes
 * the field of view, and nothing rotates on its own.
 */
export default function SkyView3D() {
  const { location, horizon } = useObservatory();

  const [view, setView] = useState({ yaw: 0, pitch: 0 });
  const [fov, setFov] = useState(DEFAULT_FOV);
  const [now, setNow] = useState(() => new Date());

  const surfaceRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const lastDragRef = useRef<{ x: number; y: number } | null>(null);
  const pinchRef = useRef<{ distance: number; fov: number } | null>(null);
  const fovRef = useRef(fov);

  useEffect(() => {
    fovRef.current = fov;
  }, [fov]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);

    return () => window.clearInterval(timer);
  }, []);

  const targets = useMemo(
    () =>
      buildCatalogTargets({
        objects: astronomicalObjects,
        location,
        date: now,
        horizon,
      }),
    [location, now, horizon],
  );

  const scene = useMemo(
    () =>
      buildSkyScene({
        location,
        date: now,
        stars: CATALOG_STARS,
        constellations: CONSTELLATIONS,
        targets,
      }),
    [location, now, targets],
  );

  const blockedCount = scene.targets.filter(
    (target) => target.blocked,
  ).length;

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

    event.currentTarget.setPointerCapture(event.pointerId);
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
    lastDragRef.current = { x: event.clientX, y: event.clientY };

    const sensitivity =
      LOOK_SENSITIVITY * (fovRef.current / DEFAULT_FOV);

    setView((current) => ({
      yaw: normalizeAzimuth(current.yaw + deltaX * sensitivity),
      pitch: clampViewPitch(current.pitch - deltaY * sensitivity),
    }));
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

  return (
    <section className="space-y-3">
      <div
        ref={surfaceRef}
        role="application"
        aria-label="Interactive 3D sky dome with catalog stars, constellation lines, catalog objects, and a measured horizon silhouette. Objects blocked by your measured horizon are marked in amber. Drag to look around, pinch or scroll to zoom, and use the buttons to face north or look up."
        className="relative h-[min(62vh,40rem)] min-h-80 w-full touch-none select-none overflow-hidden rounded-2xl border border-slate-800 bg-[#02040a] text-slate-100"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onLostPointerCapture={endPointer}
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
            gl.setClearColor("#02040a");
          }}
        >
          <SkyScene3D
            yaw={view.yaw}
            pitch={view.pitch}
            fov={fov}
            stars={scene.stars}
            constellationSegments={scene.constellationSegments}
            targets={scene.targets}
            horizonSilhouette={horizonSilhouette}
          />
                </Canvas>

        <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
          <div className="inline-block rounded-xl border border-slate-700/80 bg-slate-950/75 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-400">
              3D sky · Phase 4
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {Math.round(view.yaw)}°{" "}
              <span className="text-sky-300">
                {compassLabel(view.yaw)}
              </span>
            </p>
            <p className="text-xs text-slate-400">
              Pitch {Math.round(view.pitch)}° · FOV {Math.round(fov)}°
            </p>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3 pb-20 md:pb-3">
          <p className="rounded-lg bg-slate-950/70 px-2 py-1 text-[11px] text-slate-400 backdrop-blur-sm">
            Drag to look · pinch or scroll to zoom · no auto-rotation
          </p>
          <div
            className="pointer-events-auto flex flex-wrap justify-end gap-2"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={faceNorth}
              className="min-h-11 rounded-lg border border-slate-600 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 backdrop-blur-sm hover:bg-slate-800"
            >
              Face north
            </button>
            <button
              type="button"
              onClick={lookUp}
              className="min-h-11 rounded-lg border border-slate-600 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 backdrop-blur-sm hover:bg-slate-800"
            >
              Zenith
            </button>
            <Link
              href="/sky"
              className="flex min-h-11 items-center rounded-lg border border-slate-600 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 backdrop-blur-sm hover:bg-slate-800"
            >
              2D chart
            </Link>
          </div>
        </div>
      </div>

      <div className="space-y-1.5 text-xs text-gray-500">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p>
            Catalog stars, constellation lines, and objects use the same
            positions as the 2D chart, including atmospheric refraction.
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
            <span className="h-2 w-2 rounded-full bg-sky-300" />
            Catalog object clear of your measured horizon
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Blocked by your measured horizon
            {blockedCount > 0 ? ` (${blockedCount})` : ""}
          </span>
        </div>

        {horizon.points.length === 0 ? (
          <p>
            No measured horizon saved; the skyline is open.{" "}
            <Link
              href="/recommendations"
              className="font-medium text-sky-300 underline hover:text-sky-200"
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
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                Measured direction
              </span>
            )}
            {horizonSources.has("interpolated") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Interpolated
              </span>
            )}
            {horizonSources.has("bounded") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-violet-400" />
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