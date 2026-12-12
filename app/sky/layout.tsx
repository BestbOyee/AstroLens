import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sky · AstroLens",
  description:
    "A 3D planetarium of the whole celestial sphere, with computed positions, your measured horizon, and tonight's scores.",
};

export default function SkyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
