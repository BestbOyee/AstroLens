"use client";

import { useSyncExternalStore } from "react";

import {
  clearAllAnnotations,
  clearAnnotation,
  getAnnotationsServerSnapshot,
  getAnnotationsSnapshot,
  importAnnotations,
  saveAnnotation,
  subscribeToAnnotations,
  type StoredAnnotations,
} from "@/lib/accuracyAnnotations";

/**
 * Stored accuracy annotations. Read through `useSyncExternalStore` so the first
 * client render matches the server snapshot and hydration cannot disagree.
 */
export function useAccuracyAnnotations(): {
  annotations: StoredAnnotations;
  save: (id: string, points: { xPercent: number; yPercent: number }[]) => void;
  clear: (id: string) => void;
  clearAll: () => void;
  importAll: (imported: StoredAnnotations) => { added: number };
} {
  const annotations = useSyncExternalStore(
    subscribeToAnnotations,
    getAnnotationsSnapshot,
    getAnnotationsServerSnapshot,
  );

  return {
    annotations,
    save: saveAnnotation,
    clear: clearAnnotation,
    clearAll: clearAllAnnotations,
    importAll: importAnnotations,
  };
}
