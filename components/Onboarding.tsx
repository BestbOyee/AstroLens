"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";
import { completeOnboarding, useOnboardingStatus } from "@/hooks/useOnboarding";

const STEP_COUNT = 5;

export default function Onboarding() {
  const status = useOnboardingStatus();
  const { setLocation, confirmLocation } = useObservatory();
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
      <div className="w-full max-w-md rounded-2xl border border-observatory-line bg-observatory-900 p-5 shadow-2xl">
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
              Obstructions lower your real horizon
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Trees, walls, and buildings make part of the sky unusable. Scan
              them with the camera, or type heights per direction. Without a
              profile, AstroLens assumes open sky to the horizon.
            </p>
            <p className="mt-2 text-xs text-observatory-muted">
              The scanner is in beta: review every direction before saving.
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

        {step === 3 && (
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
              Motion is optional and can be turned off at any time. Heading
              accuracy depends on the device compass, so a north alignment step
              is built in.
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

        {step === 4 && (
          <div className="mt-2">
            <h2 id="onboarding-title" className="text-xl font-semibold">
              The index is a comparison, not a probability
            </h2>
            <p className="mt-2 text-sm text-observatory-muted">
              Each target gets 0–100 for right now, relative to the others. A
              score of 80 does not mean an 80% chance of seeing it; weather and
              horizon estimates can be wrong.
            </p>
            <p className="mt-2 text-xs text-observatory-muted">
              Every target card lists the factors behind its score.
            </p>
            <Link
              href="/"
              onClick={close}
              autoFocus
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-4 text-sm font-semibold text-observatory-950"
            >
              Show tonight&apos;s sky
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
