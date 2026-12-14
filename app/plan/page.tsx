"use client";

import { updateUrl, useUrlSearch } from "@/lib/urlState";

import EventsView from "@/components/pages/EventsView";
import PlannerView from "@/components/pages/PlannerView";
import SatellitesView from "@/components/pages/SatellitesView";
import SessionView from "@/components/planner/SessionView";
import TimeZoneNote from "@/components/TimeZoneNote";

type TabId = "tonight" | "session" | "events" | "passes";

const TABS: { id: TabId; label: string }[] = [
  { id: "tonight", label: "Tonight" },
  { id: "session", label: "Session" },
  { id: "events", label: "Events" },
  { id: "passes", label: "Passes" },
];

export default function PlanPage() {
  // The tab lives in the URL, read through an external store so the server and
  // the first client render agree on "Tonight".
  const requested = new URLSearchParams(useUrlSearch()).get("tab");
  const tab: TabId = TABS.some((entry) => entry.id === requested)
    ? (requested as TabId)
    : "tonight";

  const selectTab = (next: TabId) => {
    updateUrl({ tab: next === "tonight" ? null : next });
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Plan
          </h1>
          <p className="mt-1 text-xs text-observatory-muted">
            One night, one calendar, one pass list — evaluated for your
            location.
          </p>
        </div>

        <TimeZoneNote />

        <div
          role="tablist"
          aria-label="Planning views"
          className="flex gap-1 rounded-lg border border-observatory-line bg-observatory-900 p-1"
        >
          {TABS.map((entry) => {
            const active = entry.id === tab;

            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`plan-panel-${entry.id}`}
                id={`plan-tab-${entry.id}`}
                onClick={() => selectTab(entry.id)}
                className={`min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors ${
                  active
                    ? "bg-observatory-950 text-observatory-gold"
                    : "text-observatory-muted hover:text-observatory-text"
                }`}
              >
                {entry.label}
              </button>
            );
          })}
        </div>
      </header>

      <div
        role="tabpanel"
        id={`plan-panel-${tab}`}
        aria-labelledby={`plan-tab-${tab}`}
        className="mt-5"
      >
        {tab === "tonight" && <PlannerView />}
        {tab === "session" && <SessionView />}
        {tab === "events" && <EventsView />}
        {tab === "passes" && <SatellitesView />}
      </div>
    </main>
  );
}
