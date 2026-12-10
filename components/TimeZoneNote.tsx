"use client";

import { useSyncExternalStore } from "react";

import { useObservatory } from "@/context/ObservatoryContext";

/**
 * Device UTC offset in hours, read once outside of render. Next 16 rejects
 * `new Date()` inside a client component during prerendering because the value
 * would differ between server and client.
 */
let deviceOffsetHours: number | null = null;

function getDeviceOffsetHours(): number {
  deviceOffsetHours ??= -new Date().getTimezoneOffset() / 60;
  return deviceOffsetHours;
}

function getServerOffsetHours(): null {
  return null;
}

function subscribe(): () => void {
  return () => {};
}

/**
 * Every clock time in the app is rendered with the device's own time zone. That
 * is correct for an observer standing at their site, but wrong-looking when the
 * observatory is somewhere else, so say so instead of quietly implying local
 * site time.
 */
export default function TimeZoneNote() {
  const { location } = useObservatory();
  const offset = useSyncExternalStore(
    subscribe,
    getDeviceOffsetHours,
    getServerOffsetHours,
  );

  if (offset === null) return null;

  const siteOffsetEstimateHours = location.longitude / 15;

  // Signed smallest difference between the two offsets, in [-12, 12).
  const rawDifference = siteOffsetEstimateHours - offset;
  const differenceHours = ((((rawDifference + 12) % 24) + 24) % 24) - 12;

  if (Math.abs(differenceHours) < 2) return null;

  const rounded = Math.round(Math.abs(differenceHours));

  return (
    <p className="rounded-lg border border-observatory-line bg-observatory-900 px-3 py-2 text-xs text-observatory-muted">
      Times are shown in your device&apos;s time zone. This observatory is about{" "}
      {rounded} hour{rounded === 1 ? "" : "s"} away from it, so local night there
      falls at a different clock time.
    </p>
  );
}
