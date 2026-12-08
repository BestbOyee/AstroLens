"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import {
  getWebGLSupport,
  getWebGLSupportServerSnapshot,
  subscribeWebGLSupport,
} from "@/lib/webgl";

const SkyView3D = dynamic(
  () => import("@/components/sky/SkyView3D"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[min(62vh,40rem)] min-h-80 items-center justify-center rounded-2xl border border-slate-800 bg-[#02040a] text-sm text-slate-400">
        Loading the 3D sky renderer…
      </div>
    ),
  },
);

function Sky3DFallback() {
  return (
    <section className="space-y-3 rounded-2xl border border-slate-800 bg-[#050914] p-5 text-slate-200 sm:p-6">
      <h2 className="text-lg font-semibold">3D sky is unavailable</h2>
      <p className="max-w-2xl text-sm text-slate-400">
        This browser or device does not expose WebGL, so the 3D renderer was
        not loaded. The 2D sky chart uses the same astronomy data and works
        everywhere.
      </p>
      <Link
        href="/sky"
        className="inline-flex min-h-11 items-center rounded-lg border border-sky-600 bg-sky-950/60 px-4 py-2 text-sm font-medium text-sky-200 hover:bg-sky-900/60"
      >
        Open the 2D sky chart
      </Link>
    </section>
  );
}

/**
 * Mounts the Three.js bundle only after the browser has been confirmed to
 * support WebGL, keeping three and React Three Fiber out of other routes.
 */
export default function Sky3DLoader() {
  const support = useSyncExternalStore(
    subscribeWebGLSupport,
    getWebGLSupport,
    getWebGLSupportServerSnapshot,
  );

  if (support === "unknown") {
    return (
      <div className="flex h-[min(62vh,40rem)] min-h-80 items-center justify-center rounded-2xl border border-slate-800 bg-[#02040a] text-sm text-slate-400">
        Preparing the 3D sky…
      </div>
    );
  }

  if (support === "unsupported") {
    return <Sky3DFallback />;
  }

  return <SkyView3D />;
}