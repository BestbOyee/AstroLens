"use client";

import DisclosureChevron from "@/components/DisclosureChevron";

import Link from "next/link";
import { useState } from "react";

import LocationSelector from "@/components/LocationSelector";
import TelescopeSelector from "@/components/recommendations/TelescopeSelector";
import TelescopesView from "@/components/pages/TelescopesView";
import DataPrivacy from "@/components/settings/DataPrivacy";
import DisplaySettings from "@/components/settings/DisplaySettings";
import HorizonSettings from "@/components/settings/HorizonSettings";
import NavigationSettings from "@/components/settings/NavigationSettings";
import PlanetariumSettings from "@/components/settings/PlanetariumSettings";
import PreferencesSettings from "@/components/settings/PreferencesSettings";
import { useObservatory } from "@/context/ObservatoryContext";
import { getTelescope } from "@/data/telescopes";
import { useEquipmentCollection } from "@/hooks/useEquipmentCollection";
import { useUrlHash } from "@/lib/urlState";

const SECTIONS = [
  { id: "location", label: "Observatory" },
  { id: "planetarium", label: "Planetarium" },
  { id: "navigation", label: "Navigation" },
  { id: "display", label: "Display" },
  { id: "preferences", label: "Preferences" },
  { id: "equipment", label: "Equipment" },
  { id: "horizon", label: "Horizon" },
  { id: "data", label: "Data & privacy" },
  { id: "diagnostics", label: "Diagnostics" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

/**
 * Settings is an index of independent cards, so only the section the observer
 * came for is expanded. `#location`, `#equipment`, `#horizon` and `#data` are
 * linked from the chart, the error page, and onboarding, so the hash opens the
 * section it points at (read through an external store, which keeps the server
 * render and hydration in agreement).
 */
export default function SettingsPage() {
  const {
    location,
    setLocation,
    confirmLocation,
    bortleClass,
    setBortleClass,
    horizon,
    telescopeId,
    profiles,
    activeProfile,
    preferences,
  } = useObservatory();

  const { collection, activeConfiguration } = useEquipmentCollection();

  const hash = useUrlHash();
  const [expanded, setExpanded] = useState<Partial<Record<SectionId, boolean>>>(
    { location: true },
  );

  const isOpen = (id: SectionId) => expanded[id] ?? hash === id;

  const openSection = (id: SectionId) => {
    setExpanded((current) => ({ ...current, [id]: true }));
  };

  const telescope = getTelescope(telescopeId);

  const status: Record<SectionId, string> = {
    location: activeProfile
      ? activeProfile.name
      : `${location.latitude.toFixed(2)}°, ${location.longitude.toFixed(2)}°`,
    planetarium: `${preferences.planetarium.preset} · V ≤ ${preferences.planetarium.limitingMagnitude.toFixed(1)}`,
    navigation: `${preferences.navigation.defaultMode} · ${Math.round(preferences.navigation.defaultFov)}°`,
    display: `${preferences.units.distance} · ${preferences.accessibility.textSize}`,
    preferences: `${profiles.length} saved site${profiles.length === 1 ? "" : "s"}`,
    equipment: activeConfiguration
      ? activeConfiguration.name
      : collection.items.length > 0
        ? `${collection.items.length} item${collection.items.length === 1 ? "" : "s"}`
        : telescope
          ? telescope.name
          : "Naked eye",
    horizon:
      horizon.points.length > 0
        ? `${horizon.points.length} direction${horizon.points.length === 1 ? "" : "s"}`
        : "Open sky",
    data: "Stored in this browser",
    diagnostics: "3 test pages",
  };

  const sectionProps = (id: SectionId) => ({
    open: isOpen(id),
    onToggle: (event: React.SyntheticEvent<HTMLDetailsElement>) => {
      const openNow = event.currentTarget.open;
      if (openNow === isOpen(id)) return;
      setExpanded((current) => ({ ...current, [id]: openNow }));
    },
  });

  return (
    <main className="mx-auto w-full max-w-4xl px-3 py-5 sm:px-6 sm:py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-xs text-observatory-muted">
          Shared by every view. Stored in this browser only.
        </p>
      </header>

      <nav aria-label="Settings sections" className="mt-3 flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            onClick={() => openSection(section.id)}
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <div className="mt-4 space-y-2">
        <section id="location" className="scroll-mt-20">
          <details
            {...sectionProps("location")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Location</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate tabular-nums">{status.location}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>

            <div className="space-y-3 border-t border-observatory-line/70 p-3">
              <label
                htmlFor="bortle"
                className="block text-sm font-medium text-observatory-text"
              >
                Light pollution
                <select
                  id="bortle"
                  value={bortleClass}
                  onChange={(event) =>
                    setBortleClass(Number(event.target.value))
                  }
                  className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-base text-observatory-text"
                >
                  {Array.from({ length: 9 }, (_, index) => index + 1).map(
                    (level) => (
                      <option key={level} value={level}>
                        Bortle {level}
                        {level === 1
                          ? " — dark sky"
                          : level === 9
                            ? " — inner city"
                            : ""}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <p className="text-xs text-observatory-muted">
                Bortle 1 is darkest, 9 is inner-city. It only adjusts how faint
                a target can be; it is not measured on site.
              </p>

              <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
                <LocationSelector
                  location={location}
                  onChange={(next) => {
                    setLocation(next);
                    confirmLocation();
                  }}
                />
              </div>
            </div>
          </details>
        </section>

        <section id="planetarium" className="scroll-mt-20">
          <details
            {...sectionProps("planetarium")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Planetarium</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.planetarium}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>
            <div className="border-t border-observatory-line/70 p-3">
              <PlanetariumSettings />
            </div>
          </details>
        </section>

        <section id="navigation" className="scroll-mt-20">
          <details
            {...sectionProps("navigation")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Navigation</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.navigation}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>
            <div className="border-t border-observatory-line/70 p-3">
              <NavigationSettings />
            </div>
          </details>
        </section>

        <section id="display" className="scroll-mt-20">
          <details
            {...sectionProps("display")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Display</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.display}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>
            <div className="border-t border-observatory-line/70 p-3">
              <DisplaySettings />
            </div>
          </details>
        </section>

        <section id="preferences" className="scroll-mt-20">
          <details
            {...sectionProps("preferences")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Preferences</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.preferences}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>
            <div className="border-t border-observatory-line/70 p-3">
              <PreferencesSettings />
            </div>
          </details>
        </section>

        <section id="equipment" className="scroll-mt-20">
          <details
            {...sectionProps("equipment")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Equipment</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.equipment}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>

            <div className="space-y-3 border-t border-observatory-line/70 p-3">
              <p className="text-xs text-observatory-muted">
                {telescopeId
                  ? "Suitability, framing, and recommendation scores use your selection."
                  : "No telescope selected: targets are rated for naked eye."}
              </p>

              <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
                <TelescopeSelector />
              </div>

              <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
                <h3 className="text-sm font-semibold">Equipment library</h3>
                <p className="mt-0.5 text-xs text-observatory-muted">
                  Browse a curated catalog across telescopes, eyepieces, Barlows,
                  reducers, filters, cameras, mounts, and binoculars. Keep your
                  own items and save reusable setups.
                </p>
                <p className="mt-1 text-xs text-observatory-muted">
                  {activeConfiguration
                    ? `Active setup: ${activeConfiguration.name}`
                    : collection.items.length > 0
                      ? `${collection.items.length} personal item${collection.items.length === 1 ? "" : "s"}, no active setup`
                      : "No personal equipment stored in this browser yet."}
                </p>
                <Link
                  href="/equipment"
                  className="mt-2 inline-flex min-h-11 items-center rounded-lg border border-observatory-gold/50 bg-observatory-gold/10 px-3 py-2 text-sm font-medium text-observatory-gold"
                >
                  Open the equipment library
                </Link>
              </div>

              <details className="rounded-xl border border-observatory-line bg-observatory-900 p-3 group">
                <summary className="min-h-11 cursor-pointer text-sm font-medium flex list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
                  Browse and compare telescopes
              <DisclosureChevron />
            </summary>
                <div className="pt-4">
                  <TelescopesView />
                </div>
              </details>
            </div>
          </details>
        </section>

        <section id="horizon" className="scroll-mt-20">
          <details
            {...sectionProps("horizon")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Horizon</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.horizon}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>

            <div className="space-y-3 border-t border-observatory-line/70 p-3">
              <p className="text-xs text-observatory-muted">
                {horizon.points.length > 0
                  ? "Objects below these heights are treated as blocked."
                  : "No horizon saved: the model assumes open sky to 0°."}
              </p>
              <HorizonSettings />
            </div>
          </details>
        </section>

        <section id="data" className="scroll-mt-20">
          <details
            {...sectionProps("data")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Data &amp; privacy</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.data}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>

            <div className="border-t border-observatory-line/70 p-3">
              <DataPrivacy />
            </div>
          </details>
        </section>

        <section id="diagnostics" className="scroll-mt-20">
          <details
            {...sectionProps("diagnostics")}
            className="group rounded-xl border border-observatory-line bg-observatory-900"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 [&::-webkit-details-marker]:hidden">
              <h2 className="text-base font-semibold">Diagnostics</h2>
              <span className="flex min-w-0 items-center gap-2 text-[11px] text-observatory-muted">
                <span className="truncate">{status.diagnostics}</span>
                <DisclosureChevron className="h-3 w-3" />
              </span>
            </summary>

            <div className="space-y-2 border-t border-observatory-line/70 p-3">
              <p className="text-xs text-observatory-muted">
                Test and validation pages. Not part of normal observing.
              </p>
              <ul className="text-sm">
                <li>
                  <Link
                    href="/accuracy"
                    className="inline-flex min-h-11 items-center text-observatory-gold underline underline-offset-2"
                  >
                    Scanner accuracy benchmark
                  </Link>
                </li>
                <li>
                  <Link
                    href="/test-astronomy"
                    className="inline-flex min-h-11 items-center text-observatory-gold underline underline-offset-2"
                  >
                    Visibility model test page
                  </Link>
                </li>
                <li>
                  <Link
                    href="/test-horizon"
                    className="inline-flex min-h-11 items-center text-observatory-gold underline underline-offset-2"
                  >
                    Horizon segmentation test page
                  </Link>
                </li>
              </ul>
            </div>
          </details>
        </section>
      </div>
    </main>
  );
}
