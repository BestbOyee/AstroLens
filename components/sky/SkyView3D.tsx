"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import Link from "next/link";

import { useObservatory } from "@/context/ObservatoryContext";
import {
  clampViewPitch,
  compassLabel,
  normalizeAzimuth,
} from "@/lib/skyCoordinates";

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
  const { location } = useObservatory();

  const [view, setView] = useState({ yaw: 0, pitch: 0 });
  const [fov, setFov] = useState(DEFAULT_FOV);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const lastDragRef = useRef<{ x: number; y: number } | null>(null);
  const pinchRef = useRef<{ distance: number; fov: number } | null>(null);
  const fovRef = useRef(fov);

  useEffect(() => {
    fovRef.current = fov;
  }, [fov]);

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
        aria-label="Interactive 3D sky dome. Drag to look around, pinch or scroll to zoom, and use the buttons to face north or look up."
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
          />
        </Canvas>

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3">
          <div className="rounded-xl border border-slate-700/80 bg-slate-950/75 px-3 py-2 backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-400">
              3D sky · Phase 1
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

        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
          <p className="rounded-lg bg-slate-950/70 px-2 py-1 text-[11px] text-slate-400 backdrop-blur-sm">
            Drag to look · pinch or scroll to zoom · no auto-rotation
          </p>
          <p className="rounded-lg bg-slate-950/70 px-2 py-1 text-[11px] tabular-nums text-slate-400 backdrop-blur-sm">
            {location.latitude.toFixed(2)}°,{" "}
            {location.longitude.toFixed(2)}°
          </p>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        The dome uses the local East–Up–North frame: north is +Z, east is +X,
        and the zenith is +Y. Cardinal markers sit on the mathematical
        horizon. Stars, catalog objects, and your measured horizon silhouette
        are added in later phases.
      </p>
    </section>
  );
}