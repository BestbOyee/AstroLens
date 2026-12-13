"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import Link from "next/link";
import { useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";
import { reopenOnboarding } from "@/hooks/useOnboarding";
import {
  buildDiagnosticsExport,
  clearDiagnostics,
  diagnosticsFilename,
  readDiagnostics,
} from "@/lib/diagnostics";

const STORED_KEYS = {
  "settings-v2": "astrolens-settings-v2",
  "observatory-settings": "astrolens-observatory-settings",
  "saved-locations": "astrolens-saved-locations",
  "camera-calibration": "astrolens-camera-calibration",
  "saved-targets": "astrolens-saved-targets",
  journal: "astrolens-observation-journal",
  "satellite-tle-cache": "astrolens-satellite-tles-v1",
  onboarding: "astrolens-onboarding-v1",
  diagnostics: "astrolens-diagnostics-v1",
} as const;

function download(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function readAll(): Record<string, unknown> {
  const data: Record<string, unknown> = {};

  for (const [name, key] of Object.entries(STORED_KEYS)) {
    const raw = window.localStorage.getItem(key);
    if (raw === null) continue;

    try {
      data[name] = JSON.parse(raw);
    } catch {
      data[name] = raw;
    }
  }

  return data;
}

export default function DataPrivacy() {
  const { location } = useObservatory();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [message, setMessage] = useState("");
  const [errorCount, setErrorCount] = useState<number | null>(null);

  const exportAll = () => {
    const payload = {
      app: "AstroLens",
      exportedAt: new Date().toISOString(),
      note: "Everything AstroLens stored in this browser. Keep this file private: it includes your observing location.",
      data: readAll(),
    };

    download(
      `astrolens-data-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
    );
    setMessage("Exported everything stored in this browser.");
  };

  const exportErrors = () => {
    download(diagnosticsFilename(), buildDiagnosticsExport());
    setMessage(
      "Exported the error log. It contains no location, journal, or saved-object data.",
    );
  };

  const deleteEverything = () => {
    for (const key of Object.values(STORED_KEYS)) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore: reloading below presents a consistent, empty state anyway.
      }
    }

    // Reload so in-memory observatory state is rebuilt from the emptied
    // storage; deleting keys alone would let the provider write them back.
    window.location.reload();
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-observatory-muted">
        Everything AstroLens knows about your observing runs lives in this
        browser. There are no accounts and nothing is synced. Clearing site data
        or uninstalling the browser removes it permanently.
      </p>

      <details className="rounded-xl border border-observatory-line bg-observatory-900 p-3 text-xs text-observatory-muted group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-observatory-text [&::-webkit-details-marker]:hidden">
          What leaves this device
          <DisclosureChevron />
        </summary>
        <ul className="mt-2 space-y-1">
          <li>
            · Your latitude and longitude go to Open-Meteo for the local weather
            forecast. Coordinates are rounded to about 1 km before the request.
          </li>
          <li>
            · The satellite pass list fetches orbital elements from a public TLE
            mirror. It receives no location.
          </li>
          <li>
            · The first horizon scan downloads a ~25 MB detection model from the
            Hugging Face CDN.
          </li>
          <li>
            · Nothing else is uploaded: no analytics, no accounts, no error
            reporting service.
          </li>
        </ul>
        <p className="mt-2">
          Current site: {location.latitude.toFixed(2)}°,{" "}
          {location.longitude.toFixed(2)}°.{" "}
          <Link href="/privacy" className="underline underline-offset-2 text-observatory-gold">
            Full privacy note
          </Link>
        </p>
      </details>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={exportAll}
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Export all data
        </button>
        <button
          type="button"
          onClick={exportErrors}
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Export error log
          {errorCount !== null ? ` (${errorCount})` : ""}
        </button>
        <button
          type="button"
          onClick={() => {
            const count = readDiagnostics().length;
            setErrorCount(count);
            if (count === 0) {
              setMessage("No errors have been recorded in this browser.");
            } else {
              setMessage(
                `${count} recorded error${count === 1 ? "" : "s"} available to export.`,
              );
            }
          }}
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted"
        >
          Check error log
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={reopenOnboarding}
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Show the intro again
        </button>

        {!confirmingDelete ? (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-blocked/60 px-3 text-xs font-medium text-observatory-blocked"
          >
            Delete all data
          </button>
        ) : (
          <span className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={deleteEverything}
              className="inline-flex min-h-11 items-center rounded-full bg-observatory-blocked px-3 text-xs font-semibold text-observatory-950"
            >
              Delete permanently
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted"
            >
              Cancel
            </button>
          </span>
        )}
      </div>

      {message && (
        <p role="status" className="text-xs text-observatory-clear">
          {message}
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          clearDiagnostics();
          setErrorCount(0);
          setMessage("Error log cleared.");
        }}
        className="text-[11px] text-observatory-muted underline underline-offset-2"
      >
        Clear the error log
      </button>
    </div>
  );
}
