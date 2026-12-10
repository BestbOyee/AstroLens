import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Settings · AstroLens",
  description:
    "Observatory location, light pollution, equipment, horizon profile, and local data controls.",
  robots: { index: false, follow: false },
};

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
