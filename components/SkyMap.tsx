
"use client";

import { useMemo, useState } from "react";

import { CATALOG_STARS, CONSTELLATIONS } from "@/data/stars";
import { buildSkyScene, type SkyTarget } from "@/lib/skyScene";

export type SkyMapTarget = SkyTarget;

type SkyMapProps = {
  targets: SkyMapTarget[];
  location: {
    latitude: number;
    longitude: number;
  };
  date: Date;
};

const SIZE = 600;
const CENTER = SIZE / 2;
const RADIUS = 250;

function project(altitude: number, azimuth: number) {
  // Azimuthal equidistant projection, centered on the zenith.
  const r = ((90 - altitude) / 90) * RADIUS;
  const angle = (azimuth * Math.PI) / 180;

  return {
    x: CENTER + r * Math.sin(angle),
    y: CENTER - r * Math.cos(angle),
  };
}

export default function SkyMap({
  targets,
  location,
  date,
}: SkyMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showConstellations, setShowConstellations] = useState(true);
  const [showStarNames, setShowStarNames] = useState(true);

  const scene = useMemo(
    () =>
      buildSkyScene({
        location,
        date,
        targets,
        stars: CATALOG_STARS,
        constellations: CONSTELLATIONS,
      }),
    [location, date, targets]
  );

  const { stars, constellationSegments, targets: visibleTargets } = scene;

  const selected = visibleTargets.find(
    (target) => target.id === selectedId
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#050914] text-slate-100">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 px-5 py-5 sm:px-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-400">
            AstroLens Observatory
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight">
            Tonight&apos;s Sky
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            North-up sky chart · {stars.length} catalog stars above horizon
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowConstellations((v) => !v)}
            aria-pressed={showConstellations}
            className={`rounded-full border px-3 py-2 ${
              showConstellations
                ? "border-sky-700 bg-sky-950 text-sky-200"
                : "border-slate-700 text-slate-400"
            }`}
          >
            Constellations
          </button>
          <button
            type="button"
            onClick={() => setShowStarNames((v) => !v)}
            aria-pressed={showStarNames}
            className={`rounded-full border px-3 py-2 ${
              showStarNames
                ? "border-sky-700 bg-sky-950 text-sky-200"
                : "border-slate-700 text-slate-400"
            }`}
          >
            Star names
          </button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl px-2 py-4 sm:px-6">
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="h-auto w-full"
          role="group"
          aria-label="Interactive star chart with constellation lines and observing targets"
        >
          <defs>
            <radialGradient id="night-sky">
              <stop offset="0%" stopColor="#111e38" />
              <stop offset="68%" stopColor="#091224" />
              <stop offset="100%" stopColor="#030711" />
            </radialGradient>
            <clipPath id="chart-clip">
              <circle cx={CENTER} cy={CENTER} r={RADIUS} />
            </clipPath>
            <filter id="star-glow" x="-200%" y="-200%" width="400%" height="400%">
              <feGaussianBlur stdDeviation="2" />
            </filter>
          </defs>

          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS + 1}
            fill="url(#night-sky)"
            stroke="#475569"
            strokeWidth="1.5"
          />

          <g clipPath="url(#chart-clip)">
            {[30, 60].map((altitude) => (
              <circle
                key={altitude}
                cx={CENTER}
                cy={CENTER}
                r={((90 - altitude) / 90) * RADIUS}
                fill="none"
                stroke="#334155"
                strokeWidth="1"
                strokeDasharray="4 6"
              />
            ))}

            <g stroke="#25344c" strokeWidth="0.8">
              <line x1={CENTER} y1={CENTER - RADIUS} x2={CENTER} y2={CENTER + RADIUS} />
              <line x1={CENTER - RADIUS} y1={CENTER} x2={CENTER + RADIUS} y2={CENTER} />
              <line x1={CENTER - 177} y1={CENTER - 177} x2={CENTER + 177} y2={CENTER + 177} />
              <line x1={CENTER + 177} y1={CENTER - 177} x2={CENTER - 177} y2={CENTER + 177} />
            </g>

            {/* Actual catalog star positions */}
            {stars.map((star) => {
              const point = project(star.altitude, star.azimuth);
              const radius = Math.max(1.1, Math.min(4, 3.6 - star.magnitude * 0.7));

              return (
                <g key={star.name}>
                  {star.magnitude < 1.1 && (
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={radius * 2.3}
                      fill="#dbeafe"
                      opacity="0.15"
                      filter="url(#star-glow)"
                    />
                  )}
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={radius}
                    fill={star.magnitude < 1.1 ? "#ffffff" : "#b9d7ff"}
                    opacity={star.magnitude > 3 ? 0.65 : 0.95}
                  />
                  {showStarNames &&
                    star.magnitude < 1.5 &&
                    point.x > 35 &&
                    point.x < SIZE - 35 &&
                    point.y > 30 &&
                    point.y < SIZE - 25 && (
                      <text
                        x={point.x + 7}
                        y={point.y - 7}
                        fill="#94a3b8"
                        fontSize="10"
                      >
                        {star.name}
                      </text>
                    )}
                </g>
              );
            })}

            {/* Constellation connections follow the catalog stars */}
            {showConstellations &&
              constellationSegments.map((segment) => {
                const p1 = project(segment.from.altitude, segment.from.azimuth);
                const p2 = project(segment.to.altitude, segment.to.azimuth);

                return (
                  <line
                    key={`${segment.constellation}-${segment.from.name}-${segment.to.name}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#6d91c4"
                    strokeWidth="1.1"
                    opacity="0.55"
                  />
                );
              })}

            {/* Recommended targets are highlighted separately */}
            {visibleTargets.map((target) => {
              const point = project(target.altitude, target.azimuth);
              const isSelected = target.id === selectedId;

              return (
                <g
                  key={target.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${target.name}`}
                  aria-pressed={isSelected}
                  className="cursor-pointer"
                  onClick={() => setSelectedId(target.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(target.id);
                    }
                  }}
                >
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="12"
                    fill="transparent"
                  />
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={isSelected ? 8 : 5}
                    fill="#38bdf8"
                    fillOpacity="0.22"
                    stroke="#38bdf8"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r="2"
                    fill="#ffffff"
                  />
                  <text
                    x={point.x + 9}
                    y={point.y - 9}
                    fontSize="11"
                    fill="#7dd3fc"
                    stroke="#050914"
                    strokeWidth="3"
                    paintOrder="stroke"
                  >
                    {target.name}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Compass labels */}
          <g
            fill="#cbd5e1"
            fontSize="14"
            fontWeight="600"
            textAnchor="middle"
          >
            <text x={CENTER} y="19">N</text>
            <text x={SIZE - 15} y={CENTER + 5}>E</text>
            <text x={CENTER} y={SIZE - 10}>S</text>
            <text x="15" y={CENTER + 5}>W</text>
          </g>

          <g fill="#64748b" fontSize="10">
            <text x={CENTER + 6} y={CENTER - 78}>30°</text>
            <text x={CENTER + 6} y={CENTER - 36}>60°</text>
            <text x={CENTER + 6} y={CENTER - 7}>90°</text>
          </g>

          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke="#64748b"
            strokeWidth="1.5"
          />
        </svg>

        <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-slate-400">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-white" />
            Catalog star
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            Recommended target
          </span>
          <span className="flex items-center gap-2">
            <span className="h-px w-4 bg-blue-300" />
            Constellation line
          </span>
        </div>
      </div>

      <div className="border-t border-slate-800 px-5 py-4 sm:px-6">
        {selected ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-white">{selected.name}</h3>
                <p className="mt-1 text-sm capitalize text-slate-400">
                  {selected.type}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="text-sm text-slate-400 hover:text-white"
              >
                Clear selection
              </button>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <div>
                <p className="text-xs text-slate-500">Altitude</p>
                <p className="mt-1 font-medium">
                  {selected.altitude.toFixed(1)}°
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Azimuth</p>
                <p className="mt-1 font-medium">
                  {selected.azimuth.toFixed(1)}°
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Score</p>
                <p className="mt-1 font-medium text-sky-400">
                  {selected.score === undefined
                    ? "—"
                    : `${Math.round(selected.score)}/100`}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-400">
            Select a highlighted target on the chart to inspect its observing score.
          </p>
        )}

        {visibleTargets.length === 0 && (
          <p className="mt-3 text-sm text-slate-400">
            No recommended targets are currently above the horizon.
          </p>
        )}
      </div>
    </section>
  );
}
