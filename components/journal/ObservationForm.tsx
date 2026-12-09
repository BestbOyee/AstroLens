"use client";

import { useState } from "react";

import { astronomicalObjects } from "@/data/objects";
import {
  EYEPIECES,
  TELESCOPES,
  getEyepiece,
  getMagnification,
  getTelescope,
} from "@/data/telescopes";
import { useObservatory } from "@/context/ObservatoryContext";
import {
  SEEING_RATINGS,
  type Observation,
  type ObservationDraft,
  type SeeingRating,
} from "@/lib/observationJournal";
import SketchPad from "@/components/journal/SketchPad";

function toDateTimeLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

const inputClass =
  "mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";

const labelClass =
  "block text-xs font-medium text-gray-600 dark:text-gray-300";

export default function ObservationForm({
  initial,
  defaultObjectId,
  defaultObservedAt,
  weather,
  onSubmit,
  onCancel,
}: {
  initial?: Observation | null;
  defaultObjectId?: string;
  /** datetime-local value. */
  defaultObservedAt?: string;
  weather?: {
    cloudCover: number;
    relativeHumidity: number;
    windSpeedKmh: number;
  } | null;
  onSubmit: (draft: ObservationDraft) => void;
  onCancel: () => void;
}) {
  const { location, bortleClass, telescopeId, eyepieceId } = useObservatory();

  const [objectId, setObjectId] = useState(
    initial?.objectId ??
      defaultObjectId ??
      astronomicalObjects.find((object) => object.id !== "sun")?.id ??
      astronomicalObjects[0].id,
  );
  const [observedAt, setObservedAt] = useState(
    initial
      ? toDateTimeLocal(new Date(initial.observedAt))
      : (defaultObservedAt ?? toDateTimeLocal(new Date())),
  );
  const [located, setLocated] = useState(initial?.located ?? true);
  const [selectedTelescopeId, setSelectedTelescopeId] = useState(
    initial?.telescopeId ?? telescopeId ?? "",
  );
  const [selectedEyepieceId, setSelectedEyepieceId] = useState(
    initial?.eyepieceId ?? eyepieceId ?? "",
  );
  const [bortle, setBortle] = useState(initial?.bortleClass ?? bortleClass);
  const [cloudCover, setCloudCover] = useState(
    initial?.cloudCover !== null && initial?.cloudCover !== undefined
      ? String(Math.round(initial.cloudCover))
      : weather
        ? String(Math.round(weather.cloudCover))
        : "",
  );
  const [seeing, setSeeing] = useState<SeeingRating>(
    initial?.seeing ?? "unknown",
  );
  const [transparency, setTransparency] = useState<SeeingRating>(
    initial?.transparency ?? "unknown",
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [sketchDataUrl, setSketchDataUrl] = useState<string | null>(
    initial?.sketchDataUrl ?? null,
  );

  const telescope = getTelescope(selectedTelescopeId || null);
  // An eyepiece only applies when a telescope is selected.
  const eyepiece = telescope ? getEyepiece(selectedEyepieceId || null) : null;
  const magnification =
    telescope && eyepiece
      ? Math.round(getMagnification(telescope, eyepiece))
      : null;

  const observedDate = new Date(observedAt);
  const canSubmit =
    objectId.length > 0 && !Number.isNaN(observedDate.getTime());

  const submit = () => {
    if (!canSubmit) return;

    onSubmit({
      objectId,
      observedAt: observedDate.toISOString(),
      latitude: location.latitude,
      longitude: location.longitude,
      telescopeId: telescope?.id ?? null,
      telescopeName: telescope?.name ?? null,
      eyepieceId: eyepiece?.id ?? null,
      eyepieceName: eyepiece?.name ?? null,
      magnification,
      bortleClass: bortle,
      cloudCover: cloudCover === "" ? null : Number(cloudCover),
      humidity: weather?.relativeHumidity ?? null,
      windSpeedKmh: weather?.windSpeedKmh ?? null,
      seeing,
      transparency,
      located,
      notes: notes.trim(),
      sketchDataUrl,
    });
  };

  return (
    <section className="space-y-4 rounded-xl border border-sky-500/40 bg-sky-500/5 p-3 sm:p-5">
      <div>
        <h2 className="text-lg font-semibold">
          {initial ? "Edit observation" : "New observation"}
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Location, Bortle class, and equipment start from your current
          observatory profile. Everything stays in this browser.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Object
          <select
            value={objectId}
            onChange={(event) => setObjectId(event.target.value)}
            className={inputClass}
          >
            {astronomicalObjects.map((object) => (
              <option key={object.id} value={object.id}>
                {object.name}
              </option>
            ))}
          </select>
        </label>

        <label className={labelClass}>
          Date and time
          <input
            type="datetime-local"
            value={observedAt}
            onChange={(event) => setObservedAt(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          Telescope
          <select
            value={selectedTelescopeId}
            onChange={(event) => setSelectedTelescopeId(event.target.value)}
            className={inputClass}
          >
            <option value="">Naked eye</option>
            {TELESCOPES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <label className={labelClass}>
          Eyepiece
          <select
            value={selectedEyepieceId}
            onChange={(event) => setSelectedEyepieceId(event.target.value)}
            disabled={!telescope}
            className={`${inputClass} disabled:opacity-50`}
          >
            <option value="">None</option>
            {EYEPIECES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>

        <div className={labelClass}>
          Magnification
          <p className="mt-1 flex min-h-11 items-center rounded-lg border border-gray-200 px-3 text-sm text-gray-700 dark:border-gray-700 dark:text-gray-200">
            {magnification === null ? "—" : `${magnification}×`}
          </p>
        </div>

        <label className={labelClass}>
          Bortle class
          <select
            value={bortle}
            onChange={(event) => setBortle(Number(event.target.value))}
            className={inputClass}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className={labelClass}>
          Cloud cover (%)
          <input
            type="number"
            min={0}
            max={100}
            value={cloudCover}
            onChange={(event) => setCloudCover(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          Seeing
          <select
            value={seeing}
            onChange={(event) =>
              setSeeing(event.target.value as SeeingRating)
            }
            className={inputClass}
          >
            {SEEING_RATINGS.map((rating) => (
              <option key={rating} value={rating}>
                {rating}
              </option>
            ))}
          </select>
        </label>

        <label className={labelClass}>
          Transparency
          <select
            value={transparency}
            onChange={(event) =>
              setTransparency(event.target.value as SeeingRating)
            }
            className={inputClass}
          >
            {SEEING_RATINGS.map((rating) => (
              <option key={rating} value={rating}>
                {rating}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-h-11 items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
          <input
            type="checkbox"
            checked={located}
            onChange={(event) => setLocated(event.target.checked)}
            className="h-5 w-5"
          />
          I successfully located the object
        </label>

        <label className={`${labelClass} sm:col-span-2`}>
          Notes
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={4}
            placeholder="What did you see? Magnification, structure, colour, difficulty..."
            className={`${inputClass} py-2`}
          />
        </label>

        <div className="sm:col-span-2">
          <p className={labelClass}>Sketch</p>
          <div className="mt-1">
            <SketchPad value={sketchDataUrl} onChange={setSketchDataUrl} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={!canSubmit}
          className="inline-flex min-h-11 items-center rounded-full bg-sky-600 px-4 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40"
        >
          {initial ? "Save changes" : "Save observation"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center rounded-full border border-gray-300 px-4 text-sm font-medium text-gray-600 hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
