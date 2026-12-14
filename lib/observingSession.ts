/**
 * Observing sessions.
 *
 * A session is a saved snapshot of a plan plus the observer's results. It
 * stores the object name and type at save time, so history stays readable if
 * the catalog changes later. Scores and visibility are never stored as live
 * truth: the schedule is rebuilt from the current conditions, and only the
 * observer's status, notes, and manual additions are preserved.
 *
 * Storage is versioned. Parsing validates every field independently, drops
 * unknown object ids, and never throws on malformed data.
 */

import type { SessionPlan } from "@/lib/sessionPlanner";
import type {
  AstronomicalObject,
  HorizonProfile,
  ObserverLocation,
} from "@/types/astronomy";

export const OBSERVING_SESSION_VERSION = 1;
export const OBSERVING_SESSION_LIMIT = 50;
export const SESSION_NOTES_LIMIT = 2000;
export const SESSION_TARGET_NOTES_LIMIT = 500;

export type SessionObjective = "any" | "deep-sky" | "planets" | "moon";

export const SESSION_OBJECTIVES: readonly {
  id: SessionObjective;
  label: string;
  description: string;
}[] = [
  {
    id: "any",
    label: "Any target",
    description: "No category preference.",
  },
  {
    id: "deep-sky",
    label: "Deep sky",
    description: "Galaxies, nebulae, and clusters.",
  },
  {
    id: "planets",
    label: "Planets",
    description: "Solar-system planets.",
  },
  {
    id: "moon",
    label: "Moon",
    description: "The Moon.",
  },
];

export interface SessionFormState {
  /** Local calendar date, yyyy-mm-dd. */
  date: string;
  /** Local start time, HH:mm. */
  startTime: string;
  durationHours: number;
  minAltitude: number;
  objectives: SessionObjective[];
}

export type SessionStatus = "planned" | "active" | "completed";

export type SessionTargetStatus =
  | "planned"
  | "observed"
  | "skipped"
  | "unsuccessful"
  | "saved";

export const SESSION_TARGET_STATUSES: readonly SessionTargetStatus[] = [
  "planned",
  "observed",
  "skipped",
  "unsuccessful",
  "saved",
];

export interface SessionEquipmentSnapshot {
  telescopeId: string | null;
  eyepieceId: string | null;
  gearConfigurationId: string | null;
  /** Human-readable label copied at save time. */
  label: string;
  /** True when no telescope or saved setup was active. */
  generalAssumptions: boolean;
}

export interface SessionTargetRecord {
  objectId: string;
  objectName: string;
  objectType: string;
  plannedStart: string;
  plannedEnd: string;
  score: number;
  rating: string;
  reason: string;
  status: SessionTargetStatus;
  /** Added by the observer rather than the generated schedule. */
  manual: boolean;
  notes: string;
  updatedAt: string;
}

export interface SessionConditionsSnapshot {
  cloudCover: number | null;
  moonIllumination: number | null;
  sunPhase: string | null;
}

/** The inputs the saved schedule was built from, for change explanations. */
export interface SessionPlanInputs {
  start: string;
  end: string;
  latitude: number;
  longitude: number;
  bortleClass: number;
  telescopeId: string | null;
  eyepieceId: string | null;
  gearConfigurationId: string | null;
  horizonPointCount: number;
  minAltitude: number;
  objectives: SessionObjective[];
  cloudCover: number | null;
}

export interface ObservingSession {
  id: string;
  version: 1;
  createdAt: string;
  updatedAt: string;
  /** Local calendar date, yyyy-mm-dd. */
  date: string;
  start: string;
  end: string;
  location: ObserverLocation;
  bortleClass: number;
  equipment: SessionEquipmentSnapshot;
  objectives: SessionObjective[];
  minAltitude: number;
  horizonPointCount: number;
  horizonCoverage: "none" | "partial" | "surveyed";
  status: SessionStatus;
  targets: SessionTargetRecord[];
  notes: string;
  conditions: SessionConditionsSnapshot;
  planInputs: SessionPlanInputs | null;
}

export interface SessionCounts {
  total: number;
  observed: number;
  skipped: number;
  unsuccessful: number;
  saved: number;
  planned: number;
  /** Observed + skipped + unsuccessful. */
  finished: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function readNullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readIso(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Local calendar date for an ISO timestamp. */
export function sessionDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function isSessionObjective(value: unknown): value is SessionObjective {
  return SESSION_OBJECTIVES.some((objective) => objective.id === value);
}

export function isSessionTargetStatus(
  value: unknown,
): value is SessionTargetStatus {
  return SESSION_TARGET_STATUSES.includes(value as SessionTargetStatus);
}

export function isSessionStatus(value: unknown): value is SessionStatus {
  return value === "planned" || value === "active" || value === "completed";
}

/** True when the object matches at least one selected objective. */
export function sessionObjectiveMatches(
  object: Pick<AstronomicalObject, "type">,
  objectives: readonly SessionObjective[],
): boolean {
  if (objectives.length === 0 || objectives.includes("any")) return true;

  return objectives.some((objective) => {
    if (objective === "deep-sky") {
      return (
        object.type === "galaxy" ||
        object.type === "nebula" ||
        object.type === "cluster"
      );
    }
    if (objective === "planets") return object.type === "planet";
    if (objective === "moon") return object.type === "moon";

    return true;
  });
}

/** Filter the catalog for the selected objectives; never mutates the input. */
export function filterObjectsForObjectives(
  objects: readonly AstronomicalObject[],
  objectives: readonly SessionObjective[],
): AstronomicalObject[] {
  return objects.filter((object) =>
    sessionObjectiveMatches(object, objectives),
  );
}

/**
 * Sensible default start: the next half hour during the evening, otherwise
 * 20:00 today (or tomorrow after 23:00). The caller may override it.
 */
export function defaultSessionStart(now: Date): Date {
  const start = new Date(now);
  const hour = start.getHours();

  if (hour >= 18 && hour < 23) {
    start.setSeconds(0, 0);
    start.setMinutes(start.getMinutes() < 30 ? 30 : 0);
    if (start.getMinutes() === 0) start.setHours(start.getHours() + 1);
    return start;
  }

  if (hour >= 23) start.setDate(start.getDate() + 1);
  start.setHours(20, 0, 0, 0);

  return start;
}

/** Parse the form's local date and time into a start instant. */
export function sessionStartFromForm(
  form: Pick<SessionFormState, "date" | "startTime">,
): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(form.date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(form.startTime);
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hours > 23 ||
    minutes > 59
  ) {
    return null;
  }

  const start = new Date(year, month - 1, day, hours, minutes, 0, 0);
  if (
    start.getFullYear() !== year ||
    start.getMonth() !== month - 1 ||
    start.getDate() !== day
  ) {
    return null;
  }

  return start;
}

/** End instant from the start and the selected duration. */
export function sessionEndFromForm(
  form: Pick<SessionFormState, "date" | "startTime" | "durationHours">,
): Date | null {
  const start = sessionStartFromForm(form);
  if (!start) return null;

  const hours = clamp(form.durationHours, 0.5, 24);

  return new Date(start.getTime() + hours * 3_600_000);
}

/** Build a session record from a plan and the observer's choices. */
export function createObservingSession({
  id,
  now,
  start,
  end,
  location,
  bortleClass,
  equipment,
  objectives,
  minAltitude,
  horizonPointCount,
  horizonCoverage,
  targets,
  conditions,
  planInputs,
  notes = "",
}: {
  id: string;
  now: Date;
  start: Date;
  end: Date;
  location: ObserverLocation;
  bortleClass: number;
  equipment: SessionEquipmentSnapshot;
  objectives: SessionObjective[];
  minAltitude: number;
  horizonPointCount: number;
  horizonCoverage: ObservingSession["horizonCoverage"];
  targets: SessionTargetRecord[];
  conditions: SessionConditionsSnapshot;
  planInputs: SessionPlanInputs;
  notes?: string;
}): ObservingSession {
  const timestamp = now.toISOString();

  return {
    id,
    version: OBSERVING_SESSION_VERSION,
    createdAt: timestamp,
    updatedAt: timestamp,
    date: sessionDateKey(start.toISOString()),
    start: start.toISOString(),
    end: end.toISOString(),
    location: { ...location },
    bortleClass: clamp(Math.round(bortleClass), 1, 9),
    equipment,
    objectives: objectives.length > 0 ? [...objectives] : ["any"],
    minAltitude: clamp(minAltitude, 0, 90),
    horizonPointCount: Math.max(0, Math.round(horizonPointCount)),
    horizonCoverage,
    status: "planned",
    targets,
    notes: notes.slice(0, SESSION_NOTES_LIMIT),
    conditions,
    planInputs,
  };
}

/** One record per scheduled entry, with a planned status. */
export function sessionTargetsFromPlan(
  plan: SessionPlan,
  now: Date = new Date(),
): SessionTargetRecord[] {
  const timestamp = now.toISOString();

  return plan.entries.map((entry) => ({
    objectId: entry.object.id,
    objectName: entry.object.name,
    objectType: entry.object.type,
    plannedStart: entry.start.toISOString(),
    plannedEnd: entry.end.toISOString(),
    score: entry.score,
    rating: entry.rating,
    reason: entry.reason,
    status: "planned",
    manual: false,
    notes: "",
    updatedAt: timestamp,
  }));
}

/**
 * Merge a freshly generated schedule with the saved records.
 *
 * The observer's status, notes, and manual flag always win. A target that
 * dropped out of the new plan is kept when it was added manually or already
 * has a result, so completed observations are never silently removed.
 */
export function mergeSessionTargets(
  existing: readonly SessionTargetRecord[],
  planned: readonly SessionTargetRecord[],
): SessionTargetRecord[] {
  const existingById = new Map(
    existing.map((record) => [record.objectId, record]),
  );
  const plannedIds = new Set(planned.map((record) => record.objectId));

  const merged = planned.map((record) => {
    const previous = existingById.get(record.objectId);
    if (!previous) return record;

    return {
      ...record,
      status: previous.status,
      manual: previous.manual,
      notes: previous.notes,
      updatedAt: previous.updatedAt,
    };
  });

  for (const record of existing) {
    if (plannedIds.has(record.objectId)) continue;
    if (!record.manual && record.status === "planned") continue;
    merged.push(record);
  }

  return merged.sort(
    (left, right) =>
      new Date(left.plannedStart).getTime() -
      new Date(right.plannedStart).getTime(),
  );
}

export function updateSessionTarget(
  session: ObservingSession,
  objectId: string,
  patch: Partial<
    Pick<SessionTargetRecord, "status" | "notes" | "plannedStart" | "plannedEnd">
  >,
  now: Date = new Date(),
): ObservingSession {
  const timestamp = now.toISOString();

  return {
    ...session,
    updatedAt: timestamp,
    targets: session.targets.map((target) =>
      target.objectId === objectId
        ? {
            ...target,
            ...patch,
            notes:
              patch.notes === undefined
                ? target.notes
                : patch.notes.slice(0, SESSION_TARGET_NOTES_LIMIT),
            updatedAt: timestamp,
          }
        : target,
    ),
  };
}

/** Add a catalog object the generated schedule did not include. */
export function addManualSessionTarget(
  session: ObservingSession,
  object: Pick<AstronomicalObject, "id" | "name" | "type">,
  start: Date,
  end: Date,
  now: Date = new Date(),
): ObservingSession {
  if (session.targets.some((target) => target.objectId === object.id)) {
    return session;
  }

  const timestamp = now.toISOString();
  const record: SessionTargetRecord = {
    objectId: object.id,
    objectName: object.name,
    objectType: object.type,
    plannedStart: start.toISOString(),
    plannedEnd: end.toISOString(),
    score: 0,
    rating: "unobservable",
    reason: "Added manually; not part of the generated schedule.",
    status: "planned",
    manual: true,
    notes: "",
    updatedAt: timestamp,
  };

  return {
    ...session,
    updatedAt: timestamp,
    targets: [...session.targets, record].sort(
      (left, right) =>
        new Date(left.plannedStart).getTime() -
        new Date(right.plannedStart).getTime(),
    ),
  };
}

export function sessionCounts(session: ObservingSession): SessionCounts {
  const counts: SessionCounts = {
    total: session.targets.length,
    observed: 0,
    skipped: 0,
    unsuccessful: 0,
    saved: 0,
    planned: 0,
    finished: 0,
  };

  for (const target of session.targets) {
    if (target.status === "observed") counts.observed += 1;
    else if (target.status === "skipped") counts.skipped += 1;
    else if (target.status === "unsuccessful") counts.unsuccessful += 1;
    else if (target.status === "saved") counts.saved += 1;
    else counts.planned += 1;
  }

  counts.finished =
    counts.observed + counts.skipped + counts.unsuccessful;

  return counts;
}

export function sessionStatusLabel(status: SessionStatus): string {
  if (status === "active") return "In progress";
  if (status === "completed") return "Completed";

  return "Planned";
}

export function sessionTargetStatusLabel(
  status: SessionTargetStatus,
): string {
  if (status === "observed") return "Observed";
  if (status === "skipped") return "Skipped";
  if (status === "unsuccessful") return "Unsuccessful";
  if (status === "saved") return "Saved for later";

  return "Planned";
}

/** Snapshot of the inputs that decide the generated schedule. */
export function buildSessionPlanInputs({
  start,
  end,
  location,
  bortleClass,
  telescopeId,
  eyepieceId,
  gearConfigurationId,
  horizon,
  minAltitude,
  objectives,
  cloudCover,
}: {
  start: Date;
  end: Date;
  location: ObserverLocation;
  bortleClass: number;
  telescopeId: string | null;
  eyepieceId: string | null;
  gearConfigurationId: string | null;
  horizon: HorizonProfile;
  minAltitude: number;
  objectives: readonly SessionObjective[];
  cloudCover: number | null;
}): SessionPlanInputs {
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    latitude: location.latitude,
    longitude: location.longitude,
    bortleClass,
    telescopeId,
    eyepieceId,
    gearConfigurationId,
    horizonPointCount: horizon.points.length,
    minAltitude,
    objectives: [...objectives].sort(),
    cloudCover:
      cloudCover === null || !Number.isFinite(cloudCover)
        ? null
        : Math.round(cloudCover),
  };
}

/**
 * Explain what changed between the saved plan inputs and the current ones.
 * Only meaningful differences are reported, so a re-render with the same
 * inputs never claims a change.
 */
export function describePlanChanges(
  previous: SessionPlanInputs,
  next: SessionPlanInputs,
): string[] {
  const reasons: string[] = [];

  if (previous.start !== next.start || previous.end !== next.end) {
    reasons.push("The session time changed.");
  }

  if (
    Math.abs(previous.latitude - next.latitude) > 0.0001 ||
    Math.abs(previous.longitude - next.longitude) > 0.0001
  ) {
    reasons.push("The observing location changed.");
  }

  if (previous.bortleClass !== next.bortleClass) {
    reasons.push(
      `The Bortle class changed from ${previous.bortleClass} to ${next.bortleClass}.`,
    );
  }

  if (
    previous.telescopeId !== next.telescopeId ||
    previous.eyepieceId !== next.eyepieceId ||
    previous.gearConfigurationId !== next.gearConfigurationId
  ) {
    reasons.push("The equipment changed.");
  }

  if (previous.horizonPointCount !== next.horizonPointCount) {
    reasons.push("The horizon profile changed.");
  }

  if (previous.minAltitude !== next.minAltitude) {
    reasons.push(
      `The minimum altitude changed from ${previous.minAltitude}° to ${next.minAltitude}°.`,
    );
  }

  if (previous.objectives.join(",") !== next.objectives.join(",")) {
    reasons.push("The observing objectives changed.");
  }

  if (previous.cloudCover !== next.cloudCover) {
    if (previous.cloudCover === null || next.cloudCover === null) {
      reasons.push("Cloud-cover data changed.");
    } else {
      reasons.push(
        `Cloud cover changed from ${previous.cloudCover}% to ${next.cloudCover}%.`,
      );
    }
  }

  return reasons;
}

function parseEquipment(value: unknown): SessionEquipmentSnapshot {
  if (!isRecord(value)) {
    return {
      telescopeId: null,
      eyepieceId: null,
      gearConfigurationId: null,
      label: "Naked eye",
      generalAssumptions: true,
    };
  }

  return {
    telescopeId: readNullableString(value.telescopeId),
    eyepieceId: readNullableString(value.eyepieceId),
    gearConfigurationId: readNullableString(value.gearConfigurationId),
    label: readString(value.label, "Naked eye").slice(0, 120),
    generalAssumptions: value.generalAssumptions !== false,
  };
}

function parseTarget(
  value: unknown,
  knownObjectIds: ReadonlySet<string>,
): SessionTargetRecord | null {
  if (!isRecord(value)) return null;

  const objectId = value.objectId;
  if (typeof objectId !== "string" || !knownObjectIds.has(objectId)) {
    return null;
  }

  const plannedStart = readIso(value.plannedStart);
  const plannedEnd = readIso(value.plannedEnd);
  if (!plannedStart || !plannedEnd) return null;
  if (new Date(plannedEnd).getTime() <= new Date(plannedStart).getTime()) {
    return null;
  }

  const status = isSessionTargetStatus(value.status)
    ? value.status
    : "planned";
  const score = isFiniteNumber(value.score)
    ? clamp(Math.round(value.score), 0, 100)
    : 0;

  return {
    objectId,
    objectName: readString(value.objectName, objectId).slice(0, 120),
    objectType: readString(value.objectType, "unknown").slice(0, 40),
    plannedStart,
    plannedEnd,
    score,
    rating: readString(value.rating, "unobservable").slice(0, 40),
    reason: readString(value.reason).slice(0, 400),
    status,
    manual: value.manual === true,
    notes: readString(value.notes).slice(0, SESSION_TARGET_NOTES_LIMIT),
    updatedAt: readIso(value.updatedAt) ?? plannedStart,
  };
}

function parsePlanInputs(value: unknown): SessionPlanInputs | null {
  if (!isRecord(value)) return null;

  const start = readIso(value.start);
  const end = readIso(value.end);
  if (!start || !end) return null;

  const objectives = Array.isArray(value.objectives)
    ? value.objectives.filter(isSessionObjective)
    : [];

  return {
    start,
    end,
    latitude: isFiniteNumber(value.latitude) ? value.latitude : 0,
    longitude: isFiniteNumber(value.longitude) ? value.longitude : 0,
    bortleClass: isFiniteNumber(value.bortleClass)
      ? clamp(Math.round(value.bortleClass), 1, 9)
      : 6,
    telescopeId: readNullableString(value.telescopeId),
    eyepieceId: readNullableString(value.eyepieceId),
    gearConfigurationId: readNullableString(value.gearConfigurationId),
    horizonPointCount: isFiniteNumber(value.horizonPointCount)
      ? Math.max(0, Math.round(value.horizonPointCount))
      : 0,
    minAltitude: isFiniteNumber(value.minAltitude)
      ? clamp(value.minAltitude, 0, 90)
      : 15,
    objectives: objectives.length > 0 ? objectives : ["any"],
    cloudCover:
      isFiniteNumber(value.cloudCover) && value.cloudCover >= 0
        ? clamp(Math.round(value.cloudCover), 0, 100)
        : null,
  };
}

function parseSession(
  value: unknown,
  knownObjectIds: ReadonlySet<string>,
): ObservingSession | null {
  if (!isRecord(value)) return null;

  const id = value.id;
  if (typeof id !== "string" || id.length === 0) return null;

  const start = readIso(value.start);
  const end = readIso(value.end);
  if (!start || !end) return null;
  if (new Date(end).getTime() <= new Date(start).getTime()) return null;

  const location = isRecord(value.location) ? value.location : {};
  const latitude = location.latitude;
  const longitude = location.longitude;
  if (
    !isFiniteNumber(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !isFiniteNumber(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  const bortle = value.bortleClass;
  const bortleClass =
    isFiniteNumber(bortle) && bortle >= 1 && bortle <= 9
      ? Math.round(bortle)
      : 6;

  const objectives = Array.isArray(value.objectives)
    ? value.objectives.filter(isSessionObjective)
    : [];

  const targets = Array.isArray(value.targets)
    ? value.targets
        .map((target) => parseTarget(target, knownObjectIds))
        .filter((target): target is SessionTargetRecord => target !== null)
    : [];

  const conditions = isRecord(value.conditions) ? value.conditions : {};
  const cloudCover = conditions.cloudCover;
  const moonIllumination = conditions.moonIllumination;

  const coverage = value.horizonCoverage;
  const horizonCoverage =
    coverage === "none" || coverage === "partial" || coverage === "surveyed"
      ? coverage
      : "none";

  return {
    id,
    version: OBSERVING_SESSION_VERSION,
    createdAt: readIso(value.createdAt) ?? start,
    updatedAt: readIso(value.updatedAt) ?? start,
    date:
      typeof value.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.date)
        ? value.date
        : sessionDateKey(start),
    start,
    end,
    location: {
      latitude,
      longitude,
      elevation: isFiniteNumber(location.elevation)
        ? location.elevation
        : 0,
    },
    bortleClass,
    equipment: parseEquipment(value.equipment),
    objectives: objectives.length > 0 ? objectives : ["any"],
    minAltitude: isFiniteNumber(value.minAltitude)
      ? clamp(value.minAltitude, 0, 90)
      : 15,
    horizonPointCount: isFiniteNumber(value.horizonPointCount)
      ? Math.max(0, Math.round(value.horizonPointCount))
      : 0,
    horizonCoverage,
    status: isSessionStatus(value.status) ? value.status : "planned",
    targets,
    notes: readString(value.notes).slice(0, SESSION_NOTES_LIMIT),
    conditions: {
      cloudCover:
        isFiniteNumber(cloudCover) && cloudCover >= 0 && cloudCover <= 100
          ? Math.round(cloudCover)
          : null,
      moonIllumination:
        isFiniteNumber(moonIllumination) &&
        moonIllumination >= 0 &&
        moonIllumination <= 1
          ? moonIllumination
          : null,
      sunPhase: readNullableString(conditions.sunPhase),
    },
    planInputs: parsePlanInputs(value.planInputs),
  };
}

/**
 * Validate a stored session store.
 *
 * Accepts the versioned `{ version: 1, sessions }` shape and a bare array
 * (treated as a legacy v0 store). Unknown versions yield an empty list rather
 * than a broken history.
 */
export function parseSessionStore(
  value: unknown,
  knownObjectIds: ReadonlySet<string>,
): ObservingSession[] {
  let entries: unknown;

  if (Array.isArray(value)) {
    entries = value;
  } else if (isRecord(value)) {
    if (value.version !== undefined && value.version !== 1) return [];
    entries = value.sessions;
  } else {
    return [];
  }

  if (!Array.isArray(entries)) return [];

  const seen = new Set<string>();
  const sessions: ObservingSession[] = [];

  for (const entry of entries) {
    if (sessions.length >= OBSERVING_SESSION_LIMIT) break;

    const session = parseSession(entry, knownObjectIds);
    if (!session || seen.has(session.id)) continue;

    seen.add(session.id);
    sessions.push(session);
  }

  return sessions;
}

export function serializeSessionStore(
  sessions: readonly ObservingSession[],
): string {
  return JSON.stringify({
    version: OBSERVING_SESSION_VERSION,
    sessions: sessions.slice(0, OBSERVING_SESSION_LIMIT),
  });
}

export function sortSessions(
  sessions: readonly ObservingSession[],
): ObservingSession[] {
  return [...sessions].sort(
    (left, right) =>
      new Date(right.start).getTime() - new Date(left.start).getTime(),
  );
}

/** Upsert by id, newest first, capped at the storage limit. */
export function upsertSession(
  sessions: readonly ObservingSession[],
  session: ObservingSession,
): ObservingSession[] {
  const next = sessions.filter((entry) => entry.id !== session.id);
  next.unshift(session);

  return next.slice(0, OBSERVING_SESSION_LIMIT);
}

export function sessionSummaryLine(session: ObservingSession): string {
  const counts = sessionCounts(session);

  return `${counts.observed} observed · ${counts.skipped} skipped · ${counts.unsuccessful} unsuccessful · ${counts.planned} remaining`;
}
