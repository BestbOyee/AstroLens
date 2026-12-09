/**
 * Observation journal.
 *
 * Records are self-contained snapshots: the object name, telescope, and
 * eyepiece are copied at save time so history stays readable even if the
 * catalog or equipment list changes later. Only recorded observations feed the
 * statistics; recommendations are never counted.
 */

export const JOURNAL_LIMIT = 200;

export type SeeingRating = "excellent" | "good" | "fair" | "poor" | "unknown";

export const SEEING_RATINGS: SeeingRating[] = [
  "excellent",
  "good",
  "fair",
  "poor",
  "unknown",
];

export interface ObservationDraft {
  objectId: string;
  /** ISO timestamp of the observation. */
  observedAt: string;
  latitude: number;
  longitude: number;
  telescopeId: string | null;
  telescopeName: string | null;
  eyepieceId: string | null;
  eyepieceName: string | null;
  magnification: number | null;
  bortleClass: number;
  cloudCover: number | null;
  humidity: number | null;
  windSpeedKmh: number | null;
  seeing: SeeingRating;
  transparency: SeeingRating;
  located: boolean;
  notes: string;
  /** JPEG data URL of a sketch, when one was saved. */
  sketchDataUrl: string | null;
}

export interface Observation extends ObservationDraft {
  id: string;
  objectName: string;
  objectType: string;
  createdAt: string;
  updatedAt: string;
}

export interface JournalFilters {
  query?: string;
  /** Object type, or "all". */
  type?: string;
  /** Telescope name, "none" for naked eye, or "all". */
  telescope?: string;
  /** Local date, yyyy-mm-dd. */
  from?: string;
  /** Local date, yyyy-mm-dd. */
  to?: string;
  locatedOnly?: boolean;
}

export interface JournalStats {
  total: number;
  uniqueObjects: number;
  sessions: number;
  located: number;
  successRate: number | null;
  topObject: { id: string; name: string; count: number } | null;
  topTelescope: { name: string; count: number } | null;
  byCategory: { type: string; count: number }[];
  byMonth: { month: string; count: number }[];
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

function readNullableNumber(value: unknown): number | null {
  return isFiniteNumber(value) ? value : null;
}

function readRating(value: unknown): SeeingRating {
  return SEEING_RATINGS.includes(value as SeeingRating)
    ? (value as SeeingRating)
    : "unknown";
}

function readSketch(value: unknown): string | null {
  return typeof value === "string" && value.startsWith("data:image/")
    ? value
    : null;
}

/** Local calendar date for an ISO timestamp, used for grouping and filters. */
export function localDateKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/**
 * Validate stored records. Unknown objects, duplicate ids, and malformed
 * entries are dropped rather than rendered as broken history.
 */
export function parseObservations(
  value: unknown,
  knownObjectIds: ReadonlySet<string>,
): Observation[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const observations: Observation[] = [];

  for (const entry of value) {
    if (observations.length >= JOURNAL_LIMIT) break;
    if (!isRecord(entry)) continue;

    const id = entry.id;
    const objectId = entry.objectId;
    const observedAt = entry.observedAt;

    if (typeof id !== "string" || id.length === 0 || seen.has(id)) continue;
    if (typeof objectId !== "string" || !knownObjectIds.has(objectId)) continue;
    if (typeof observedAt !== "string") continue;

    const observedDate = new Date(observedAt);
    if (Number.isNaN(observedDate.getTime())) continue;

    const bortle = entry.bortleClass;
    const createdAt = readString(entry.createdAt, observedAt);
    const updatedAt = readString(entry.updatedAt, createdAt);

    seen.add(id);
    observations.push({
      id,
      objectId,
      objectName: readString(entry.objectName, objectId),
      objectType: readString(entry.objectType, "unknown"),
      observedAt: observedDate.toISOString(),
      latitude: isFiniteNumber(entry.latitude) ? entry.latitude : 0,
      longitude: isFiniteNumber(entry.longitude) ? entry.longitude : 0,
      telescopeId: readNullableString(entry.telescopeId),
      telescopeName: readNullableString(entry.telescopeName),
      eyepieceId: readNullableString(entry.eyepieceId),
      eyepieceName: readNullableString(entry.eyepieceName),
      magnification: readNullableNumber(entry.magnification),
      bortleClass:
        isFiniteNumber(bortle) && bortle >= 1 && bortle <= 9
          ? Math.round(bortle)
          : 6,
      cloudCover: readNullableNumber(entry.cloudCover),
      humidity: readNullableNumber(entry.humidity),
      windSpeedKmh: readNullableNumber(entry.windSpeedKmh),
      seeing: readRating(entry.seeing),
      transparency: readRating(entry.transparency),
      located: entry.located === true,
      notes: readString(entry.notes),
      sketchDataUrl: readSketch(entry.sketchDataUrl),
      createdAt,
      updatedAt,
    });
  }

  return observations;
}

/** Build a record from a draft, copying the catalog name and type. */
export function buildObservation(
  draft: ObservationDraft,
  object: { id: string; name: string; type: string },
  id: string,
  now: number = Date.now(),
): Observation {
  const timestamp = new Date(now).toISOString();

  return {
    ...draft,
    id,
    objectId: object.id,
    objectName: object.name,
    objectType: object.type,
    observedAt: new Date(draft.observedAt).toISOString(),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function sortObservations(
  observations: readonly Observation[],
): Observation[] {
  return [...observations].sort(
    (left, right) =>
      new Date(right.observedAt).getTime() -
      new Date(left.observedAt).getTime(),
  );
}

export function filterObservations(
  observations: readonly Observation[],
  filters: JournalFilters,
): Observation[] {
  const query = filters.query?.trim().toLowerCase() ?? "";
  const type = filters.type && filters.type !== "all" ? filters.type : null;
  const telescope =
    filters.telescope && filters.telescope !== "all"
      ? filters.telescope
      : null;

  return sortObservations(
    observations.filter((observation) => {
      if (query) {
        const haystack =
          `${observation.objectName} ${observation.notes}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (type && observation.objectType !== type) return false;

      if (telescope) {
        const name = observation.telescopeName ?? "none";
        if (name !== telescope) return false;
      }

      if (filters.locatedOnly && !observation.located) return false;

      const dateKey = localDateKey(observation.observedAt);
      if (filters.from && dateKey < filters.from) return false;
      if (filters.to && dateKey > filters.to) return false;

      return true;
    }),
  );
}

export function computeJournalStats(
  observations: readonly Observation[],
): JournalStats {
  const total = observations.length;
  const uniqueObjects = new Set(observations.map((entry) => entry.objectId));
  const sessions = new Set(
    observations.map((entry) => localDateKey(entry.observedAt)),
  );
  const located = observations.filter((entry) => entry.located).length;

  const objectCounts = new Map<string, { name: string; count: number }>();
  const telescopeCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  const monthCounts = new Map<string, number>();

  for (const observation of observations) {
    const object = objectCounts.get(observation.objectId);
    objectCounts.set(observation.objectId, {
      name: observation.objectName,
      count: (object?.count ?? 0) + 1,
    });

    const telescope = observation.telescopeName ?? "Naked eye";
    telescopeCounts.set(telescope, (telescopeCounts.get(telescope) ?? 0) + 1);

    categoryCounts.set(
      observation.objectType,
      (categoryCounts.get(observation.objectType) ?? 0) + 1,
    );

    const month = localDateKey(observation.observedAt).slice(0, 7);
    if (month) monthCounts.set(month, (monthCounts.get(month) ?? 0) + 1);
  }

  const topObjectEntry = [...objectCounts.entries()].sort(
    (left, right) => right[1].count - left[1].count,
  )[0];
  const topTelescopeEntry = [...telescopeCounts.entries()].sort(
    (left, right) => right[1] - left[1],
  )[0];

  return {
    total,
    uniqueObjects: uniqueObjects.size,
    sessions: sessions.size,
    located,
    successRate: total === 0 ? null : Math.round((located / total) * 100),
    topObject: topObjectEntry
      ? {
          id: topObjectEntry[0],
          name: topObjectEntry[1].name,
          count: topObjectEntry[1].count,
        }
      : null,
    topTelescope: topTelescopeEntry
      ? { name: topTelescopeEntry[0], count: topTelescopeEntry[1] }
      : null,
    byCategory: [...categoryCounts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((left, right) => right.count - left.count),
    byMonth: [...monthCounts.entries()]
      .map(([month, count]) => ({ month, count }))
      .sort((left, right) => left.month.localeCompare(right.month))
      .slice(-12),
  };
}
