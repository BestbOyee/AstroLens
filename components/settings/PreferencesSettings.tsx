"use client";

import { useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";
import { reopenOnboarding } from "@/hooks/useOnboarding";

export default function PreferencesSettings() {
  const { resetPreferences, resetAll } = useObservatory();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");

  return (
    <div className="space-y-4">
      <p className="text-xs text-observatory-muted">
        Settings are stored in this browser only. There is no account and
        nothing is synced. The previous observatory and saved-location records
        are migrated once and left untouched.
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            resetPreferences();
            setMessage("Appearance, units, and accessibility restored.");
          }}
          className="min-h-11 rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Reset appearance and display
        </button>

        <button
          type="button"
          onClick={() => {
            reopenOnboarding();
            setMessage("The setup walkthrough will open.");
          }}
          className="min-h-11 rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Replay setup
        </button>
      </div>

      <div className="rounded-xl border border-observatory-blocked/40 bg-observatory-blocked/5 p-3">
        <h3 className="text-sm font-semibold text-observatory-text">
          Restore all defaults
        </h3>
        <p className="mt-1 text-xs text-observatory-muted">
          Removes saved sites, their horizons, equipment, and every preference.
          This cannot be undone.
        </p>

        {!confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="mt-2 min-h-11 rounded-full border border-observatory-blocked/60 px-3 text-xs font-medium text-observatory-blocked"
          >
            Reset everything
          </button>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                resetAll();
                setConfirming(false);
                setMessage("All settings restored to defaults.");
              }}
              className="min-h-11 rounded-full bg-observatory-blocked px-3 text-xs font-semibold text-observatory-950"
            >
              Reset permanently
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {message && (
        <p role="status" className="text-xs text-observatory-clear">
          {message}
        </p>
      )}
    </div>
  );
}
