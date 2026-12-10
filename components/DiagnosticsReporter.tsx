"use client";

import { useEffect } from "react";

import { recordDiagnostic } from "@/lib/diagnostics";

/**
 * Records uncaught errors and rejected promises so a beta tester can export
 * them from Settings. Route-level render errors are recorded by `app/error.tsx`
 * instead, because this listener never sees them.
 */
export default function DiagnosticsReporter() {
  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      // Resource load failures (images, chunks) arrive here with no `error`
      // object and a generic message; the app already shows those states.
      if (!event.error && !event.message) return;

      recordDiagnostic("window-error", event.error ?? event.message);
    };

    const handleRejection = (event: PromiseRejectionEvent) => {
      recordDiagnostic("unhandled-rejection", event.reason);
    };

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);

    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  return null;
}
