"use client";

import { useMemo, useState } from "react";

import { searchSkyTargets } from "@/lib/skyObjectSearch";
import type { SkyTarget } from "@/lib/skyScene";

interface SkyObjectFinderProps {
  targets: readonly SkyTarget[];
  onFocus: (id: string) => void;
}

/**
 * Keyboard-reachable way to reach a catalog object or named catalog star:
 * type a name, then press Enter or Tab to the matching buttons. Every result
 * is a real button, so the pointer-only selection in the dome and on the chart
 * is not the only path. Every search result selects the same `?target=` id
 * the dome uses, including objects currently below the horizon.
 */
export default function SkyObjectFinder({
  targets,
  onFocus,
}: SkyObjectFinderProps) {
  const [query, setQuery] = useState("");

  const matches = useMemo(
    () => searchSkyTargets(targets, query),
    [targets, query],
  );

  const trimmed = query.trim();

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();

        if (matches.length > 0) {
          onFocus(matches[0].id);
          setQuery("");
        }
      }}
      className="rounded-xl border border-observatory-line/80 bg-observatory-900/80 px-3 py-3"
    >
      <label
        htmlFor="sky-object-search"
        className="text-[10px] font-semibold uppercase tracking-[0.2em] text-observatory-muted"
      >
        Find an object or star
      </label>
      <div className="mt-1 flex items-center gap-2">
        <input
          id="sky-object-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Vega, Alpha Lyrae, HIP 91262, M31…"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby="sky-object-search-hint"
          className="min-h-11 w-full min-w-0 rounded-md border border-observatory-line bg-observatory-950 px-3 py-2 text-sm text-observatory-text placeholder:text-observatory-muted/70 focus:border-observatory-gold/60 focus:outline-none focus:ring-1 focus:ring-observatory-gold/40"
        />
        {trimmed.length > 0 && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="min-h-11 shrink-0 rounded-md border border-observatory-line bg-observatory-950 px-3 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            Clear
          </button>
        )}
      </div>

      <p id="sky-object-search-hint" className="mt-1 text-[11px] text-observatory-muted">
        Name, Bayer or Flamsteed designation, HIP number, Messier/NGC/IC
        identifier, or constellation. Enter selects the first match.
      </p>

      {trimmed.length > 0 && (
        <ul className="mt-2 divide-y divide-observatory-line/60 border-t border-observatory-line/60">
          {matches.map((target) => (
            <li key={target.id}>
              <button
                type="button"
                onClick={() => {
                  onFocus(target.id);
                  setQuery("");
                }}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-1 py-2 text-left hover:bg-observatory-950/80"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-observatory-text">
                    {target.name}
                  </span>
                  <span className="block text-[11px] text-observatory-muted">
                    {target.subtitle
                      ? `${target.subtitle} · `
                      : `${target.type} · `}
                    {target.altitude.toFixed(0)}° altitude ·{" "}
                    {target.azimuth.toFixed(0)}° azimuth
                  </span>
                </span>
                <span
                  className={`shrink-0 text-[11px] font-medium ${
                    target.blocked
                      ? "text-observatory-blocked"
                      : "text-observatory-clear"
                  }`}
                >
                  {target.blocked ? "Blocked" : "Clear"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {trimmed.length > 0 && matches.length === 0 && (
        <p role="status" className="mt-2 text-xs text-observatory-muted">
          No catalog object or star matches “{trimmed}”.
        </p>
      )}
    </form>
  );
}
