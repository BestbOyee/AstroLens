import type { Observation, SeeingRating } from "@/lib/observationJournal";

/**
 * Mapping and merge helpers for cloud sync.
 *
 * The local journal stays the source of truth for the UI. Sync pulls remote
 * rows, merges them by id with the newest `updatedAt` winning, and uploads only
 * the records that are missing remotely or newer than the remote copy.
 */

export interface JournalRow {
  id: string;
  user_id: string;
  object_id: string;
  object_name: string;
  object_type: string;
  observed_at: string;
  latitude: number;
  longitude: number;
  telescope_id: string | null;
  telescope_name: string | null;
  eyepiece_id: string | null;
  eyepiece_name: string | null;
  magnification: number | null;
  bortle_class: number;
  cloud_cover: number | null;
  humidity: number | null;
  wind_speed_kmh: number | null;
  seeing: string;
  transparency: string;
  located: boolean;
  notes: string;
  sketch_path: string | null;
  sketch_data_url: string | null;
  created_at: string;
  updated_at: string;
}

const RATINGS: SeeingRating[] = ["excellent", "good", "fair", "poor", "unknown"];

function readRating(value: string): SeeingRating {
  return RATINGS.includes(value as SeeingRating)
    ? (value as SeeingRating)
    : "unknown";
}

export function toJournalRow(
  observation: Observation,
  userId: string,
  sketchPath: string | null = null,
): JournalRow {
  return {
    id: observation.id,
    user_id: userId,
    object_id: observation.objectId,
    object_name: observation.objectName,
    object_type: observation.objectType,
    observed_at: observation.observedAt,
    latitude: observation.latitude,
    longitude: observation.longitude,
    telescope_id: observation.telescopeId,
    telescope_name: observation.telescopeName,
    eyepiece_id: observation.eyepieceId,
    eyepiece_name: observation.eyepieceName,
    magnification: observation.magnification,
    bortle_class: observation.bortleClass,
    cloud_cover: observation.cloudCover,
    humidity: observation.humidity,
    wind_speed_kmh: observation.windSpeedKmh,
    seeing: observation.seeing,
    transparency: observation.transparency,
    located: observation.located,
    notes: observation.notes,
    sketch_path: sketchPath,
    sketch_data_url: observation.sketchDataUrl,
    created_at: observation.createdAt,
    updated_at: observation.updatedAt,
  };
}

export function fromJournalRow(row: JournalRow): Observation {
  return {
    id: row.id,
    objectId: row.object_id,
    objectName: row.object_name,
    objectType: row.object_type,
    observedAt: row.observed_at,
    latitude: row.latitude,
    longitude: row.longitude,
    telescopeId: row.telescope_id,
    telescopeName: row.telescope_name,
    eyepieceId: row.eyepiece_id,
    eyepieceName: row.eyepiece_name,
    magnification: row.magnification,
    bortleClass: row.bortle_class,
    cloudCover: row.cloud_cover,
    humidity: row.humidity,
    windSpeedKmh: row.wind_speed_kmh,
    seeing: readRating(row.seeing),
    transparency: readRating(row.transparency),
    located: row.located,
    notes: row.notes,
    sketchDataUrl: row.sketch_data_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function updatedAtMs(observation: Observation): number {
  const value = new Date(observation.updatedAt).getTime();

  return Number.isNaN(value) ? 0 : value;
}

/** Union by id, keeping the newest copy of each record. */
export function mergeJournals(
  local: readonly Observation[],
  remote: readonly Observation[],
): Observation[] {
  const byId = new Map<string, Observation>();

  for (const observation of remote) {
    byId.set(observation.id, observation);
  }

  for (const observation of local) {
    const existing = byId.get(observation.id);

    if (!existing || updatedAtMs(observation) >= updatedAtMs(existing)) {
      byId.set(observation.id, observation);
    }
  }

  return [...byId.values()];
}

/** Records that are missing remotely or newer than the remote copy. */
export function selectRowsToUpsert(
  local: readonly Observation[],
  remote: readonly Observation[],
): Observation[] {
  const remoteById = new Map(remote.map((entry) => [entry.id, entry]));

  return local.filter((observation) => {
    const existing = remoteById.get(observation.id);

    return !existing || updatedAtMs(observation) > updatedAtMs(existing);
  });
}
