"use client";

import NextImage from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { analyzeFrameHybrid } from "@/components/HorizonScanner";
import {
  evaluateBoundaryAccuracy,
  parseAccuracyDataset,
  summarizeAccuracy,
  summarizeAltitudeAccuracy,
  type AccuracyDataset,
  type AccuracyDatasetEntry,
  type BoundaryAccuracy,
} from "@/lib/horizonAccuracy";
import { useAccuracyAnnotations } from "@/hooks/useAccuracyAnnotations";
import type {
  SkylineBoundaryPoint,
  SkylineCandidate,
} from "@/lib/skylineDetection";

const FRAME_WIDTH = 640;
const FRAME_HEIGHT = 360;
const DATASET_URL = "/test-images/accuracy-dataset.json";

type EntryResult = {
  entry: AccuracyDatasetEntry;
  candidate: SkylineCandidate | null;
  accuracy: BoundaryAccuracy | null;
  overlayUrl: string | null;
  error: string | null;
};

function formatPercent(value: number | null, digits = 1): string {
  return value === null ? "—" : `${value.toFixed(digits)}%`;
}

function formatDegrees(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}°`;
}

/**
 * Reproduce the scanner's framing: cover-crop the photo into a 640×360 frame
 * so annotation percentages and detection percentages describe the same image.
 */
async function buildFrame(file: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = `/test-images/${file}`;

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Could not load ${file}`));
  });

  return drawFrame(image);
}

function drawFrame(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = FRAME_WIDTH;
  canvas.height = FRAME_HEIGHT;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create a benchmark canvas.");

  const scale = Math.max(
    FRAME_WIDTH / image.naturalWidth,
    FRAME_HEIGHT / image.naturalHeight,
  );
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;

  context.drawImage(
    image,
    (FRAME_WIDTH - width) / 2,
    (FRAME_HEIGHT - height) / 2,
    width,
    height,
  );

  return canvas;
}

function drawPolyline(
  context: CanvasRenderingContext2D,
  points: SkylineBoundaryPoint[],
  color: string,
) {
  if (points.length === 0) return;

  context.beginPath();
  points.forEach((point, index) => {
    const x = (point.xPercent / 100) * FRAME_WIDTH;
    const y = (point.yPercent / 100) * FRAME_HEIGHT;

    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.stroke();

  context.fillStyle = color;
  points.forEach((point) => {
    context.beginPath();
    context.arc(
      (point.xPercent / 100) * FRAME_WIDTH,
      (point.yPercent / 100) * FRAME_HEIGHT,
      3,
      0,
      Math.PI * 2,
    );
    context.fill();
  });
}

function buildOverlay(
  frame: HTMLCanvasElement,
  candidate: SkylineCandidate | null,
  annotation: SkylineBoundaryPoint[] | null,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = FRAME_WIDTH;
  canvas.height = FRAME_HEIGHT;

  const context = canvas.getContext("2d");
  if (!context) return "";

  context.drawImage(frame, 0, 0);

  if (annotation) drawPolyline(context, annotation, "#f59e0b");
  if (candidate?.boundaryProfile && candidate.boundaryProfile.length > 1) {
    drawPolyline(context, candidate.boundaryProfile, "#22d3ee");
  }

  return canvas.toDataURL("image/jpeg", 0.85);
}

function insertPoint(
  points: SkylineBoundaryPoint[],
  point: SkylineBoundaryPoint,
): SkylineBoundaryPoint[] {
  const remaining = points.filter(
    (existing) => Math.abs(existing.xPercent - point.xPercent) > 0.5,
  );

  return [...remaining, point].sort((a, b) => a.xPercent - b.xPercent);
}

export default function AccuracyPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataset, setDataset] = useState<AccuracyDataset | null>(null);
  const [datasetError, setDatasetError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [results, setResults] = useState<EntryResult[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const stored = useAccuracyAnnotations();

  // Stored work wins over the dataset file, and a stored null is a tombstone
  // for an annotation the observer cleared.
  const annotations: Record<string, SkylineBoundaryPoint[] | null> =
    Object.fromEntries(
      (dataset?.entries ?? []).map((entry) => [
        entry.id,
        entry.id in stored.annotations
          ? stored.annotations[entry.id]
          : entry.annotation,
      ]),
    );
  const storedCount = Object.keys(stored.annotations).length;

  useEffect(() => {
    let cancelled = false;

    fetch(DATASET_URL)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Dataset request failed with ${response.status}.`);
        }
        return response.json();
      })
      .then((json) => {
        if (cancelled) return;

        const parsed = parseAccuracyDataset(json);

        setDataset(parsed);
        setSelectedId(parsed.entries[0]?.id ?? null);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setDatasetError(
            error instanceof Error ? error.message : String(error),
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const selectedEntry =
    dataset?.entries.find((entry) => entry.id === selectedId) ?? null;
  const selectedAnnotation = selectedId ? annotations[selectedId] ?? null : null;

  // Redraw the annotation canvas whenever the selection or points change.
  useEffect(() => {
    if (!selectedEntry) return;

    let cancelled = false;
    const image = new Image();
    image.src = `/test-images/${selectedEntry.file}`;

    image
      .onload = () => {
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = FRAME_WIDTH;
        canvas.height = FRAME_HEIGHT;

        const context = canvas.getContext("2d");
        if (!context) return;

        context.drawImage(drawFrame(image), 0, 0);
        if (selectedAnnotation && selectedAnnotation.length > 0) {
          drawPolyline(context, selectedAnnotation, "#f59e0b");
        }
      };

    return () => {
      cancelled = true;
    };
  }, [selectedEntry, selectedAnnotation]);

  const annotatedEntries = dataset
    ? dataset.entries.filter((entry) => (annotations[entry.id] ?? null) !== null)
    : [];

  const summary = summarizeAccuracy(
    results
      .filter((result) => result.candidate !== null)
      .map((result) => ({
        outcome: result.candidate!.outcome,
        accuracy: result.accuracy,
      })),
  );

  const altitudeSamples =
    dataset?.entries.flatMap((entry) =>
      entry.referenceAltitudeDegrees !== undefined &&
      entry.measuredAltitudeDegrees !== undefined
        ? [
            {
              referenceDegrees: entry.referenceAltitudeDegrees,
              measuredDegrees: entry.measuredAltitudeDegrees,
            },
          ]
        : [],
    ) ?? [];
  const altitude = summarizeAltitudeAccuracy(altitudeSamples);

  function addPoint(event: ReactMouseEvent<HTMLCanvasElement>) {
    if (!selectedId) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const xPercent = ((event.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((event.clientY - rect.top) / rect.height) * 100;

    if (xPercent < 0 || xPercent > 100 || yPercent < 0 || yPercent > 100) {
      return;
    }

    stored.save(
      selectedId,
      insertPoint(annotations[selectedId] ?? [], {
        xPercent: Math.round(xPercent * 10) / 10,
        yPercent: Math.round(yPercent * 10) / 10,
      }),
    );
  }

  async function runBenchmark() {
    if (!dataset) return;

    setRunning(true);
    setResults([]);

    const collected: EntryResult[] = [];

    for (const entry of dataset.entries) {
      const annotation = annotations[entry.id] ?? null;
      if (!annotation) continue;

      setProgress(`Analyzing ${entry.file}…`);

      try {
        const frame = await buildFrame(entry.file);
        const candidate = await analyzeFrameHybrid(
          frame.toDataURL("image/jpeg", 0.9),
        );

        collected.push({
          entry,
          candidate,
          accuracy: evaluateBoundaryAccuracy(candidate, annotation),
          overlayUrl: buildOverlay(frame, candidate, annotation),
          error: null,
        });
      } catch (error) {
        collected.push({
          entry,
          candidate: null,
          accuracy: null,
          overlayUrl: null,
          error: error instanceof Error ? error.message : String(error),
        });
      }

      setResults([...collected]);
    }

    setProgress(null);
    setRunning(false);
  }

  /**
   * Import the annotations from an exported dataset file. Entries that already
   * have stored work are kept, so an old export never overwrites newer labels.
   */
  async function importDataset(file: File) {
    try {
      const parsed = parseAccuracyDataset(JSON.parse(await file.text()));
      const imported: Record<string, SkylineBoundaryPoint[] | null> = {};

      parsed.entries.forEach((entry) => {
        if (entry.annotation) imported[entry.id] = entry.annotation;
      });

      const { added } = stored.importAll(imported);
      setImportNotice(
        added === 0
          ? "No new annotations in that file; stored entries are kept."
          : `Imported ${added} annotation${added === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      setImportNotice(
        `Import failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  function downloadDataset() {
    if (!dataset) return;

    const payload: AccuracyDataset = {
      version: 1,
      entries: dataset.entries.map((entry) => ({
        ...entry,
        annotation: annotations[entry.id] ?? null,
      })),
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "accuracy-dataset.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto w-full min-w-0 max-w-5xl space-y-6 p-4 sm:p-8">
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-widest text-blue-500 sm:text-sm">
          AstroLens · accuracy benchmark
        </p>
        <h1 className="text-2xl font-semibold">Scanner accuracy validation</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Photos are cover-cropped into the same 640×360 frame the scanner
          captures, then scored against a manually annotated skyline. Errors are
          in percent of frame height; 100% is the bottom of the frame. A frame
          without an annotation is listed but not scored.
        </p>
      </header>

      {datasetError && (
        <p
          role="alert"
          className="rounded-lg border border-red-300 p-3 text-sm text-red-700 dark:border-red-900 dark:text-red-300"
        >
          {datasetError}
        </p>
      )}

      {dataset && (
        <p className="rounded-lg border p-3 text-sm">
          {dataset.entries.length} images · {annotatedEntries.length} annotated
          {" · "}
          {dataset.entries.length - annotatedEntries.length} unlabeled. Dataset:{" "}
          <code className="text-xs">{DATASET_URL}</code>
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor="accuracy-image">
            Image
          </label>
          <select
            id="accuracy-image"
            value={selectedId ?? ""}
            onChange={(event) => setSelectedId(event.target.value)}
            className="w-full rounded-lg border px-3 py-2 text-sm"
          >
            {dataset?.entries.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.id} ({entry.condition})
                {(annotations[entry.id] ?? null) ? " ✓" : ""}
              </option>
            ))}
          </select>

          <p className="text-xs text-gray-600 dark:text-gray-300">
            Click along the true skyline, left to right. Points are stored in
            percent of the displayed frame, so they stay valid at any image
            resolution.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (!selectedId) return;
                const points = (annotations[selectedId] ?? []).slice(0, -1);
                if (points.length === 0) stored.clear(selectedId);
                else stored.save(selectedId, points);
              }}
              className="min-h-9 rounded-lg border px-3 py-1.5 text-sm"
            >
              Undo point
            </button>
            <button
              type="button"
              onClick={() => {
                if (!selectedId) return;
                stored.clear(selectedId);
              }}
              className="min-h-9 rounded-lg border px-3 py-1.5 text-sm"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={downloadDataset}
              className="min-h-9 rounded-lg border border-blue-400 px-3 py-1.5 text-sm text-blue-700 dark:text-blue-300"
            >
              Export dataset JSON
            </button>
            <label className="min-h-9 cursor-pointer rounded-lg border border-blue-400 px-3 py-1.5 text-sm text-blue-700 dark:text-blue-300">
              Import annotations
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void importDataset(file);
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => {
                stored.clearAll();
                setImportNotice("Saved annotations cleared in this browser.");
              }}
              className="min-h-9 rounded-lg border px-3 py-1.5 text-sm"
            >
              Reset saved
            </button>
          </div>

          <p className="text-xs text-gray-600 dark:text-gray-300">
            Annotations are saved in this browser for the current dataset, so a
            reload keeps your work. Export the dataset and commit it to make the
            labels reproducible for everyone else.
            {storedCount > 0
              ? ` ${storedCount} ${storedCount === 1 ? "entry is" : "entries are"} stored locally.`
              : ""}
          </p>
          {importNotice && (
            <p role="status" className="text-xs text-blue-700 dark:text-blue-300">
              {importNotice}
            </p>
          )}

          <p className="text-xs tabular-nums text-gray-600 dark:text-gray-300">
            {selectedAnnotation?.length ?? 0} points
            {selectedAnnotation && selectedAnnotation.length < 2
              ? " — at least two are needed before this image is scored."
              : ""}
          </p>
        </div>

        <div className="space-y-2">
          <canvas
            ref={canvasRef}
            onClick={addPoint}
            className="w-full cursor-crosshair rounded-lg border bg-black"
            aria-label="Annotation canvas: click along the true skyline"
          />
          <p className="text-xs text-gray-600 dark:text-gray-300">
            Amber line: manual annotation. Cyan line: AstroLens detection (shown
            after a benchmark run).
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runBenchmark()}
            disabled={running || annotatedEntries.length === 0}
            className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-50"
          >
            {running ? "Running…" : "Run benchmark"}
          </button>
          {progress && (
            <span className="text-sm text-gray-600 dark:text-gray-300">
              {progress}
            </span>
          )}
        </div>

        {annotatedEntries.length === 0 && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            No image is annotated yet. Click the skyline on at least one image,
            export the dataset, and commit it to keep the benchmark
            reproducible.
          </p>
        )}

        {results.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: "Mean abs. error",
                value: formatPercent(summary.meanAbsoluteErrorPercent),
              },
              { label: "p90 error", value: formatPercent(summary.p90ErrorPercent) },
              {
                label: "False obstruction",
                value: formatPercent(summary.falseObstructionPercent),
              },
              {
                label: "Missed obstruction",
                value: formatPercent(summary.missedObstructionPercent),
              },
              {
                label: "Detection failures",
                value: `${summary.failedImages}/${summary.labeledImages}`,
              },
              {
                label: "Bias",
                value: formatPercent(summary.signedBiasPercent),
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-lg border p-2 sm:p-3"
              >
                <p className="text-xs text-gray-500">{card.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  {card.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {results.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-2">Image</th>
                  <th className="py-2 pr-2">Outcome</th>
                  <th className="py-2 pr-2">MAE</th>
                  <th className="py-2 pr-2">p90</th>
                  <th className="py-2 pr-2">False</th>
                  <th className="py-2 pr-2">Missed</th>
                  <th className="py-2">Context</th>
                </tr>
              </thead>
              <tbody>
                {results.map((result) => (
                  <tr key={result.entry.id} className="border-t">
                    <td className="py-2 pr-2">{result.entry.id}</td>
                    <td className="py-2 pr-2">
                      {result.candidate?.outcome ?? "failed"}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">
                      {formatPercent(
                        result.accuracy?.meanAbsoluteErrorPercent ?? null,
                      )}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">
                      {formatPercent(result.accuracy?.p90ErrorPercent ?? null)}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">
                      {formatPercent(
                        result.accuracy?.falseObstructionPercent ?? null,
                      )}
                    </td>
                    <td className="py-2 pr-2 tabular-nums">
                      {formatPercent(
                        result.accuracy?.missedObstructionPercent ?? null,
                      )}
                    </td>
                    <td className="py-2 text-xs text-gray-600 dark:text-gray-300">
                      {result.error ??
                        `${result.candidate?.method ?? "—"} · ${Math.round(
                          result.candidate?.confidencePercent ?? 0,
                        )}% confidence`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {results.map((result) =>
            result.overlayUrl ? (
              <figure key={result.entry.id} className="space-y-1">
                <NextImage
                  src={result.overlayUrl}
                  alt={`Detected and annotated skyline for ${result.entry.id}`}
                  width={FRAME_WIDTH}
                  height={FRAME_HEIGHT}
                  unoptimized
                  className="w-full rounded-lg border"
                />
                <figcaption className="text-xs text-gray-600 dark:text-gray-300">
                  {result.entry.id} · {result.entry.condition}
                </figcaption>
              </figure>
            ) : null,
          )}
        </div>

        {results.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const report = {
                generatedAt: new Date().toISOString(),
                summary,
                images: results.map((result) => ({
                  id: result.entry.id,
                  condition: result.entry.condition,
                  outcome: result.candidate?.outcome ?? null,
                  method: result.candidate?.method ?? null,
                  meanAbsoluteErrorPercent:
                    result.accuracy?.meanAbsoluteErrorPercent ?? null,
                  p90ErrorPercent: result.accuracy?.p90ErrorPercent ?? null,
                  falseObstructionPercent:
                    result.accuracy?.falseObstructionPercent ?? null,
                  missedObstructionPercent:
                    result.accuracy?.missedObstructionPercent ?? null,
                  error: result.error,
                })),
              };

              void navigator.clipboard.writeText(
                JSON.stringify(report, null, 2),
              );
            }}
            className="min-h-10 rounded-lg border px-3 py-2 text-sm"
          >
            Copy report JSON
          </button>
        )}

        {altitude.sampleCount > 0 && (
          <div className="rounded-lg border p-3 text-sm">
            <p className="font-medium">
              Physical altitude check · {altitude.sampleCount} directions
            </p>
            <p className="mt-1 text-gray-600 dark:text-gray-300">
              Mean abs. error {formatDegrees(altitude.meanAbsoluteErrorDegrees)} ·
              p90 {formatDegrees(altitude.p90ErrorDegrees)} · bias{" "}
              {formatDegrees(altitude.signedBiasDegrees)} · max{" "}
              {formatDegrees(altitude.maxAbsoluteErrorDegrees)}
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
