import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plan · AstroLens",
  description:
    "Build an observing schedule, check upcoming astronomical events, and find satellite passes for your site.",
};

export default function PlanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
