"use client";

import { useSyncExternalStore } from "react";

function subscribe(listener: () => void): () => void {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);

  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

function getSnapshot(): boolean {
  return navigator.onLine;
}

/** The server has no way to know; assume online so nothing flashes. */
function getServerSnapshot(): boolean {
  return true;
}

/**
 * A single line so a dropped connection is not confused with a broken app:
 * everything computed locally keeps working, and only the network-backed parts
 * wait for a connection.
 */
export default function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  if (online) return null;

  return (
    <p
      role="status"
      className="border-b border-amber-500/40 bg-amber-950/60 px-3 py-2 text-center text-xs text-amber-200"
    >
      Offline — the chart, scores, and saved data still work. Weather and
      satellite passes will refresh when you reconnect.
    </p>
  );
}
