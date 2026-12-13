"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";
import { completeOnboarding, useOnboardingStatus } from "@/hooks/useOnboarding";
import { TELESCOPES } from "@/data/telescopes";
import type { VisualPreset } from "@/lib/appSettings";
import { formatAperture } from "@/lib/units";

const STEP_COUNT = 7;

const PRESETS: { id: Exclude<VisualPreset, "custom">; label: string; note: string }[] =
  [
    { id: "beginner", label: "Beginner", note: "Clear labels and brighter stars" },
    { id: "observer", label: "Observer", note: "Balanced density and labels" },
    { id: "scientific", label: "Scientific", note: "Faint stars and both grids" },
    { id: "minimal", label: "Minimal", note: "Clean field, few overlays" },
  ];

export default function Onboarding() {
  const status = useOnboardingStatus();
  const {
    setLocation,
    confirmLocation,
    bortleClass,
    setBortleClass,
    telescopeId,
    setTelescopeId,
    preferences,
    updatePreferences,
    applyVisualPreset,
  } = useObservatory();
  const [step, setStep] = useState(0);
  const [geoState, setGeoState] = useState<"idle" | "loading" | "error">(
    "idle",
  );
  const [geoMessage, setGeoMessage] = useState("");

  useEffect(() => {
    if (status !== "open") return;

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") completeOnboarding();
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [status]);

  if (status !== "open") return null;

  const close = () => {
    completeOnboarding();
    setStep(0);
  };

  const useDeviceLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoState("error");
      setGeoMessage(
        "This browser has no location support. Enter coordinates in Settings.",
      );
      return;
    }

    setGeoState("loading");
    setGeoMessage("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          elevation:
            position.coords.altitude !== null &&
            Number.isFinite(position.coords.altitude)
              ? position.coords.altitude
              : 0,
        });
        confirmLocation();
        setGeoState("idle");
        setStep(2);
      },
      (error) => {
        setGeoState("error");
        setGeoMessage(
          error.code === 1
            ? "Permission denied. You can enter coordinates in Settings instead."
            : "Your location could not be read. Enter coordinates in Settings instead.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-observatory-950/80 p-3 backdrop-blur-sm sm:items-center"
    >
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-observatory-line bg-observatory-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-gold">
            Welcome · {step + 1} of {STEP_COUNT}
          </p>
          <button
            type="button"
            onClick={close}
            className="min-h-11 rounded-lg px-2 text-xs font-medium text-observatory-muted hover:text-observatory-text"
          >
            Skip
          </button>
        </div>

        {step === 0 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              See what is actually visible tonight
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              AstroLens combines your location, sky brightness, weather, and a
              horizon you measure to rank what is worth looking at right now.
            </p>
            <ul className="mt-3 space-y-1 text-sm text-observatory-text">
              <li>· Calculations run in this browser, not on a server.</li>
              <li>· Times and positions are computed for your site.</li>
              <li>· Nothing is uploaded unless a feature needs it.</li>
            </ul>
            <p className="mt-3 text-xs text-observatory-muted">
              This takes about a minute. Every step is optional and can be
              changed later in Settings.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              Everything depends on your location
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Altitudes, rise times, and satellite passes are all relative to
              where you stand. AstroLens starts on New York until you set yours.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={useDeviceLocation}
                autoFocus
                disabled={geoState === "loading"}
                className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950 disabled:opacity-60"
              >
                {geoState === "loading" ? "Locating…" : "Use my location"}
              </button>
              <Link
                href="/settings#location"
                onClick={close}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-text"
              >
                Enter coordinates
              </Link>
            </div>

            {geoMessage && (
              <p role="alert" className="mt-3 text-xs text-amber-300">
                {geoMessage}
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              How do you want to look around?
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Manual uses drag and pinch. Motion aims the dome with your phone
              when it has a compass and tilt sensor.
            </p>

            <div className="mt-4 space-y-2">
              {(
                [
                  {
                    id: "manual",
                    label: "Manual controls",
                    note: "Works on every device, no permission needed.",
                  },
                  {
                    id: "motion",
                    label: "Motion when available",
                    note: "Still asks permission; falls back to manual.",
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() =>
                    updatePreferences("navigation", {
                      defaultMode: option.id,
                    })
                  }
                  aria-pressed={
                    preferences.navigation.defaultMode === option.id
                  }
                  className={`block w-full rounded-xl border px-3 py-2 text-left ${
                    preferences.navigation.defaultMode === option.id
                      ? "border-observatory-gold/60 bg-observatory-gold/10"
                      : "border-observatory-line bg-observatory-950/40"
                  }`}
                >
                  <span className="block text-sm font-medium text-observatory-text">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-observatory-muted">
                    {option.note}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              How dark is your sky?
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Bortle 1 is a pristine dark site; 9 is an inner city. This only
              changes how faint a target can be, not the measured weather.
            </p>

            <label
              htmlFor="onboarding-bortle"
              className="mt-4 block text-sm font-medium text-observatory-text"
            >
              Light pollution
              <select
                id="onboarding-bortle"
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

            <p className="mt-4 text-sm font-medium text-observatory-text">
              Visual preset
            </p>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyVisualPreset(preset.id)}
                  aria-pressed={
                    preferences.planetarium.preset === preset.id
                  }
                  className={`rounded-lg border px-2 py-2 text-left ${
                    preferences.planetarium.preset === preset.id
                      ? "border-observatory-gold/60 bg-observatory-gold/10"
                      : "border-observatory-line bg-observatory-950/40"
                  }`}
                >
                  <span className="block text-xs font-semibold text-observatory-text">
                    {preset.label}
                  </span>
                  <span className="mt-0.5 block text-[10px] leading-4 text-observatory-muted">
                    {preset.note}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              Add a telescope if you have one
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Optional. Equipment changes suitability and framing estimates;
              without it, targets are rated for the naked eye.
            </p>

            <label
              htmlFor="onboarding-telescope"
              className="mt-4 block text-sm font-medium text-observatory-text"
            >
              Telescope
              <select
                id="onboarding-telescope"
                value={telescopeId ?? "naked-eye"}
                onChange={(event) =>
                  setTelescopeId(
                    event.target.value === "naked-eye"
                      ? null
                      : event.target.value,
                  )
                }
                className="mt-1 min-h-11 w-full rounded-lg border border-observatory-line bg-observatory-950 px-3 text-base text-observatory-text"
              >
                <option value="naked-eye">No telescope (naked eye)</option>
                {TELESCOPES.map((telescope) => (
                  <option key={telescope.id} value={telescope.id}>
                    {telescope.name} ·{" "}
                    {formatAperture(
                      telescope.apertureMm,
                      preferences.units.aperture,
                    )}
                  </option>
                ))}
              </select>
            </label>

            <p className="mt-3 text-xs text-observatory-muted">
              These are representative profiles, not verified product listings.
              You can change or remove this later.
            </p>
          </div>
        )}

        {step === 5 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              Obstructions lower your real horizon
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Trees, walls, and buildings make part of the sky unusable. Scan
              them with the camera, or type heights per direction. Without a
              profile, AstroLens assumes open sky to the horizon.
            </p>
            <p className="mt-2 text-xs text-observatory-muted">
              The scanner is in beta: review every direction before saving.
              Each saved site keeps its own horizon.
            </p>
            <Link
              href="/settings#horizon"
              onClick={close}
              autoFocus
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950"
            >
              Set up a horizon
            </Link>
          </div>
        )}

        {step === 6 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              Look around a complete sky
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              The Sky view is a 3D planetarium, not a flat chart. Drag to look,
              pinch to zoom, and on a phone use Enable motion to aim the dome
              with the compass and tilt. Your measured horizon stays fixed
              while the camera moves; sky below it is drawn dimmed, not hidden.
            </p>
            <p className="mt-2 text-xs text-observatory-muted">
              Appearance, units, and accessibility can be changed at any time
              in Settings. Nothing here is required to use the planetarium.
            </p>
            <Link
              href="/sky"
              onClick={close}
              className="mt-4 inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-sm font-medium text-observatory-text"
            >
              Open the planetarium
            </Link>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStep((current) => Math.max(0, current - 1))}
            disabled={step === 0}
            className="min-h-11 rounded-lg px-2 text-xs font-medium text-observatory-muted disabled:opacity-30"
          >
            Back
          </button>

          <div className="flex items-center gap-2">
            <Link
              href="/privacy"
              onClick={close}
              className="text-[11px] text-observatory-muted underline underline-offset-2"
            >
              Data &amp; privacy
            </Link>
            {step < STEP_COUNT - 1 && (
              <button
                type="button"
                onClick={() => setStep((current) => current + 1)}
                className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-4 text-xs font-medium text-observatory-text"
              >
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
