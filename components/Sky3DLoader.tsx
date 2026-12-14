"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";

import {
  getWebGLSupport,
  getWebGLSupportServerSnapshot,
  subscribeWebGLSupport,
} from "@/lib/webgl";
import type { ObservingGear } from "@/lib/equipmentGear";
import type {
  HorizonCoverage,
  LocalHorizonAssessment,
  ObstructionCrossings,
} from "@/lib/horizonVisibility";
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
      <div className="flex h-[min(64dvh,44rem)] min-h-80 items-center justify-center rounded-xl border border-observatory-line/80 bg-observatory-950 text-sm text-observatory-muted max-[359px]:h-80 sm:h-[min(70dvh,44rem)]">
        Loading the planetarium…
      </div>
    ),
  },
);

function Sky3DFallback() {
  return (
    <section className="space-y-3 rounded-xl border border-observatory-line/80 bg-observatory-900 p-5 text-observatory-text sm:p-6">
      <h2 className="text-lg font-semibold">The planetarium needs WebGL</h2>
      <p className="max-w-2xl text-sm text-observatory-muted">
        This browser or device does not expose the WebGL2 context the
        planetarium renderer needs, so the dome cannot be drawn here. The rest
        of AstroLens still works: recommendations, planning, object details,
        the horizon editor, and the journal use the same astronomy engine and
        do not require WebGL.
      </p>
      <p className="max-w-2xl text-xs text-observatory-muted">
        Try a current version of Safari, Chrome, or Firefox with hardware
        acceleration enabled. On iOS, WebGL is available in Safari and every
        browser that uses its engine.
      </p>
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
  gear,
  horizonCoverage,
  selectedHorizon,
  selectedCrossings,
}: {
  previewTime: Date;
  stars: SkyStar[];
  constellationSegments: SkyConstellationSegment[];
  targets: SkyTarget[];
  /** Built from the shared scene by the route, not by the renderer. */
  starTargets: SkyTarget[];
  horizonSilhouette: HorizonSilhouette;
  targetPath: SkyTargetPath | null;
  pathDescription?: string | null;
  selectedTargetId: string | null;
  onSelectTarget: (id: string | null) => void;
  onOpenPlanet?: (id: string) => void;
  /** Active saved setup, or null when the representative profiles apply. */
  gear?: ObservingGear | null;
  /** Coverage of the stored profile, from the shared horizon sampler. */
  horizonCoverage?: HorizonCoverage | null;
  /** Selected target's local horizon, computed by the route. */
  selectedHorizon?: LocalHorizonAssessment | null;
  /** Sampled clearing times when the selected target is blocked. */
  selectedCrossings?: ObstructionCrossings | null;
}) {
  const support = useSyncExternalStore(
    subscribeWebGLSupport,
    getWebGLSupport,
    getWebGLSupportServerSnapshot,
  );

  if (support === "unknown") {
    return (
      <div className="flex h-[min(64dvh,44rem)] min-h-80 items-center justify-center rounded-xl border border-observatory-line/80 bg-observatory-950 text-sm text-observatory-muted max-[359px]:h-80 sm:h-[min(70dvh,44rem)]">
        Preparing the planetarium…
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
      gear={gear}
      horizonCoverage={horizonCoverage}
      selectedHorizon={selectedHorizon}
      selectedCrossings={selectedCrossings}
    />
  );
}