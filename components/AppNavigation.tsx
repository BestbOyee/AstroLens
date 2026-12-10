"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useObservatory } from "@/context/ObservatoryContext";

const navigationItems: {
  href: string;
  label: string;
  icon: string;
}[] = [
  { href: "/", label: "Home", icon: "⌂" },
  { href: "/sky", label: "Sky", icon: "✧" },
  { href: "/plan", label: "Plan", icon: "▤" },
  { href: "/journal", label: "Journal", icon: "✎" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";

  // Settings is part of the sky's configuration, so it keeps the Sky tab lit.
  if (href === "/sky") {
    return (
      pathname === "/sky" ||
      pathname.startsWith("/sky/") ||
      pathname.startsWith("/settings")
    );
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavigationLinks({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();

  return (
    <>
      {navigationItems.map((item) => {
        const active = isActive(pathname, item.href);

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={
              mobile
                ? `flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium transition-colors ${
                    active ? "text-observatory-gold" : "text-observatory-muted"
                  }`
                : `rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-observatory-900 text-observatory-gold"
                      : "text-observatory-muted hover:bg-observatory-900 hover:text-observatory-text"
                  }`
            }
          >
            {mobile && (
              <span aria-hidden="true" className="text-xl leading-none">
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

function SettingsLink({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const active = pathname.startsWith("/settings");

  return (
    <Link
      href="/settings"
      aria-label="Settings"
      aria-current={active ? "page" : undefined}
      className={
        mobile
          ? `flex min-h-11 min-w-11 items-center justify-center rounded-md text-observatory-muted ${
              active ? "text-observatory-gold" : ""
            }`
          : `flex min-h-11 min-w-11 items-center justify-center rounded-lg text-observatory-muted hover:bg-observatory-900 hover:text-observatory-text ${
              active ? "text-observatory-gold" : ""
            }`
      }
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        className="h-5 w-5"
      >
        <circle cx="12" cy="12" r="3.2" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </svg>
    </Link>
  );
}

export default function AppNavigation() {
  const { location } = useObservatory();

  return (
    <>
      {/* Mobile top bar: identity, current location, settings. */}
      <header className="sticky top-0 z-40 border-b border-observatory-line bg-observatory-950/95 backdrop-blur-sm md:hidden">
        <div className="flex h-12 items-center justify-between gap-2 px-3">
          <Link href="/" className="text-base font-semibold tracking-tight">
            AstroLens
          </Link>

          <div className="flex items-center gap-1">
            <Link
              href="/settings#location"
              className="inline-flex min-h-11 items-center rounded-md px-2 text-[11px] tabular-nums text-observatory-muted hover:text-observatory-text"
            >
              {location.latitude.toFixed(2)}°, {location.longitude.toFixed(2)}°
            </Link>
            <SettingsLink mobile />
          </div>
        </div>
      </header>

      {/* Desktop navigation */}
      <header className="sticky top-0 z-40 hidden border-b border-observatory-line bg-observatory-950/95 text-observatory-text backdrop-blur-sm md:block">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link
            href="/"
            className="text-xl font-bold tracking-tight text-observatory-text"
          >
            AstroLens
          </Link>

          <nav aria-label="Main navigation" className="flex items-center gap-1">
            <NavigationLinks />
            <SettingsLink />
          </nav>
        </div>
      </header>

      {/* Mobile bottom navigation: four primary destinations only. */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-50 flex border-t border-observatory-line bg-observatory-950/95 text-observatory-text shadow-[0_-4px_20px_rgba(0,0,0,0.35)] backdrop-blur-sm md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <NavigationLinks mobile />
      </nav>
    </>
  );
}
