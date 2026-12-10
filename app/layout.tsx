
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import AppNavigation from "@/components/AppNavigation";
import { ObservatoryProvider } from "@/context/ObservatoryContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AstroLens",
  description:
    "Discover what you can realistically observe in the night sky from your location.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`dark ${geistSans.variable} ${geistMono.variable} min-h-full antialiased`}
    >
      <body className="min-h-screen flex flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded-lg focus:bg-observatory-900 focus:px-3 focus:py-2 focus:text-sm focus:text-observatory-gold"
        >
          Skip to content
        </a>
        <ObservatoryProvider>
          <AppNavigation />
          <div id="main-content" tabIndex={-1}>
            {children}
          </div>
        </ObservatoryProvider>
      </body>
    </html>
  );
}
