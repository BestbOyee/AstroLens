"use client";

import { useObservatory } from "@/context/ObservatoryContext";
import { describeAngularSize } from "@/lib/targetMetadata";
import type { AstronomicalObject } from "@/types/astronomy";

/**
 * Catalog facts for an object page. Kept client-side so the observer's unit
 * preference applies without turning the whole page into a client component.
 */
export default function ObjectCatalogData({
  object,
}: {
  object: AstronomicalObject;
}) {
  const { preferences } = useObservatory();
  const angularSize = describeAngularSize(
    object,
    preferences.units.angularSize,
  );

  return (
    <section
      aria-label="Catalog data"
      className="rounded-xl border border-observatory-line bg-observatory-900 p-4"
    >
      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-observatory-muted">
        Catalog data
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
        {object.catalogIds && object.catalogIds.length > 0 && (
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-[11px] text-observatory-muted">Designations</dt>
            <dd className="mt-0.5 font-medium">
              {object.catalogIds.join(" · ")}
            </dd>
          </div>
        )}
        {object.constellation && (
          <div>
            <dt className="text-[11px] text-observatory-muted">Constellation</dt>
            <dd className="mt-0.5 font-medium">{object.constellation}</dd>
          </div>
        )}
        {angularSize && (
          <div>
            <dt className="text-[11px] text-observatory-muted">Angular size</dt>
            <dd className="mt-0.5 font-medium tabular-nums">{angularSize}</dd>
          </div>
        )}
        {object.rightAscension !== undefined && (
          <div>
            <dt className="text-[11px] text-observatory-muted">
              Right ascension
            </dt>
            <dd className="mt-0.5 font-medium tabular-nums">
              {object.rightAscension.toFixed(4)} h (J2000)
            </dd>
          </div>
        )}
        {object.declination !== undefined && (
          <div>
            <dt className="text-[11px] text-observatory-muted">Declination</dt>
            <dd className="mt-0.5 font-medium tabular-nums">
              {object.declination.toFixed(3)}° (J2000)
            </dd>
          </div>
        )}
        {object.dataSource && (
          <div>
            <dt className="text-[11px] text-observatory-muted">Source</dt>
            <dd className="mt-0.5 font-medium">{object.dataSource}</dd>
          </div>
        )}
      </dl>
      {object.aliases && object.aliases.length > 0 && (
        <p className="mt-3 text-[11px] leading-5 text-observatory-muted">
          Also catalogued as {object.aliases.join(", ")}.
        </p>
      )}
    </section>
  );
}
