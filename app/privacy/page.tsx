import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Data and limitations · AstroLens",
  description:
    "What AstroLens stores on your device, what leaves it, and the limits of its predictions.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
        Data &amp; limitations
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
        What AstroLens knows, and what it does not
      </h1>

      <section className="mt-6 space-y-2">
        <h2 className="text-lg font-semibold">Stays on this device</h2>
        <p className="text-sm text-observatory-muted">
          Observatory settings, saved observing sites, horizon profiles, camera
          calibration, telescope choice, saved targets, journal entries, and the
          error log are all kept in this browser&apos;s local storage. There are
          no accounts and no sync. Settings → Data &amp; privacy can export or
          delete everything.
        </p>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-lg font-semibold">Leaves this device</h2>
        <ul className="space-y-2 text-sm text-observatory-muted">
          <li>
            <span className="text-observatory-text">Open-Meteo</span> receives
            your latitude and longitude (rounded to roughly 1 km) to return the
            local weather forecast. Without it, scores fall back to clear-sky
            assumptions.
          </li>
          <li>
            <span className="text-observatory-text">A public TLE mirror</span>{" "}
            serves satellite orbital elements. It receives a satellite id, not
            your location.
          </li>
          <li>
            <span className="text-observatory-text">Hugging Face</span> serves the
            segmentation model on the first horizon scan (~25 MB of weights and
            runtime).
          </li>
        </ul>
        <p className="text-sm text-observatory-muted">
          There is no analytics, no advertising, no account system, and no
          automatic error reporting.
        </p>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-lg font-semibold">Known limitations</h2>
        <ul className="space-y-2 text-sm text-observatory-muted">
          <li>
            The 0–100 index is a <em>comparative</em> suitability score for the
            current conditions. It is not a probability of seeing an object.
          </li>
          <li>
            Weather is a forecast from a regional model, not a measurement of your
            sky, and clouds move.
          </li>
          <li>
            The Bortle class is chosen by you. It affects how faint a target may
            be, and it is not measured on site.
          </li>
          <li>
            A measured horizon carries an uncertainty of a degree or more. The
            scanner is in beta: its detection accuracy has not been validated
            against labeled field photographs, so review every direction before
            saving. Geometric blockage always scores zero.
          </li>
          <li>
            Satellite passes depend on the age of the orbital elements; a stale
            TLE shifts pass times.
          </li>
          <li>
            Event dates and times come from published approximations and are
            rounded to the day where the source is.
          </li>
          <li>
            Clock times are shown in your device&apos;s time zone, even if the
            observatory is somewhere else.
          </li>
        </ul>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-lg font-semibold">Browsers and devices</h2>
        <p className="text-sm text-observatory-muted">
          AstroLens targets current Chrome, Safari, and Firefox on desktop and
          mobile. The planetarium needs WebGL2; on a browser without it the sky
          view explains the limitation and the rest of AstroLens still works.
          Camera, device orientation, and geolocation require HTTPS (or
          localhost) and a browser that exposes them — every one of those
          features has a manual alternative.
        </p>
      </section>

      <div className="mt-8 flex flex-wrap gap-2">
        <Link
          href="/settings#data"
          className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950"
        >
          Data controls
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-text"
        >
          Back to tonight
        </Link>
      </div>
    </main>
  );
}
