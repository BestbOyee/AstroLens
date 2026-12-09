"use client";

import { useCallback, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseClient } from "@/lib/supabaseClient";
import {
  fromJournalRow,
  mergeJournals,
  selectRowsToUpsert,
  toJournalRow,
  type JournalRow,
} from "@/lib/journalSync";
import type { Observation } from "@/lib/observationJournal";

/**
 * Push a sketch to Storage. Failure is not fatal: the record still syncs with
 * its inline copy, and the next sync retries the upload.
 */
async function uploadSketch(
  client: SupabaseClient,
  userId: string,
  observation: Observation,
): Promise<string | null> {
  if (!observation.sketchDataUrl?.startsWith("data:image/")) return null;

  try {
    const response = await fetch(observation.sketchDataUrl);
    const blob = await response.blob();
    const path = `${userId}/${observation.id}.jpg`;
    const { error } = await client.storage
      .from("sketches")
      .upload(path, blob, { upsert: true, contentType: "image/jpeg" });

    if (error) {
      console.error("Unable to upload the sketch:", error);
      return null;
    }

    return path;
  } catch (error) {
    console.error("Unable to upload the sketch:", error);
    return null;
  }
}

export function useJournalSync({
  userId,
  observations,
  replaceAll,
}: {
  userId: string | null;
  observations: readonly Observation[];
  replaceAll: (observations: Observation[]) => void;
}) {
  const [status, setStatus] = useState<"idle" | "syncing" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const sync = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client || !userId) return;

    setStatus("syncing");
    setError(null);

    try {
      const { data, error: pullError } = await client
        .from("observations")
        .select("*")
        .eq("user_id", userId);

      if (pullError) throw pullError;

      const remote = ((data ?? []) as JournalRow[]).map(fromJournalRow);
      const merged = mergeJournals(observations, remote);
      const toUpsert = selectRowsToUpsert(merged, remote);

      for (const observation of toUpsert) {
        const sketchPath = await uploadSketch(client, userId, observation);
        const { error: upsertError } = await client
          .from("observations")
          .upsert(toJournalRow(observation, userId, sketchPath), {
            onConflict: "id",
          });

        if (upsertError) throw upsertError;
      }

      replaceAll(merged);
      setLastSyncedAt(new Date());
      setStatus("idle");
    } catch (syncError) {
      setError(
        syncError instanceof Error
          ? syncError.message
          : "Unable to sync the journal.",
      );
      setStatus("error");
    }
  }, [userId, observations, replaceAll]);

  const removeRemote = useCallback(
    async (id: string) => {
      const client = getSupabaseClient();
      if (!client || !userId) return;

      const { error: deleteError } = await client
        .from("observations")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);

      if (deleteError) {
        console.error("Unable to delete the cloud copy:", deleteError);
      }

      const { error: sketchError } = await client.storage
        .from("sketches")
        .remove([`${userId}/${id}.jpg`]);

      if (sketchError) {
        console.error("Unable to delete the cloud sketch:", sketchError);
      }
    },
    [userId],
  );

  return { status, error, lastSyncedAt, sync, removeRemote };
}
