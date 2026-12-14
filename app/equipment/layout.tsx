import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Equipment · AstroLens",
  description:
    "Browse a curated astronomy equipment catalog, keep your own equipment list, and save observing setups.",
};

export default function EquipmentLayout({ children }: { children: ReactNode }) {
  return children;
}
