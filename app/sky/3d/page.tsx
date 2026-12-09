import type { Metadata } from "next";
import Link from "next/link";

import Sky3DLoader from "@/components/Sky3DLoader";

export const metadata: Metadata = {
  title: "3D Sky · AstroLens",
  description:
    "A horizon-aware 3D sky dome with catalog stars, constellation lines, observing targets, and a twelve-hour time preview.",
};

export default function Sky3DPage() {
  return (
    <div className="min-h-screen bg-observatory-950 text-observatory-text">
      <main className="mx-auto w-full max-w-6xl space-y-3 px-3 py-4 pb-24 sm:px-6 sm:py-6 md:pb-8">
        <header className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.18em] text-observatory-gold sm:text-[11px] sm:tracking-[0.22em]">
              AstroLens Observatory
            </p>
            <Link
              href="/sky"
              className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg border border-observatory-line bg-observatory-900 px-2.5 py-2 text-[11px] font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text sm:px-3"
            >
              2D chart
            </Link>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            3D Sky
          </h1>

          <p className="max-w-2xl text-[12px] leading-relaxed text-observatory-muted sm:text-sm">
            A horizon-aware dome from the shared sky model. Look around and
            preview twelve hours ahead.
          </p>
        </header>

        <Sky3DLoader />

        <p className="text-[11px] text-observatory-muted">
          The renderer loads only on this route and only when WebGL is
          available. Positions are computed from the shared sky model; your
          location stays in the browser.
        </p>
      </main>
    </div>
  );
}
