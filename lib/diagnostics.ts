/**
 * A deliberately small, device-local error log.
 *
 * AstroLens has no backend, so a beta tester cannot send a stack trace to a
 * server. Instead the app keeps the last few failures in `localStorage` and the
 * tester can export them as a JSON file when reporting a bug. Nothing is
 * uploaded automatically, and nothing about the observer is recorded: no
 * coordinates, no horizon profile, no journal text, no saved objects.
 */

const STORAGE_KEY = "astrolens-diagnostics-v1";
const MAX_ENTRIES = 20;
const MAX_MESSAGE_LENGTH = 400;
const MAX_STACK_LINES = 6;

export type DiagnosticKind = "route-error" | "window-error" | "unhandled-rejection";

export interface DiagnosticEntry {
  id: string;
  /** ISO timestamp, from the device clock. */
  at: string;
  kind: DiagnosticKind;
  message: string;
  stack: string | null;
  /** Route path only. Query strings are dropped so no coordinates leak. */
  path: string | null;
  online: boolean;
  userAgent: string;
  viewport: string | null;
}

function safePath(): string | null {
  if (typeof window === "undefined") return null;
  // Query strings can carry observatory state; keep only the pathname.
  return window.location.pathname;
}

function describe(error: unknown): { message: string; stack: string | null } {
  if (error instanceof Error) {
    return {
      message: error.message.slice(0, MAX_MESSAGE_LENGTH),
      stack: error.stack
        ? error.stack.split("\n").slice(1, MAX_STACK_LINES).join("\n").slice(0, 1200)
        : null,
    };
  }

  if (typeof error === "string") {
    return { message: error.slice(0, MAX_MESSAGE_LENGTH), stack: null };
  }

  try {
    return {
      message: JSON.stringify(error).slice(0, MAX_MESSAGE_LENGTH),
      stack: null,
    };
  } catch {
    return { message: "Unprintable error value", stack: null };
  }
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function readDiagnostics(): DiagnosticEntry[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((entry): entry is DiagnosticEntry => {
      if (!entry || typeof entry !== "object") return false;
      const candidate = entry as Partial<DiagnosticEntry>;
      return (
        typeof candidate.id === "string" &&
        typeof candidate.at === "string" &&
        typeof candidate.message === "string"
      );
    });
  } catch {
    return [];
  }
}

/** Append one entry, keeping the newest `MAX_ENTRIES`. Never throws. */
export function recordDiagnostic(
  kind: DiagnosticKind,
  error: unknown,
): DiagnosticEntry | null {
  if (typeof window === "undefined") return null;

  const { message, stack } = describe(error);

  const entry: DiagnosticEntry = {
    id: createId(),
    at: new Date().toISOString(),
    kind,
    message,
    stack,
    path: safePath(),
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    userAgent: typeof navigator === "undefined" ? "unknown" : navigator.userAgent,
    viewport:
      typeof window === "undefined"
        ? null
        : `${window.innerWidth}×${window.innerHeight}`,
  };

  try {
    const next = [...readDiagnostics(), entry].slice(-MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be full or blocked (private mode). The caller still gets the
    // entry back, and the app keeps running.
  }

  return entry;
}

export function clearDiagnostics(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do: the entry is device-local and optional.
  }
}

export function diagnosticsFilename(now: Date = new Date()): string {
  return `astrolens-diagnostics-${now.toISOString().slice(0, 10)}.json`;
}

/** The JSON payload a tester can attach to a bug report. */
export function buildDiagnosticsExport(
  now: Date = new Date(),
): string {
  return JSON.stringify(
    {
      app: "AstroLens",
      exportedAt: now.toISOString(),
      note: "Device-local error log. Contains no location, horizon, journal, or saved-object data.",
      entries: readDiagnostics(),
    },
    null,
    2,
  );
}
