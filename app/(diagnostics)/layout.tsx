import type { Metadata } from "next";

/**
 * Developer tooling: these pages download the detection model and print
 * diagnostics. They stay reachable for validation but must not be indexed.
 */
export const metadata: Metadata = {
  title: "Diagnostics · AstroLens",
  robots: { index: false, follow: false },
};

export default function DiagnosticsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
