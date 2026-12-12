"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import Link from "next/link";
import { useEffect } from "react";

import { recordDiagnostic } from "@/lib/diagnostics";

/**
 * Route-level fallback. The root layout (navigation, observatory settings) is
 * outside this boundary, so the user keeps their bearings and can move on
 * instead of being stranded on a blank error page.
 */
export default function RouteError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    recordDiagnostic("route-error", error);
  }, [error]);

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-12">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
        Something broke
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        This view could not finish loading
      </h1>
      <p className="mt-3 text-sm text-observatory-muted">
        Your location, horizon, telescope, and journal are still saved in this
        browser. Try again first; if it keeps happening, open Settings and export
        the error log so the failure can be reproduced.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950"
        >
          Try again
        </button>
        <Link
          href="/sky"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-text"
        >
          Open the planetarium
        </Link>
        <Link
          href="/settings#data"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-muted"
        >
          Settings and error log
        </Link>
      </div>

      <details className="mt-8 rounded-xl border border-observatory-line bg-observatory-900 p-3 text-xs text-observatory-muted group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-medium text-observatory-text [&::-webkit-details-marker]:hidden">
          Technical detail
          <DisclosureChevron />
        </summary>
        <p className="mt-2 break-words font-mono text-[11px]">
          {error instanceof Error ? error.message : String(error)}
        </p>
      </details>
    </main>
  );
}
