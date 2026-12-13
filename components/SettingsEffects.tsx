"use client";

import { useEffect } from "react";

import { useObservatory } from "@/context/ObservatoryContext";

/**
 * Applies accessibility preferences to the document root so every route and
 * portal inherits them. The planetarium reads the same values directly for
 * camera and label behaviour, which CSS cannot reach.
 */
export default function SettingsEffects() {
  const { preferences } = useObservatory();
  const accessibility = preferences.accessibility;

  useEffect(() => {
    const root = document.documentElement;

    root.dataset.textSize = accessibility.textSize;
    root.dataset.contrast = accessibility.highContrast ? "high" : "normal";
    root.dataset.reducedMotion = accessibility.reducedMotion
      ? "true"
      : "false";
    root.dataset.touchTargets = accessibility.largeTouchTargets
      ? "large"
      : "normal";
    root.dataset.labelContrast = accessibility.labelContrast;
  }, [
    accessibility.textSize,
    accessibility.highContrast,
    accessibility.reducedMotion,
    accessibility.largeTouchTargets,
    accessibility.labelContrast,
  ]);

  return null;
}
