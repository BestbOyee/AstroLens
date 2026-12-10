"use client";

import Link from "next/link";
import { useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";

/**
 * Shown until the observer picks a location. The app ships with New York as a
 * placeholder, and presenting that as "your sky" is the single most misleading
 * thing it can do, so this stays until a real location is chosen.
 */
export default function SetupPrompt() {
  const { locationConfirmed, settingsLoaded, setLocation, confirmLocation } =
    useObservatory();
  const [state, setState] = useState<"idle" | "loading">("idle");
  const [error, setError] = useState("");

  if (!settingsLoaded || locationConfirmed) return null;

  const useDeviceLocation = () => {
    if (!("geolocation" in navigator)) {
      setError("This browser has no location support. Enter coordinates instead.");
      return;
    }

    setState("loading");
    setError("");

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
        setState("idle");
      },
      (geoError) => {
        setState("idle");
        setError(
          geoError.code === 1
            ? "Permission denied. Enter coordinates in Settings."
            : "Location unavailable. Enter coordinates in Settings.",
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  return (
    <section
      aria-labelledby="setup-prompt-title"
      className="rounded-xl border border-observatory-gold/50 bg-observatory-gold/10 p-3"
    >
      <h2 id="setup-prompt-title" className="text-sm font-semibold">
        Set your observing location
      </h2>
      <p className="mt-1 text-xs text-observatory-muted">
        Everything below is calculated for New York until you do. That is a
        placeholder, not your sky.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={useDeviceLocation}
          disabled={state === "loading"}
          className="inline-flex min-h-11 items-center rounded-full bg-observatory-gold px-3 text-xs font-semibold text-observatory-950 disabled:opacity-60"
        >
          {state === "loading" ? "Locating…" : "Use my location"}
        </button>
        <Link
          href="/settings#location"
          className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 text-xs font-medium text-observatory-text"
        >
          Enter coordinates
        </Link>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs text-amber-300">
          {error}
        </p>
      )}
    </section>
  );
}
