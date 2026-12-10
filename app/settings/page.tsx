"use client";

import Link from "next/link";

import LocationSelector from "@/components/LocationSelector";
import TelescopeSelector from "@/components/recommendations/TelescopeSelector";
import TelescopesView from "@/components/pages/TelescopesView";
import DataPrivacy from "@/components/settings/DataPrivacy";
import HorizonSettings from "@/components/settings/HorizonSettings";
import { useObservatory } from "@/context/ObservatoryContext";

const SECTIONS = [
  { id: "location", label: "Location" },
  { id: "equipment", label: "Equipment" },
  { id: "horizon", label: "Horizon" },
  { id: "data", label: "Data & privacy" },
  { id: "diagnostics", label: "Diagnostics" },
];

export default function SettingsPage() {
  const {
    location,
    setLocation,
    confirmLocation,
    bortleClass,
    setBortleClass,
    horizon,
    telescopeId,
  } = useObservatory();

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
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <section id="location" className="mt-6 scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">Location</h2>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-observatory-line bg-observatory-900 p-3">
          <div>
            <p className="text-[11px] text-observatory-muted">Latitude</p>
            <p className="font-semibold tabular-nums">
              {location.latitude.toFixed(4)}°
            </p>
          </div>
          <div>
            <p className="text-[11px] text-observatory-muted">Longitude</p>
            <p className="font-semibold tabular-nums">
              {location.longitude.toFixed(4)}°
            </p>
          </div>
        </div>

        <label
          htmlFor="bortle"
          className="block text-sm font-medium text-observatory-text"
        >
          Light pollution
          <select
            id="bortle"
            value={bortleClass}
            onChange={(event) => setBortleClass(Number(event.target.value))}
            className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-base text-observatory-text"
          >
            {Array.from({ length: 9 }, (_, index) => index + 1).map((level) => (
              <option key={level} value={level}>
                Bortle {level}
                {level === 1
                  ? " — dark sky"
                  : level === 9
                    ? " — inner city"
                    : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-observatory-muted">
          Bortle 1 is darkest, 9 is inner-city. It only adjusts how faint a
          target can be; it is not measured on site.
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
      </section>

      <section id="equipment" className="mt-8 scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">Equipment</h2>
        <p className="text-xs text-observatory-muted">
          {telescopeId
            ? "Suitability, framing, and recommendation scores use your selection."
            : "No telescope selected: targets are rated for naked eye."}
        </p>

        <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
          <TelescopeSelector />
        </div>

        <details className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
            Browse and compare telescopes
          </summary>
          <div className="pt-4">
            <TelescopesView />
          </div>
        </details>
      </section>

      <section id="horizon" className="mt-8 scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">Horizon</h2>
        <p className="text-xs text-observatory-muted">
          {horizon.points.length > 0
            ? "Objects below these heights are treated as blocked."
            : "No horizon saved: the model assumes open sky to 0°."}
        </p>
        <HorizonSettings />
      </section>

      <section id="data" className="mt-8 scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">Data &amp; privacy</h2>
        <div className="rounded-xl border border-observatory-line bg-observatory-900 p-3">
          <DataPrivacy />
        </div>
      </section>

      <section id="diagnostics" className="mt-8 scroll-mt-20 space-y-2">
        <h2 className="text-lg font-semibold">Diagnostics</h2>
        <p className="text-xs text-observatory-muted">
          Test and validation pages. Not part of normal observing.
        </p>
        <ul className="space-y-1 text-sm">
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
      </section>
    </main>
  );
}
