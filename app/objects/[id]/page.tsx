import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { astronomicalObjects } from "@/data/objects";
import ObjectCatalogData from "@/components/ObjectCatalogData";
import ObjectVisibility from "@/components/ObjectVisibility";

export function generateStaticParams() {
  return astronomicalObjects.map(({ id }) => ({ id }));
}

// Every element on this page comes from the route's `id`, so there is no shared
// shell to prefetch. Opt the segment out of instant-navigation validation
// instead of wrapping the whole page in a Suspense fallback.
export const instant = false;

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

      <ObjectCatalogData object={object} />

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
