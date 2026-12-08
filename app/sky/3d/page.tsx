import type { Metadata } from "next";
import Link from "next/link";

import Sky3DLoader from "@/components/Sky3DLoader";

export const metadata: Metadata = {
  title: "3D Sky · AstroLens",
  description:
    "Explore an interactive 3D sky dome with catalog stars, constellation lines, tappable observing targets, your measured horizon, and a time preview for your location.",
};

export default function Sky3DPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-4 px-3 py-5 pb-24 sm:px-6 sm:py-8 md:pb-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-500">
            AstroLens Observatory
          </p>

          <Link
            href="/sky"
            className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100 dark:border-slate-700 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            2D sky chart
          </Link>
        </div>

        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          3D Sky
        </h1>

        <p className="max-w-2xl text-sm leading-relaxed text-gray-600 dark:text-gray-300 sm:text-base">
          A dome you can look around from your observing location, using the
          local East–Up–South frame. Stars, constellation lines, and catalog
          objects come from the same shared sky model as the 2D chart,
          including atmospheric refraction. Objects hidden behind your
          measured horizon are marked rather than dropped, and the measured
          skyline is drawn as a continuous silhouette whose top edge shows
          measured, interpolated, and wide-gap directions. A time scrubber
          previews the sky up to twelve hours either side of now without
          changing your saved settings, and an optional 30° grid adds
          altitude circles and azimuth meridians. Names can label catalog
          stars of magnitude 2 or brighter and visible constellation patterns,
          and tapping a catalog object in the dome opens its details.
        </p>
      </header>

      <Sky3DLoader />

      <p className="text-xs text-gray-500">
        The renderer is loaded only on this route and only when WebGL is
        available. Your location stays in the browser.
      </p>
    </main>
  );
}