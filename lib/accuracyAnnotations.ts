/**
 * Browser storage for accuracy-benchmark annotations.
 *
 * The /accuracy page used to lose every hand-drawn skyline on reload, so the
 * labelled set could only survive as an exported JSON file. The annotations are
 * now kept in localStorage, keyed by dataset entry id, and read through
 * `useSyncExternalStore` so the first client render still matches the server.
 *
 * Only annotations are stored. Image files, conditions, and notes stay in
 * `public/test-images/accuracy-dataset.json`, because the dataset is the
 * reproducible artifact that belongs in the repository.
 */

import type { SkylineBoundaryPoint } from "@/lib/skylineDetection";
import { parseBoundaryPoints } from "@/lib/horizonAccuracy";

export const ACCURACY_ANNOTATIONS_STORAGE_KEY =
  "astrolens-accuracy-annotations-v1";

/** A null value is a tombstone: the observer cleared this entry by hand. */
export type StoredAnnotations = Record<
  string,
  SkylineBoundaryPoint[] | null
>;

/** Max entries accepted from storage; guards against a hostile blob. */
const MAX_ENTRIES = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Read a stored record. Every entry is validated on its own and a bad entry is
 * dropped, never the whole record.
 */
export function parseStoredAnnotations(raw: string | null): StoredAnnotations {
  if (!raw) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }

  if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.annotations)) {
    return {};
  }

  const result: StoredAnnotations = {};
  let count = 0;

  for (const [id, value] of Object.entries(parsed.annotations)) {
    if (id.trim().length === 0) continue;
    if (count >= MAX_ENTRIES) break;

    try {
      const points = parseBoundaryPoints(value, `annotations["${id}"]`);
      if (!points && value !== null) continue;
      result[id] = points;
      count += 1;
    } catch {
      continue;
    }
  }

  return result;
}

export function serializeAnnotations(
  annotations: StoredAnnotations,
): string {
  return JSON.stringify({ version: 1, annotations });
}

/**
 * Merge annotations from an exported dataset file into the stored set.
 *
 * Only entries the stored set does not already have are added, so importing an
 * old export never overwrites work done after it.
 */
export function mergeImportedAnnotations(
  stored: StoredAnnotations,
  imported: StoredAnnotations,
): { merged: StoredAnnotations; added: number } {
  const merged: StoredAnnotations = { ...stored };
  let added = 0;

  for (const [id, points] of Object.entries(imported)) {
    if (id in merged) continue;
    merged[id] = points;
    added += 1;
  }

  return { merged, added };
}

export function removeAnnotation(
  annotations: StoredAnnotations,
  id: string,
): StoredAnnotations {
  if (!(id in annotations)) return annotations;

  const next = { ...annotations };
  delete next[id];
  return next;
}

// --- external store -------------------------------------------------------

const listeners = new Set<() => void>();

let cachedRaw: string | null | undefined;
let cachedValue: StoredAnnotations = {};

function read(): StoredAnnotations {
  const raw =
    typeof window === "undefined"
      ? null
      : window.localStorage.getItem(ACCURACY_ANNOTATIONS_STORAGE_KEY);

  if (raw === cachedRaw) return cachedValue;

  cachedRaw = raw;
  cachedValue = parseStoredAnnotations(raw);
  return cachedValue;
}

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeToAnnotations(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Server snapshot: no storage, so the first render has no annotations. */
export function getAnnotationsServerSnapshot(): StoredAnnotations {
  return NO_ANNOTATIONS;
}

const NO_ANNOTATIONS: StoredAnnotations = {};

export function getAnnotationsSnapshot(): StoredAnnotations {
  return read();
}

function write(annotations: StoredAnnotations): void {
  if (typeof window === "undefined") return;

  try {
    if (Object.keys(annotations).length === 0) {
      window.localStorage.removeItem(ACCURACY_ANNOTATIONS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        ACCURACY_ANNOTATIONS_STORAGE_KEY,
        serializeAnnotations(annotations),
      );
    }
  } catch {
    // A full or disabled storage must not break annotation work in memory.
  }

  cachedRaw = undefined;
  emit();
}

export function saveAnnotation(
  id: string,
  points: SkylineBoundaryPoint[],
): void {
  write({ ...read(), [id]: points });
}

export function clearAnnotation(id: string): void {
  write(removeAnnotation(read(), id));
}

export function clearAllAnnotations(): void {
  write({});
}

export function importAnnotations(
  imported: StoredAnnotations,
): { added: number } {
  const { merged, added } = mergeImportedAnnotations(read(), imported);
  write(merged);
  return { added };
}
