import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { astronomicalObjects } from "@/data/objects";
import ObjectVisibility from "@/components/ObjectVisibility";
import { describeAngularSize } from "@/lib/targetMetadata";

export function generateStaticParams() {
  return astronomicalObjects.map(({ id }) => ({ id }));
}

type ObjectPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: ObjectPageProps): Promise<Metadata> {
  const { id } = await params;
  const object = astronomicalObjects.find((entry) => entry.id === id);

  return { title: object ? `${object.name} · AstroLens` : "Object · AstroLens" };
}

export default async function ObjectPage({ params }: ObjectPageProps) {
  const { id } = await params;
  const object = astronomicalObjects.find((entry) => entry.id === id);

  if (!object) {
    notFound();
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-4 px-3 py-5 sm:px-6 sm:py-8">
      <header className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-observatory-gold">
          {object.type}
          {object.magnitude !== undefined
            ? ` · ${object.magnitudeBand ?? "V"} ${object.magnitude.toFixed(1)}`
            : ""}
          {object.constellation ? ` · ${object.constellation}` : ""}
        </p>
        {/* Object pages keep the catalog description plus live visibility. */}
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {object.name}
        </h1>
        <p className="text-sm leading-6 text-observatory-muted">
          {object.description ?? "No catalog description for this object."}
        </p>
      </header>

      <ObjectVisibility object={object} />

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
              <dt className="text-[11px] text-observatory-muted">
                Designations
              </dt>
              <dd className="mt-0.5 font-medium">
                {object.catalogIds.join(" · ")}
              </dd>
            </div>
          )}
          {object.constellation && (
            <div>
              <dt className="text-[11px] text-observatory-muted">
                Constellation
              </dt>
              <dd className="mt-0.5 font-medium">{object.constellation}</dd>
            </div>
          )}
          {object.angularWidthArcminutes !== undefined && (
            <div>
              <dt className="text-[11px] text-observatory-muted">
                Angular size
              </dt>
              <dd className="mt-0.5 font-medium tabular-nums">
                {describeAngularSize(object) ?? "—"}
              </dd>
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
              <dt className="text-[11px] text-observatory-muted">
                Declination
              </dt>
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

      <p className="text-[11px] text-observatory-muted">
        Positions are refracted and recomputed each minute for your saved
        location.{" "}
        <Link
          href="/settings#location"
          className="underline underline-offset-2 hover:text-observatory-text"
        >
          Change location
        </Link>
        .
      </p>
    </main>
  );
}
