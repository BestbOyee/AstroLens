"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  TRACKED_SATELLITES,
  fetchTle,
  parseTleRecord,
  type TleRecord,
} from "@/lib/satellitePasses";

const CACHE_KEY = "astrolens-satellite-tles-v1";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface StoredTle {
  noradId: number;
  name: string;
  line1: string;
  line2: string;
  fetchedAt: string;
}

function loadCache(): { records: Record<number, TleRecord>; fetchedAt: number } | null {
  if (typeof window === "undefined") return null;

  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(CACHE_KEY) ?? "null",
    );

    if (typeof parsed !== "object" || parsed === null) return null;

    const cached = parsed as Record<string, unknown>;

    if (!Array.isArray(cached.records) || typeof cached.fetchedAt !== "number") {
      return null;
    }

    const records: Record<number, TleRecord> = {};

    for (const item of cached.records as StoredTle[]) {
      if (
        typeof item?.line1 !== "string" ||
        typeof item?.line2 !== "string" ||
        typeof item?.name !== "string" ||
        typeof item?.fetchedAt !== "string"
      ) {
        continue;
      }

      const record = parseTleRecord(
        {
          satelliteId: item.noradId,
          name: item.name,
          line1: item.line1,
          line2: item.line2,
        },
        new Date(item.fetchedAt),
      );

      if (record) records[record.noradId] = record;
    }

    if (Object.keys(records).length === 0) return null;

    return { records, fetchedAt: cached.fetchedAt };
  } catch {
    return null;
  }
}

function saveCache(records: Record<number, TleRecord>) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        fetchedAt: Date.now(),
        records: Object.values(records).map((record) => ({
          noradId: record.noradId,
          name: record.name,
          line1: record.line1,
          line2: record.line2,
          fetchedAt: record.fetchedAt.toISOString(),
        })),
      }),
    );
  } catch {
    // A full or unavailable localStorage must not break pass prediction.
  }
}

export interface SatelliteTleState {
  records: Record<number, TleRecord>;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => void;
}

export function useSatelliteTles(): SatelliteTleState {
  const [records, setRecords] = useState<Record<number, TleRecord>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [requestNonce, setRequestNonce] = useState(0);
  const requestIdRef = useRef(0);

  const refresh = useCallback(() => {
    setRequestNonce((current) => current + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let controller: AbortController | null = null;
    const force = requestNonce > 0;

    async function load() {
      const cached = loadCache();
      const cacheFresh =
        cached !== null && Date.now() - cached.fetchedAt < CACHE_TTL_MS;

      if (cached && !cancelled) {
        setRecords(cached.records);
        setLastUpdated(new Date(cached.fetchedAt));
      }

      if (cacheFresh && !force) {
        setLoading(false);
        return;
      }

      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      const requestId = ++requestIdRef.current;

      setLoading(true);
      setError(null);

      try {
        const results = await Promise.allSettled(
          TRACKED_SATELLITES.map((satellite) =>
            fetchTle(satellite.noradId, requestController.signal),
          ),
        );

        if (cancelled || requestId !== requestIdRef.current) return;

        const next = { ...(cached?.records ?? {}) };
        let failures = 0;

        for (const result of results) {
          if (result.status === "fulfilled") {
            next[result.value.noradId] = result.value;
          } else {
            failures += 1;
          }
        }

        setRecords(next);
        saveCache(next);

        if (Object.keys(next).length === 0) {
          setError("Unable to retrieve TLE data. Check the network and retry.");
        } else if (failures > 0) {
          setError(
            `${failures} of ${TRACKED_SATELLITES.length} TLE requests failed; showing the element sets that loaded.`,
          );
        }
      } catch (err) {
        if (
          cancelled ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }

        if (requestId === requestIdRef.current) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to retrieve TLE data.",
          );
        }
      } finally {
        if (!cancelled && requestId === requestIdRef.current) {
          setLoading(false);
          setLastUpdated(new Date());
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      controller?.abort();
    };
  }, [requestNonce]);

  return { records, loading, error, lastUpdated, refresh };
}
