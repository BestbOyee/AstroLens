"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import {
  getWebGLSupport,
  getWebGLSupportServerSnapshot,
  subscribeWebGLSupport,
} from "@/lib/webgl";
import type { HorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import type { SkyTargetPath } from "@/lib/skyTargetPath";
import type {
  SkyConstellationSegment,
  SkyStar,
  SkyTarget,
} from "@/lib/skyScene";

const SkyView3D = dynamic(
  () => import("@/components/sky/SkyView3D"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[min(60vh,44rem)] min-h-80 items-center justify-center rounded-xl border border-observatory-line/80 bg-observatory-950 text-sm text-observatory-muted max-[359px]:h-80 sm:h-[min(68vh,44rem)]">
        Loading the 3D sky renderer…
      </div>
    ),
  },
);

function Sky3DFallback() {
  return (
    <section className="space-y-3 rounded-xl border border-observatory-line/80 bg-observatory-900 p-5 text-observatory-text sm:p-6">
      <h2 className="text-lg font-semibold">3D sky is unavailable</h2>
      <p className="max-w-2xl text-sm text-observatory-muted">
        This browser or device does not expose WebGL, so the 3D renderer was
        not loaded. The 2D sky chart uses the same astronomy data and works
        everywhere.
      </p>
      <Link
        href="/sky"
        className="inline-flex min-h-11 items-center rounded-lg border border-observatory-line bg-observatory-950 px-4 py-2 text-sm font-medium text-observatory-gold hover:border-observatory-gold/50"
      >
        Open the 2D sky chart
      </Link>
    </section>
  );
}

/**
 * Mounts the Three.js bundle only after the browser has been confirmed to
 * support WebGL, keeping three and React Three Fiber out of other routes.
 * Scene, time, and selection are owned by the Sky route and passed through.
 */
export default function Sky3DLoader({
  previewTime,
  stars,
  constellationSegments,
  targets,
  starTargets,
  horizonSilhouette,
  targetPath,
  pathDescription,
  selectedTargetId,
  onSelectTarget,
  onOpenPlanet,
}: {
  previewTime: Date;
  stars: SkyStar[];
  constellationSegments: SkyConstellationSegment[];
  targets: SkyTarget[];
  /** Built from the shared scene by the route, so both views share one list. */
  starTargets: SkyTarget[];
  horizonSilhouette: HorizonSilhouette;
  targetPath: SkyTargetPath | null;
  pathDescription?: string | null;
  selectedTargetId: string | null;
  onSelectTarget: (id: string | null) => void;
  onOpenPlanet?: (id: string) => void;
}) {
  const support = useSyncExternalStore(
    subscribeWebGLSupport,
    getWebGLSupport,
    getWebGLSupportServerSnapshot,
  );

  if (support === "unknown") {
    return (
      <div className="flex h-[min(60vh,44rem)] min-h-80 items-center justify-center rounded-xl border border-observatory-line/80 bg-observatory-950 text-sm text-observatory-muted max-[359px]:h-80 sm:h-[min(68vh,44rem)]">
        Preparing the 3D sky…
      </div>
    );
  }

  if (support === "unsupported") {
    return <Sky3DFallback />;
  }

  return (
    <SkyView3D
      previewTime={previewTime}
      stars={stars}
      constellationSegments={constellationSegments}
      targets={targets}
      starTargets={starTargets}
      horizonSilhouette={horizonSilhouette}
      targetPath={targetPath}
      pathDescription={pathDescription}
      selectedTargetId={selectedTargetId}
      onSelectTarget={onSelectTarget}
      onOpenPlanet={onOpenPlanet}
    />
  );
}