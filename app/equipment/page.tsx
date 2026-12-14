"use client";

import { useState } from "react";

import EquipmentLibrary from "@/components/equipment/EquipmentLibrary";
import EquipmentPerformancePanel from "@/components/equipment/EquipmentPerformance";
import EquipmentSetups from "@/components/equipment/EquipmentSetups";
import PersonalEquipmentPanel from "@/components/equipment/PersonalEquipmentPanel";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";

type Tab = "catalog" | "mine" | "setups";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "catalog", label: "Browse catalog" },
  { id: "mine", label: "My equipment" },
  { id: "setups", label: "Setups" },
];

export default function EquipmentPage() {
  const [tab, setTab] = useState<Tab>("catalog");
  const { collection } = useEquipmentCollection();

  return (
    <main className="mx-auto w-full min-w-0 max-w-4xl space-y-4 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-observatory-gold">
          AstroLens · equipment
        </p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Equipment
        </h1>
        <p className="text-xs leading-5 text-observatory-muted">
          Catalog specifications are transcribed manufacturer figures. Your own
          equipment and setups are stored in this browser only. Nothing here is a
          price list, and a catalog entry is not a claim that you own it.
        </p>
      </header>

      <div
        role="tablist"
        aria-label="Equipment sections"
        className="flex gap-1 overflow-x-auto rounded-xl border border-observatory-line bg-observatory-900 p-1"
      >
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            id={`equipment-tab-${entry.id}`}
            aria-selected={tab === entry.id}
            aria-controls={`equipment-panel-${entry.id}`}
            onClick={() => setTab(entry.id)}
            className={`min-h-11 flex-1 shrink-0 rounded-lg px-3 text-sm ${
              tab === entry.id
                ? "bg-observatory-gold/15 font-medium text-observatory-gold"
                : "text-observatory-muted"
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <EquipmentPerformancePanel />

      <section
        role="tabpanel"
        id={`equipment-panel-${tab}`}
        aria-labelledby={`equipment-tab-${tab}`}
      >
        {tab === "catalog" && <EquipmentLibrary />}
        {tab === "mine" && <PersonalEquipmentPanel />}
        {tab === "setups" && <EquipmentSetups />}
      </section>

      <p className="rounded-lg border border-observatory-line/70 bg-observatory-950/40 p-3 text-[11px] leading-4 text-observatory-muted">
        {collection.items.length} personal{" "}
        {collection.items.length === 1 ? "item" : "items"} ·{" "}
        {collection.configurations.length} saved{" "}
        {collection.configurations.length === 1 ? "setup" : "setups"}. Derived
        values (focal ratio, magnification, true field, exit pupil) are calculated
        from the specifications above and are marked as derived. A true field is
        the usual apparent-field approximation, not a measured field.
      </p>
    </main>
  );
}
