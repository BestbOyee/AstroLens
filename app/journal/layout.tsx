import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Journal · AstroLens",
  description:
    "Saved targets and observation records, stored only in this browser.",
};

export default function JournalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
