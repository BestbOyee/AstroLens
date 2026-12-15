"use client";

import { useMemo, useState } from "react";

import { useObservatory } from "@/context/ObservatoryContext";
import { useNow } from "@/hooks/useNow";
import { useSatelliteTles } from "@/hooks/useSatelliteTles";
import { compassLabel } from "@/lib/skyCoordinates";
import {
  TRACKED_SATELLITES,
  filterUpcomingPasses,
  predictPasses,
  tleAgeDays,
  type SatellitePass,
  type TleRecord,
} from "@/lib/satellitePasses";

const DAY_MS = 86_400_000;
const WINDOW_OPTIONS = [3, 5];

function formatTime(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatAge(days: number): string {
  if (!Number.isFinite(days)) return "unknown";

  const rounded = Math.round(days);

  if (rounded < 0) return "epoch ahead of the local clock";
  if (rounded === 0) return "today";

  return `${rounded} day${rounded === 1 ? "" : "s"} old`;
}

function passNote(pass: SatellitePass): string {
  if (pass.visible) {
    return "Satellite in sunlight while your sky is dark.";
  }

  if (!pass.sunlit) {
    return "The satellite is inside Earth's shadow at the peak, so it will not be lit.";
  }

  if (pass.observerSunAltitude > -6) {
    return "The sky is still too bright at the peak; look later in the pass window or on another night.";
  }

  return "The peak stays below the 10° visibility threshold.";
}

function PassCard({
  pass,
  displayName,
}: {
  pass: SatellitePass;
  displayName: string;
}) {
  return (
    <li className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
            {displayName}
          </p>
          <h3 className="mt-0.5 text-base font-semibold">
            {formatDate(pass.start)} · {formatTime(pass.start)}–
            {formatTime(pass.end)}
          </h3>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-medium ${
            pass.visible
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-observatory-line/60 bg-observatory-800 text-observatory-muted dark:text-observatory-muted"
          }`}
        >
          {pass.visible ? "Visible" : "Not visible"}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <p>
          <span className="block text-[10px] uppercase tracking-[0.14em] text-observatory-muted">
            Max elevation
          </span>
          <span className="font-medium tabular-nums">
            {pass.maxElevation.toFixed(0)}°
          </span>
        </p>
        <p>
          <span className="block text-[10px] uppercase tracking-[0.14em] text-observatory-muted">
            Duration
          </span>
          <span className="font-medium tabular-nums">
            {Math.max(1, Math.round(pass.durationSeconds / 60))} min
          </span>
        </p>
        <p>
          <span className="block text-[10px] uppercase tracking-[0.14em] text-observatory-muted">
            Path
          </span>
          <span className="font-medium">
            {compassLabel(pass.startAzimuth)} →{" "}
            {compassLabel(pass.endAzimuth)}
          </span>
        </p>
        <p>
          <span className="block text-[10px] uppercase tracking-[0.14em] text-observatory-muted">
            Peak
          </span>
          <span className="font-medium">
            {compassLabel(pass.peakAzimuth)} ·{" "}
            {Math.round(pass.peakRangeKm).toLocaleString()} km
          </span>
        </p>
      </div>

      <p className="mt-2 text-xs leading-5 text-observatory-muted">
        {passNote(pass)}
      </p>
    </li>
  );
}

function TleRow({
  record,
  now,
  displayName,
}: {
  record: TleRecord;
  now: Date;
  displayName: string;
}) {
  const age = tleAgeDays(record, now);

  return (
    <li className="flex flex-wrap items-baseline justify-between gap-1 border-t border-observatory-line/60 py-1.5 text-xs first:border-t-0">
      <span className="font-medium">{displayName}</span>
      <span className="text-observatory-muted">
        epoch {formatDate(record.epoch)} · {formatAge(age)}
        {age > 7 ? " · SGP4 accuracy has degraded" : ""}
      </span>
    </li>
  );
}

export default function SatellitesView() {
  const { location } = useObservatory();
  const nowMs = useNow();
  const { records, loading, error, lastUpdated, refresh } = useSatelliteTles();
  const [visibleOnly, setVisibleOnly] = useState(true);
  const [days, setDays] = useState(3);

  const now = nowMs > 0 ? new Date(nowMs) : null;
  const dayStartMs =
    nowMs > 0 ? Math.floor(nowMs / DAY_MS) * DAY_MS : 0;

  // The sweep starts at the beginning of the local day so it stays stable for
  // the whole day. Passes that have already ended are then dropped, or a pass
  // from this morning would be labelled "Next visible" in the evening.
  const nowMinuteMs = nowMs > 0 ? Math.floor(nowMs / 60_000) * 60_000 : 0;

  const passes = useMemo(() => {
    if (dayStartMs === 0) return [];

    return Object.values(records)
      .flatMap((record) =>
        predictPasses(record, location, new Date(dayStartMs), { days }),
      )
      .sort((left, right) => left.start.getTime() - right.start.getTime());
  }, [records, location, dayStartMs, days]);

  const upcomingPasses = useMemo(
    () =>
      filterUpcomingPasses(
        passes,
        nowMinuteMs > 0 ? new Date(nowMinuteMs) : new Date(0),
      ),
    [passes, nowMinuteMs],
  );

  const visiblePasses = useMemo(
    () => upcomingPasses.filter((pass) => pass.visible),
    [upcomingPasses],
  );
  const shown = visibleOnly ? visiblePasses : upcomingPasses;

  const nextVisibleBySatellite = useMemo(() => {
    const map = new Map<number, SatellitePass>();

    for (const pass of visiblePasses) {
      if (!map.has(pass.noradId)) map.set(pass.noradId, pass);
    }

    return map;
  }, [visiblePasses]);

  const tleRecords = Object.values(records).sort(
    (left, right) => left.noradId - right.noradId,
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-observatory-muted">
          SGP4 from current TLEs · visible = sunlit and dark sky
        </p>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex min-h-11 items-center rounded-full border border-observatory-line px-3 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text disabled:opacity-50"
          >
            {loading ? "Refreshing…" : "Refresh TLEs"}
          </button>
        </div>

        <p className="text-xs text-observatory-muted">
          {location.latitude.toFixed(3)}°, {location.longitude.toFixed(3)}° ·{" "}
          {location.elevation ?? 0} m
          {lastUpdated &&
            ` · TLEs fetched ${lastUpdated.toLocaleTimeString(undefined, {
              hour: "numeric",
              minute: "2-digit",
            })}`}
        </p>
      </header>

      {error && (
        <p className="rounded-lg border border-amber-500/40 p-3 text-sm text-amber-800 dark:text-amber-300">
          {error}
        </p>
      )}

      <section className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {TRACKED_SATELLITES.map((satellite) => {
          const next = nextVisibleBySatellite.get(satellite.noradId);

          return (
            <div
              key={satellite.noradId}
              className="rounded-xl border border-observatory-line bg-observatory-900 p-3"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-observatory-muted">
                {satellite.category}
              </p>
              <p className="mt-0.5 text-sm font-semibold">{satellite.name}</p>
              <p className="mt-1 text-xs leading-5 text-observatory-muted">
                {next
                  ? `Next visible: ${formatDate(next.start)} ${formatTime(next.start)} · ${next.maxElevation.toFixed(0)}°`
                  : records[satellite.noradId]
                    ? "No visible pass in this window"
                    : loading
                      ? "Loading TLE…"
                      : "TLE unavailable"}
              </p>
            </div>
          );
        })}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setVisibleOnly((current) => !current)}
          aria-pressed={visibleOnly}
          className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
            visibleOnly
              ? "border-observatory-gold/50 bg-observatory-gold/10 text-observatory-gold"
              : "border-observatory-line text-observatory-muted hover:bg-observatory-800 dark:text-observatory-text"
          }`}
        >
          Visible passes only
        </button>

        <label className="flex items-center gap-2 text-xs text-observatory-muted">
          Window
          <select
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            className="min-h-11 rounded-lg border border-observatory-line bg-observatory-950 px-2 text-sm"
          >
            {WINDOW_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option} days
              </option>
            ))}
          </select>
        </label>

        <span className="text-xs text-observatory-muted">
          {shown.length} pass{shown.length === 1 ? "" : "es"}
        </span>
      </div>

      {upcomingPasses.length === 0 ? (
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          {loading
            ? "Fetching TLEs and computing passes..."
            : "No passes above 10° in this window. Try a longer window."}
        </p>
      ) : shown.length === 0 ? (
        <p className="rounded-xl border border-observatory-line p-6 text-center text-sm text-observatory-muted">
          No visible passes in this window. Turn off the filter to see every
          geometry, including passes in daylight or Earth&apos;s shadow.
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((pass) => (
            <PassCard
              key={pass.id}
              pass={pass}
              displayName={
                TRACKED_SATELLITES.find(
                  (satellite) => satellite.noradId === pass.noradId,
                )?.name ?? pass.satelliteName
              }
            />
          ))}
        </ul>
      )}

      {tleRecords.length > 0 && now && (
        <section className="rounded-xl border border-observatory-line bg-observatory-900 p-3 sm:p-4">
          <h2 className="text-sm font-semibold">Element sets</h2>
          <p className="mt-0.5 text-[11px] text-observatory-muted">
            SGP4 accuracy degrades as a TLE ages; passes are approximate,
            especially more than a week after the epoch.
          </p>
          <ul className="mt-2">
            {tleRecords.map((record) => (
              <TleRow
                key={record.noradId}
                record={record}
                now={now}
                displayName={
                  TRACKED_SATELLITES.find(
                    (satellite) => satellite.noradId === record.noradId,
                  )?.name ?? record.name
                }
              />
            ))}
          </ul>
        </section>
      )}

      <footer className="space-y-1 border-t pt-4 text-xs text-observatory-muted">
        <p>
          TLEs come from the public tle.ivanstanojevic.me mirror and are cached
          in this browser for six hours. Passes are computed locally with SGP4
          at one-minute steps and a refined peak; times are approximate to about
          a minute.
        </p>
        <p>
          Visibility uses a cylindrical Earth-shadow model and the observer&apos;s
          solar altitude. It does not predict brightness, so a visible geometry
          can still be faint near the horizon.
        </p>
        <p>
          This page does not track Starlink trains or unlisted objects. Only the
          satellites above are requested.
        </p>
      </footer>
    </div>
  );
}
