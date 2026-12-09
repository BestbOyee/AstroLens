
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
import type { Telescope } from "@/types/astronomy";

function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

export default function TelescopesPage() {
  const {
    telescopeId,
    setTelescopeId,
    eyepieceId,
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
        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-sm text-slate-400">Aperture</p>
          <p className="mt-1 text-xl font-semibold">
            {telescope.apertureMm} mm
          </p>
        </div>

        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-sm text-slate-400">Focal length</p>
          <p className="mt-1 text-xl font-semibold">
            {formatNumber(telescope.focalLengthMm)} mm
          </p>
        </div>

        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-sm text-slate-400">Focal ratio</p>
          <p className="mt-1 text-xl font-semibold">
            f/{(
              telescope.focalLengthMm / telescope.apertureMm
            ).toFixed(1)}
          </p>
        </div>

        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-sm text-slate-400">Mount</p>
          <p className="mt-1 text-lg font-semibold">{telescope.mount}</p>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-white sm:p-8">
      <div className="mx-auto max-w-6xl space-y-10">
        <header>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-400">
            AstroLens Equipment
          </p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            Telescope Explorer
          </h1>
          <p className="mt-4 max-w-2xl text-slate-300">
            Explore telescope specifications, compare equipment, and prepare
            to find the best targets for your observing setup.
          </p>
        </header>

        <section>
          <label
            htmlFor="telescope-search"
            className="mb-2 block text-sm font-medium text-slate-300"
          >
            Search telescopes
          </label>
          <input
            id="telescope-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, type, or target..."
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-sky-400"
          />
        </section>

        <section>
          <h2 className="mb-4 text-xl font-semibold">Telescope catalog</h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filteredTelescopes.map((telescope) => (
              <article
                key={telescope.id}
                className={`flex flex-col rounded-xl border p-5 ${
                  selectedId === telescope.id
                    ? "border-sky-400 bg-slate-900"
                    : "border-slate-800 bg-slate-900/50"
                }`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-400">
                  {telescope.type}
                </p>
                <h3 className="mt-2 text-lg font-semibold">
                  {telescope.name}
                </h3>
                <p className="mt-3 flex-1 text-sm leading-6 text-slate-300">
                  {telescope.description}
                </p>

                <p className="mt-4 text-sm text-slate-400">
                  Aperture: {telescope.apertureMm} mm
                </p>
                <p className="mt-1 text-sm text-slate-400">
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
                  className="mt-5 rounded-lg bg-sky-600 px-4 py-2 font-medium text-white transition hover:bg-sky-500"
                >
                  {selectedId === telescope.id ? "Selected" : "View details"}
                </button>
              </article>
            ))}
          </div>

          {filteredTelescopes.length === 0 && (
            <p className="rounded-xl border border-slate-800 p-6 text-slate-300">
              No telescopes match that search. Try a different name or target.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <p className="text-sm font-semibold uppercase tracking-wide text-sky-400">
            Selected equipment
          </p>
          <h2 className="mt-2 text-2xl font-bold">{selected.name}</h2>
          <p className="mt-2 text-slate-300">{selected.description}</p>

          {renderTelescopeDetails(selected)}

          <div className="mt-5 rounded-lg border border-slate-700 bg-slate-950/50 p-4">
            <p className="text-sm font-medium text-slate-300">
              With the {activeEyepiece?.name ?? "selected"} eyepiece
            </p>
            <p className="mt-1 text-sm text-slate-400">
              {selectedMagnification !== null && selectedTrueField !== null
                ? `${selectedMagnification.toFixed(0)}× magnification · ${selectedTrueField.toFixed(2)}° estimated true field`
                : "Select an eyepiece on the Sky page."}
            </p>
            <button
              type="button"
              onClick={() => setTelescopeId(selected.id)}
              disabled={telescopeId === selected.id}
              className="mt-3 min-h-11 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-sky-500 disabled:cursor-default disabled:bg-slate-700 disabled:text-slate-300"
            >
              {telescopeId === selected.id
                ? "Selected for recommendations"
                : "Use for recommendations"}
            </button>{" "}
            <Link
              href="/sky"
              className="ml-2 inline-flex min-h-11 items-center text-sm font-medium text-sky-300 underline underline-offset-2 hover:text-sky-200"
            >
              View ranked targets
            </Link>
          </div>

          <div className="mt-5">
            <p className="mb-2 text-sm font-medium text-slate-300">
              Well-suited targets
            </p>
            <div className="flex flex-wrap gap-2">
              {selected.strengths.map((strength) => (
                <span
                  key={strength}
                  className="rounded-full border border-slate-700 px-3 py-1 text-sm text-slate-200"
                >
                  {strength}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 p-6">
          <h2 className="text-xl font-semibold">Compare telescopes</h2>
          <p className="mt-2 text-sm text-slate-400">
            Compare the selected telescope with another catalog entry.
          </p>

          <label
            htmlFor="comparison-telescope"
            className="mt-5 block text-sm font-medium text-slate-300"
          >
            Compare against
          </label>
          <select
            id="comparison-telescope"
            value={comparisonId}
            onChange={(event) => setComparisonId(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-3 text-white sm:max-w-md"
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
                <tr className="border-b border-slate-700 text-slate-400">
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
                    `${selected.apertureMm} mm`,
                    `${comparison.apertureMm} mm`,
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
                  <tr key={label} className="border-b border-slate-800">
                    <td className="py-3 pr-4 text-slate-400">{label}</td>
                    <td className="py-3 pr-4">{first}</td>
                    <td className="py-3">{second}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <p className="text-xs leading-5 text-slate-500">
          This catalog uses representative telescope and eyepiece
          configurations for exploration, not verified listings for specific
          products. The estimated true field assumes a 52° apparent field for
          the eyepiece. Actual performance depends on optics, sky conditions,
          and observing experience.
        </p>
      </div>
    </main>
  );
}
