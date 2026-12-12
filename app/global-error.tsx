"use client";

import { useEffect } from "react";

import { recordDiagnostic } from "@/lib/diagnostics";

/**
 * Replaces the root layout when the layout itself fails, so it must render its
 * own document, theme class, and inline styles. Kept dependency-free on purpose:
 * the failure may be in the font, provider, or navigation code above it.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    recordDiagnostic("route-error", error);
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: "#080d19",
          color: "#e7edf6",
          fontFamily:
            "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
          padding: "48px 20px",
        }}
      >
        <main style={{ maxWidth: 560, margin: "0 auto" }}>
          <p
            style={{
              margin: 0,
              fontSize: 11,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: "#d8b56f",
            }}
          >
            AstroLens
          </p>
          <h1 style={{ margin: "8px 0 0", fontSize: 26, letterSpacing: "-0.01em" }}>
            The app could not start
          </h1>
          <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.6, color: "#8da1b8" }}>
            Saved data in this browser has not been touched. Reload the page; if
            that fails, open AstroLens in a new tab.
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 24 }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{
                minHeight: 44,
                padding: "0 18px",
                borderRadius: 999,
                border: "none",
                background: "#d8b56f",
                color: "#080d19",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <a
              href="/sky"
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 44,
                padding: "0 18px",
                borderRadius: 999,
                border: "1px solid #26384c",
                color: "#e7edf6",
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              Open the planetarium
            </a>
          </div>

          <p
            style={{
              marginTop: 32,
              fontSize: 11,
              lineHeight: 1.5,
              color: "#8da1b8",
              wordBreak: "break-word",
            }}
          >
            {error instanceof Error ? error.message : String(error)}
          </p>
        </main>
      </body>
    </html>
  );
}
