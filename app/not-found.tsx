import Link from "next/link";

export const metadata = {
  title: "Not found · AstroLens",
};

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-14">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        That page is not in the catalog
      </h1>
      <p className="mt-3 text-sm text-observatory-muted">
        The link may be out of date. Everything in AstroLens lives in four views:
        tonight&apos;s sky, the planetarium, the planner, and the journal.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950"
        >
          Tonight
        </Link>
        <Link
          href="/sky"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-text"
        >
          Planetarium
        </Link>
        <Link
          href="/settings"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-muted"
        >
          Settings
        </Link>
      </div>
    </main>
  );
}
