import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sky · AstroLens",
  description:
    "A live chart and 3D dome of everything above your horizon, with the same computed positions and scores.",
};

export default function SkyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
