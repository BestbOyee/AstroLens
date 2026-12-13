
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

import {
  TELESCOPES as telescopes,
  getEyepiece,
  getMagnification,
  getTrueFieldOfViewDegrees,
} from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import { formatAperture } from "@/lib/units";
import type { Telescope } from "@/types/astronomy";

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

export default function TelescopesView() {
  const {
    telescopeId,
    setTelescopeId,
    eyepieceId,
    preferences,
  } = useObservatory();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(
    telescopeId ?? telescopes[0].id,
  );
  const [comparisonId, setComparisonId] = useState(telescopes[2].id);
  const activeEyepiece = getEyepiece(eyepieceId);

  const filteredTelescopes = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return telescopes;

    return telescopes.filter((telescope) =>
      [
        telescope.name,
        telescope.type,
        telescope.description,
        telescope.mount,
        ...telescope.strengths,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [search]);

  const selected =
    telescopes.find((telescope) => telescope.id === selectedId) ??
    telescopes[0];

  const comparison =
    telescopes.find((telescope) => telescope.id === comparisonId) ??
    telescopes[2];
  const selectedMagnification =
    activeEyepiece !== null
      ? getMagnification(selected, activeEyepiece)
      : null;
  const selectedTrueField =
    activeEyepiece !== null
      ? getTrueFieldOfViewDegrees(selected, activeEyepiece)
      : null;

  function renderTelescopeDetails(telescope: Telescope) {
    return (
      <div className="mt-5 grid grid-cols-2 gap-4">
        <div className="rounded-lg bg-observatory-800 p-4">
          <p className="text-sm text-observatory-muted">Aperture</p>
          <p className="mt-1 text-xl font-semibold">
            {formatAperture(telescope.apertureMm, preferences.units.aperture)}
          </p>
        </div>

        <div className="rounded-lg bg-observatory-800 p-4">
          <p className="text-sm text-observatory-muted">Focal length</p>
          <p className="mt-1 text-xl font-semibold">
            {formatNumber(telescope.focalLengthMm)} mm
          </p>
        </div>

        <div className="rounded-lg bg-observatory-800 p-4">
          <p className="text-sm text-observatory-muted">Focal ratio</p>
          <p className="mt-1 text-xl font-semibold">
            f/{(
              telescope.focalLengthMm / telescope.apertureMm
            ).toFixed(1)}
          </p>
        </div>

        <div className="rounded-lg bg-observatory-800 p-4">
          <p className="text-sm text-observatory-muted">Mount</p>
          <p className="mt-1 text-lg font-semibold">{telescope.mount}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-6">
        <header>
          <h2 className="text-lg font-semibold">Telescope catalog</h2>
          <p className="mt-1 text-xs text-observatory-muted">
            Published specifications only. Field of view is an estimate from
            the eyepiece&apos;s apparent field.
          </p>
        </header>

        <section>
          <label
            htmlFor="telescope-search"
            className="mb-2 block text-sm font-medium text-observatory-text"
          >
            Search telescopes
          </label>
          <input
            id="telescope-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, type, or target..."
            className="w-full rounded-xl border border-observatory-line bg-observatory-900 px-4 py-3 text-observatory-text outline-none focus:border-observatory-accent"
          />
        </section>

        <section>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filteredTelescopes.map((telescope) => (
              <article
                key={telescope.id}
                className={`flex flex-col rounded-xl border p-5 ${
                  selectedId === telescope.id
                    ? "border-observatory-accent bg-observatory-900"
                    : "border-observatory-line bg-observatory-900"
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-observatory-accent">
                  {telescope.type}
                </p>
                <h3 className="mt-2 text-lg font-semibold">
                  {telescope.name}
                </h3>
                <p className="mt-3 flex-1 text-sm leading-6 text-observatory-text">
                  {telescope.description}
                </p>

                <p className="mt-4 text-sm text-observatory-muted">
                  Aperture:{" "}
                  {formatAperture(
                    telescope.apertureMm,
                    preferences.units.aperture,
                  )}
                </p>
                <p className="mt-1 text-sm text-observatory-muted">
                  Focal length: {telescope.focalLengthMm} mm
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(telescope.id);

                    if (comparisonId === telescope.id) {
                      const fallback = telescopes.find(
                        (item) => item.id !== telescope.id
                      );

                      if (fallback) setComparisonId(fallback.id);
                    }
                  }}
                  className="mt-5 rounded-lg bg-observatory-gold px-4 py-2 font-medium text-observatory-950 transition hover:bg-observatory-gold/90"
                >
                  {selectedId === telescope.id ? "Selected" : "View details"}
                </button>
              </article>
            ))}
          </div>

          {filteredTelescopes.length === 0 && (
            <p className="rounded-xl border border-observatory-line p-6 text-observatory-text">
              No telescopes match that search. Try a different name or target.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-observatory-line bg-observatory-900 p-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-observatory-accent">
            Selected equipment
          </p>
          <h2 className="mt-2 text-2xl font-bold">{selected.name}</h2>
          <p className="mt-2 text-observatory-text">{selected.description}</p>

          {renderTelescopeDetails(selected)}

          <div className="mt-5 rounded-lg border border-observatory-line bg-observatory-900 p-4">
            <p className="text-sm font-medium text-observatory-text">
              With the {activeEyepiece?.name ?? "selected"} eyepiece
            </p>
            <p className="mt-1 text-sm text-observatory-muted">
              {selectedMagnification !== null && selectedTrueField !== null
                ? `${selectedMagnification.toFixed(0)}× magnification · ${selectedTrueField.toFixed(2)}° estimated true field`
                : "Select an eyepiece on the Sky page."}
            </p>
            <button
              type="button"
              onClick={() => setTelescopeId(selected.id)}
              disabled={telescopeId === selected.id}
              className="mt-3 min-h-11 rounded-lg bg-observatory-gold px-4 py-2 text-sm font-medium text-observatory-950 transition hover:bg-observatory-gold/90 disabled:cursor-default disabled:bg-observatory-800 disabled:text-observatory-text"
            >
              {telescopeId === selected.id
                ? "Selected for recommendations"
                : "Use for recommendations"}
            </button>{" "}
            <Link
              href="/sky"
              className="ml-2 inline-flex min-h-11 items-center text-sm font-medium text-observatory-gold underline underline-offset-2 hover:text-observatory-gold"
            >
              View ranked targets
            </Link>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-sm font-medium text-observatory-text">
              Well-suited targets
            </p>
            <div className="flex flex-wrap gap-2">
              {selected.strengths.map((strength) => (
                <span
                  key={strength}
                  className="rounded-full border border-observatory-line px-3 py-1 text-sm text-observatory-text"
                >
                  {strength}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-observatory-line p-6">
          <h2 className="text-lg font-semibold">Compare telescopes</h2>
          <p className="mt-2 text-sm text-observatory-muted">
            Compare the selected telescope with another catalog entry.
          </p>

          <label
            htmlFor="comparison-telescope"
            className="mt-5 block text-sm font-medium text-observatory-text"
          >
            Compare against
          </label>
          <select
            id="comparison-telescope"
            value={comparisonId}
            onChange={(event) => setComparisonId(event.target.value)}
            className="mt-2 w-full rounded-lg border border-observatory-line bg-observatory-900 px-3 py-3 text-observatory-text sm:max-w-md"
          >
            {telescopes
              .filter((telescope) => telescope.id !== selectedId)
              .map((telescope) => (
                <option key={telescope.id} value={telescope.id}>
                  {telescope.name}
                </option>
              ))}
          </select>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead>
                <tr className="border-b border-observatory-line text-observatory-muted">
                  <th className="py-3 pr-4">Specification</th>
                  <th className="py-3 pr-4">{selected.name}</th>
                  <th className="py-3">{comparison.name}</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [
                    "Type",
                    selected.type,
                    comparison.type,
                  ],
                  [
                    "Aperture",
                    formatAperture(
                      selected.apertureMm,
                      preferences.units.aperture,
                    ),
                    formatAperture(
                      comparison.apertureMm,
                      preferences.units.aperture,
                    ),
                  ],
                  [
                    "Focal length",
                    `${selected.focalLengthMm} mm`,
                    `${comparison.focalLengthMm} mm`,
                  ],
                  [
                    "Focal ratio",
                    `f/${(
                      selected.focalLengthMm / selected.apertureMm
                    ).toFixed(1)}`,
                    `f/${(
                      comparison.focalLengthMm / comparison.apertureMm
                    ).toFixed(1)}`,
                  ],
                  ["Mount", selected.mount, comparison.mount],
                ].map(([label, first, second]) => (
                  <tr key={label} className="border-b border-observatory-line">
                    <td className="py-3 pr-4 text-observatory-muted">{label}</td>
                    <td className="py-3 pr-4">{first}</td>
                    <td className="py-3">{second}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-xs leading-5 text-observatory-muted">
          This catalog uses representative telescope and eyepiece
          configurations for exploration, not verified listings for specific
          products. The estimated true field assumes a 52° apparent field for
          the eyepiece. Actual performance depends on optics, sky conditions,
          and observing experience.
        </p>
      </div>
    </div>
  );
}
