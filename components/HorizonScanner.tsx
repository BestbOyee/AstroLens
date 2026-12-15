"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  analyzeMotion,
  EMPTY_IMAGE_QUALITY,
  evaluateCaptureQuality,
  measureImageQuality,
  type CaptureConditions,
  type CaptureQuality,
  type ImageQualityMetrics,
  type MotionSample,
} from "@/lib/captureQuality";
import {
  combineSkylineCandidates,
  type SkylineCandidate,
} from "@/lib/skylineDetection";
import {
  getSegmentationModelServerStatus,
  getSegmentationModelStatus,
  subscribeToSegmentationModelStatus,
  type SegmentationModelStatus,
} from "@/lib/segmentationStatus";
import type { SkySegmentation } from "@/lib/skySegmentation";
import {
  calibratedSkylineAltitude,
  cameraPitchFromDeviceOrientation,
  type CalibratedSkylineAltitude,
  type CameraCalibration,
} from "@/lib/cameraCalibration";
import {
  assessScanSectors,
  clockwiseDistanceDegrees,
  sectorIssue,
  selectGuidedSector,
  type ScanSectorAssessment,
  type ScanSectorIssue,
} from "@/lib/scanGuidance";

/**
 * `lib/skySegmentation` pulls in `@huggingface/transformers` and ONNX Runtime.
 * It is imported lazily so those hundreds of KB stay out of the scanner's
 * initial bundle and are only fetched once the scanner is actually on screen.
 */
let segmentationModulePromise: Promise<
  typeof import("@/lib/skySegmentation")
> | null = null;

function loadSegmentationModule(): Promise<
  typeof import("@/lib/skySegmentation")
> {
  segmentationModulePromise ??= import("@/lib/skySegmentation");
  return segmentationModulePromise;
}

async function preloadDetectionModel(): Promise<void> {
  try {
    const runtime = await loadSegmentationModule();
    await runtime.preloadSegmentationModel();
  } catch {
    // The status store already carries the failure; captures fall back to the
    // heuristic detector and the next one retries the download.
  }
}

async function segmentSkyImage(imageDataUrl: string): Promise<SkySegmentation> {
  const runtime = await loadSegmentationModule();
  return runtime.segmentSky(imageDataUrl);
}

export type ObstructionAnalysis = SkylineCandidate;

export interface HorizonScanFrame {
  azimuth: number;
  /** Raw device orientation beta, recorded as a sensor reading. */
  pitch: number | null;
  /** Raw device orientation gamma, recorded as a sensor reading. */
  roll: number | null;
  /** Elevation of the camera's optical axis from beta/gamma, degrees. */
  cameraPitchDegrees: number | null;
  imageDataUrl: string;
  capturedAt: string;
  headingSource: "compass" | "estimated";
  obstruction?: ObstructionAnalysis;
  /** Physical skyline altitude, present only when the camera is calibrated. */
  calibratedAltitude?: CalibratedSkylineAltitude | null;
  quality?: CaptureQuality;
}

interface HorizonScannerProps {
  onScanComplete: (frames: HorizonScanFrame[]) => void;
  onCancel?: () => void;
  calibration?: CameraCalibration | null;
  /**
   * Restricts the sweep to these 0-based 15° sectors for an incremental
   * rescan. When omitted, all 24 sectors are required as before.
   */
  targetSectors?: readonly number[] | null;
}

interface AnalysisTask {
  sector: number;
  frame: HorizonScanFrame;
  generation: number;
  conditions: CaptureConditions;
  calibration: CameraCalibration | null;
}

const SECTOR_COUNT = 24;
const SECTOR_SIZE = 360 / SECTOR_COUNT;
const ALL_SECTORS = Array.from({ length: SECTOR_COUNT }, (_, sector) => sector);
const IMAGE_WIDTH = 640;
const IMAGE_HEIGHT = 360;
const ANALYSIS_WIDTH = 240;
const ANALYSIS_HEIGHT = 135;
const STABLE_HEADING_MS = 700;
const HEADING_TOLERANCE_DEGREES = 4;


function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

function getSector(azimuth: number): number {
  return Math.floor(normalizeAzimuth(azimuth) / SECTOR_SIZE) % SECTOR_COUNT;
}

function sectorCenter(sector: number): number {
  return sector * SECTOR_SIZE + SECTOR_SIZE / 2;
}

function getDirection(azimuth: number): string {
  const directions = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
  ];
  return directions[Math.round(normalizeAzimuth(azimuth) / 22.5) % 16];
}

function angularDifference(a: number, b: number): number {
  const difference = Math.abs(normalizeAzimuth(a) - normalizeAzimuth(b));
  return Math.min(difference, 360 - difference);
}

function getHeading(event: DeviceOrientationEvent): {
  azimuth: number;
  source: "compass" | "estimated";
} | null {
  const extendedEvent = event as DeviceOrientationEvent & {
    webkitCompassHeading?: number;
  };

  if (
    typeof extendedEvent.webkitCompassHeading === "number" &&
    Number.isFinite(extendedEvent.webkitCompassHeading)
  ) {
    return {
      azimuth: normalizeAzimuth(extendedEvent.webkitCompassHeading),
      source: "compass",
    };
  }

  if (
    event.absolute &&
    typeof event.alpha === "number" &&
    Number.isFinite(event.alpha)
  ) {
    return {
      azimuth: normalizeAzimuth(360 - event.alpha),
      source: "estimated",
    };
  }

  return null;
}

function isLikelySkyPixel(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const brightness = (r + g + b) / 3;
  const saturation = max - min;

  const blueSky =
    b > 65 && b >= r * 1.08 && b >= g * 0.94 && b - r >= 8;

  const brightNeutralSky =
    brightness > 165 && saturation < 38 && b >= r * 0.95;

  const paleBlueSky =
    brightness > 125 &&
    b >= r * 1.02 &&
    b >= g * 0.94 &&
    b - r >= 5 &&
    saturation < 75;

  const warmSky =
    brightness > 120 && r > 150 && r - g >= 35 && g - b >= 20;

  return blueSky || brightNeutralSky || paleBlueSky || warmSky;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function analyzeImagePixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): ObstructionAnalysis {
  const boundaries: number[] = [];
  const boundaryProfile: Array<{ xPercent: number; yPercent: number }> = [];
  const totalSampledColumns = Math.floor(width / 2);
  let totalSkyPixels = 0;
  let allSkyColumns = 0;

  for (let x = 1; x < width; x += 2) {
    let consecutiveNonSky = 0;
    let detectedBoundary = -1;
    let skyPixelsInColumn = 0;

    for (let y = 0; y < height; y += 1) {
      const index = (y * width + x) * 4;
      const r = pixels[index];
      const g = pixels[index + 1];
      const b = pixels[index + 2];

      if (isLikelySkyPixel(r, g, b)) {
        consecutiveNonSky = 0;
        skyPixelsInColumn += 1;
      } else {
        consecutiveNonSky += 1;
        if (consecutiveNonSky >= 3) {
          detectedBoundary = y - 2;
          break;
        }
      }
    }

    totalSkyPixels += skyPixelsInColumn;

    if (detectedBoundary >= 0) {
      const clampedBoundary = Math.max(0, Math.min(height, detectedBoundary));
      boundaries.push(clampedBoundary);
      boundaryProfile.push({
        xPercent: (x / (width - 1)) * 100,
        yPercent: (clampedBoundary / height) * 100,
      });
    } else {
      allSkyColumns += 1;
    }
  }

  const detectedColumnsPercent =
    totalSampledColumns > 0
      ? (boundaries.length / totalSampledColumns) * 100
      : 0;
  const allSkyColumnsPercent =
    totalSampledColumns > 0
      ? (allSkyColumns / totalSampledColumns) * 100
      : 0;
  const skyCoveragePercent =
    totalSampledColumns > 0 && height > 0
      ? (totalSkyPixels / (totalSampledColumns * height)) * 100
      : 0;

  // A frame with essentially no sky signal cannot distinguish an obstructed
  // view from a misclassified night sky, so it is never reported as open sky.
  if (skyCoveragePercent < 1) {
    return {
      outcome: "uncertain",
      obstructionPercent: 0,
      skylineYPercent: 100,
      confidencePercent: 10,
      detectedColumnsPercent: Math.round(detectedColumnsPercent),
      method: "on-device-heuristic",
      boundaryProfile,
    };
  }

  if (allSkyColumnsPercent >= 85 || skyCoveragePercent >= 97) {
    return {
      outcome: "open-sky",
      obstructionPercent: 0,
      skylineYPercent: 100,
      confidencePercent: Math.round(
        Math.min(
          100,
          Math.max(allSkyColumnsPercent, skyCoveragePercent),
        ),
      ),
      detectedColumnsPercent: Math.round(detectedColumnsPercent),
      method: "on-device-heuristic",
      boundaryProfile,
    };
  }

  if (boundaries.length < totalSampledColumns * 0.15) {
    return {
      outcome: "uncertain",
      obstructionPercent: 0,
      skylineYPercent: 100,
      confidencePercent: Math.round(
        Math.min(30, detectedColumnsPercent * 0.3),
      ),
      detectedColumnsPercent: Math.round(detectedColumnsPercent),
      method: "on-device-heuristic",
      boundaryProfile,
    };
  }

  // Median smoothing limits the influence of isolated branches and antennas.
  const smoothedBoundaries = boundaries.map((value, index) => {
    const start = Math.max(0, index - 2);
    const end = Math.min(boundaries.length, index + 3);
    return median(boundaries.slice(start, end));
  });

  const meanBoundary =
    smoothedBoundaries.reduce((sum, value) => sum + value, 0) /
    smoothedBoundaries.length;

  const skylineYPercent = (meanBoundary / height) * 100;
  const obstructionPercent = 100 - skylineYPercent;

  const coverageConfidence = Math.min(100, detectedColumnsPercent);
  const skyFraction = skylineYPercent / 100;
  const plausibleSceneFactor =
    skyFraction > 0.03 && skyFraction < 0.98 ? 1 : 0.55;
  const confidencePercent = Math.round(
    Math.max(0, Math.min(100, coverageConfidence * plausibleSceneFactor)),
  );

  if (obstructionPercent <= 2 && confidencePercent >= 60) {
    return {
      outcome: "open-sky",
      obstructionPercent: 0,
      skylineYPercent: 100,
      confidencePercent,
      detectedColumnsPercent: Math.round(detectedColumnsPercent),
      method: "on-device-heuristic",
      boundaryProfile,
    };
  }

  return {
    outcome: confidencePercent >= 60 ? "detected" : "uncertain",
    obstructionPercent: Math.round(obstructionPercent),
    skylineYPercent: Math.round(skylineYPercent),
    confidencePercent,
    detectedColumnsPercent: Math.round(detectedColumnsPercent),
    method: "on-device-heuristic",
    boundaryProfile,
  };
}

function failedAnalysis(): ObstructionAnalysis {
  return {
    outcome: "failed",
    obstructionPercent: 0,
    skylineYPercent: 100,
    confidencePercent: 0,
    detectedColumnsPercent: 0,
    method: "hybrid",
  };
}

function analyzeCanvas(sourceCanvas: HTMLCanvasElement): ObstructionAnalysis {
  const analysisCanvas = document.createElement("canvas");
  analysisCanvas.width = ANALYSIS_WIDTH;
  analysisCanvas.height = ANALYSIS_HEIGHT;

  const context = analysisCanvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!context) return failedAnalysis();

  context.drawImage(sourceCanvas, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);

  try {
    const imageData = context.getImageData(
      0,
      0,
      ANALYSIS_WIDTH,
      ANALYSIS_HEIGHT,
    );
    return analyzeImagePixels(
      imageData.data,
      ANALYSIS_WIDTH,
      ANALYSIS_HEIGHT,
    );
  } catch {
    return failedAnalysis();
  }
}

function measureCapturedImage(
  sourceCanvas: HTMLCanvasElement,
): ImageQualityMetrics {
  const canvas = document.createElement("canvas");
  canvas.width = ANALYSIS_WIDTH;
  canvas.height = ANALYSIS_HEIGHT;

  const context = canvas.getContext("2d", {
    willReadFrequently: true,
  });

  if (!context) return { ...EMPTY_IMAGE_QUALITY };

  context.drawImage(sourceCanvas, 0, 0, ANALYSIS_WIDTH, ANALYSIS_HEIGHT);

  try {
    const imageData = context.getImageData(
      0,
      0,
      ANALYSIS_WIDTH,
      ANALYSIS_HEIGHT,
    );

    return measureImageQuality(
      imageData.data,
      ANALYSIS_WIDTH,
      ANALYSIS_HEIGHT,
    );
  } catch {
    return { ...EMPTY_IMAGE_QUALITY };
  }
}

async function heuristicSkylineCandidate(
  imageDataUrl: string,
): Promise<SkylineCandidate> {
  try {
    const image = new Image();
    image.src = imageDataUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not load captured image."));
    });

    const canvas = document.createElement("canvas");
    canvas.width = IMAGE_WIDTH;
    canvas.height = IMAGE_HEIGHT;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return failedAnalysis();

    context.drawImage(image, 0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);
    return analyzeCanvas(canvas);
  } catch {
    return failedAnalysis();
  }
}

async function segmentationSkylineCandidate(
  imageDataUrl: string,
): Promise<SkylineCandidate | null> {
  try {
    const result = await segmentSkyImage(imageDataUrl);
    const points = result.boundaryProfile;
    const detectedColumnsPercent = Math.min(
      100,
      (points.length / Math.max(1, Math.ceil(result.width / 2))) * 100,
    );

    if (points.length < 2) {
      if (result.skyCoveragePercent >= 90) {
        return {
          outcome: "open-sky",
          method: "segformer",
          obstructionPercent: 0,
          skylineYPercent: 100,
              confidencePercent: Math.round(
            Math.min(100, result.skyCoveragePercent),
          ),
          detectedColumnsPercent: Math.round(detectedColumnsPercent),
          boundaryProfile: points,
        };
      }

      return {
        outcome: "uncertain",
        method: "segformer",
        obstructionPercent: 0,
        skylineYPercent: 100,
        confidencePercent: Math.round(
          Math.min(30, detectedColumnsPercent * 0.3),
        ),
        detectedColumnsPercent: Math.round(detectedColumnsPercent),
        boundaryProfile: points,
      };
    }

    // The median boundary rejects branch, antenna, and stray-mask outliers.
    const sortedBoundaries = [...points]
      .map((point) => point.yPercent)
      .sort((a, b) => a - b);
    const medianBoundary =
      sortedBoundaries[Math.floor(sortedBoundaries.length / 2)];
    const obstructionPercent = 100 - medianBoundary;
    const confidencePercent = Math.round(
      Math.min(100, detectedColumnsPercent),
    );

    if (
      obstructionPercent <= 2 &&
      result.skyCoveragePercent >= 90
    ) {
      return {
        outcome: "open-sky",
        method: "segformer",
        obstructionPercent: 0,
        skylineYPercent: 100,
        confidencePercent,
        detectedColumnsPercent: Math.round(detectedColumnsPercent),
        boundaryProfile: points,
      };
    }

    return {
      outcome: confidencePercent >= 60 ? "detected" : "uncertain",
      method: "segformer",
      obstructionPercent: Math.round(obstructionPercent),
      skylineYPercent: Math.round(medianBoundary * 10) / 10,
      confidencePercent,
      detectedColumnsPercent: Math.round(detectedColumnsPercent),
      boundaryProfile: points,
    };
  } catch (error) {
    console.warn("SegFormer skyline detection failed:", error);
    return null;
  }
}

/**
 * The shipped detection pipeline for one captured frame: SegFormer and the
 * colour heuristic in parallel, fused into a single candidate. Exported so the
 * accuracy benchmark scores exactly what the scanner uses.
 */
export async function analyzeFrameHybrid(
  imageDataUrl: string,
): Promise<SkylineCandidate> {
  const [segmentation, heuristicResult] = await Promise.all([
    segmentationSkylineCandidate(imageDataUrl),
    heuristicSkylineCandidate(imageDataUrl),
  ]);

  return combineSkylineCandidates(segmentation, heuristicResult);
}

function formatCalibratedAltitude(
  altitude: CalibratedSkylineAltitude,
): string {
  return `${altitude.altitudeDegrees.toFixed(1)}° ± ${altitude.uncertaintyDegrees.toFixed(1)}°`;
}

function formatFactorPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function captureQualityLabel(
  status: CaptureQuality["status"],
): string {
  return status === "good"
    ? "Good"
    : status === "fair"
      ? "Fair"
      : "Poor";
}

function getObstructionLabel(analysis?: ObstructionAnalysis): string {
  if (!analysis || analysis.outcome === "failed") {
    return "Unavailable";
  }
  if (analysis.outcome === "uncertain") return "Uncertain";
  if (analysis.outcome === "open-sky") return "Open sky";
  if (analysis.obstructionPercent < 20) return "Low";
  if (analysis.obstructionPercent < 45) return "Moderate";
  if (analysis.obstructionPercent < 70) return "High";
  return "Very high";
}

function issueLabel(issue: ScanSectorIssue | null | undefined): string {
  if (issue === "missing") return "not captured";
  if (issue === "failed") return "detection failed";
  if (issue === "uncertain") return "uncertain detection";
  if (issue === "low-quality") return "low capture quality";
  return "ready";
}

function issueShortLabel(issue: ScanSectorIssue): string {
  if (issue === "missing") return "Missing";
  if (issue === "failed") return "Failed";
  if (issue === "uncertain") return "Uncertain";
  return "Low quality";
}

function segmentationModelLabel(status: SegmentationModelStatus): string {
  switch (status.state) {
    case "loading":
      return status.progressPercent === null
        ? "Downloading the detection model…"
        : `Downloading the detection model… ${status.progressPercent}%`;
    case "ready":
      return "Detection model ready — analyses run in the background.";
    case "error":
      return "Detection model unavailable. Captures fall back to on-device analysis, or retry the download.";
    default:
      return "Detection model not loaded yet.";
  }
}

function segmentationModelAnnouncement(status: SegmentationModelStatus): string {
  switch (status.state) {
    case "loading":
      return "Detection model loading";
    case "ready":
      return "Detection model ready";
    case "error":
      return "Detection model unavailable";
    default:
      return "Detection model not loaded";
  }
}

function SegmentationModelIndicator({
  status,
}: {
  status: SegmentationModelStatus;
}) {
  const isLoading = status.state === "loading";
  const percent = isLoading ? status.progressPercent : null;

  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs sm:text-sm ${
        status.state === "error"
          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
          : status.state === "ready"
            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
            : "border-gray-300 bg-gray-50 text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
      }`}
    >
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
            status.state === "error"
              ? "bg-amber-500"
              : status.state === "ready"
                ? "bg-emerald-500"
                : status.state === "loading"
                  ? "animate-pulse bg-blue-500"
                  : "bg-gray-400"
          }`}
        />
        <p className="min-w-0">{segmentationModelLabel(status)}</p>
      </div>

      <span role="status" className="sr-only">
        {segmentationModelAnnouncement(status)}
      </span>

      {isLoading && (
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
          role="progressbar"
          aria-label="Detection model download"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
        >
          <div
            className={`h-full rounded-full bg-blue-600 ${
              percent === null ? "w-1/3 animate-pulse" : "transition-all"
            }`}
            style={percent === null ? undefined : { width: `${percent}%` }}
          />
        </div>
      )}

      {status.state === "error" && (
        <>
          <p className="mt-1 break-words text-[11px] opacity-80 sm:text-xs">
            {status.message}
          </p>
          <button
            type="button"
            onClick={() => void preloadDetectionModel()}
            className="mt-2 min-h-9 rounded-lg border border-amber-400 bg-white/60 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-900"
          >
            Retry download
          </button>
        </>
      )}
    </div>
  );
}

export default function HorizonScanner({
  onScanComplete,
  onCancel,
  calibration = null,
  targetSectors = null,
}: HorizonScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const framesRef = useRef<Map<number, HorizonScanFrame>>(new Map());
  const latestOrientationRef = useRef<{
    azimuth: number;
    pitch: number | null;
    roll: number | null;
    source: "compass" | "estimated";
  } | null>(null);
  const motionHistoryRef = useRef<MotionSample[]>([]);
  const onScanCompleteRef = useRef(onScanComplete);
  const captureInProgressRef = useRef(false);

  // SegFormer work is queued separately from capture, so image capture does
  // not wait for model inference before allowing the next sector.
  const analysisQueueRef = useRef<AnalysisTask[]>([]);
  const analysisWorkerRef = useRef(false);
  const scanGenerationRef = useRef(0);

  const [cameraReady, setCameraReady] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [heading, setHeading] = useState<number | null>(null);
  const [cameraPitch, setCameraPitch] = useState<number | null>(null);
  const [roll, setRoll] = useState<number | null>(null);
  const [headingSource, setHeadingSource] = useState<
    "compass" | "estimated" | null
  >(null);
  const [frames, setFrames] = useState<HorizonScanFrame[]>([]);
  const [processingSectors, setProcessingSectors] = useState<number[]>([]);
  const [currentSector, setCurrentSector] = useState<number | null>(null);
  const [selectedSector, setSelectedSector] = useState<number | null>(null);
  const modelStatus = useSyncExternalStore(
    subscribeToSegmentationModelStatus,
    getSegmentationModelStatus,
    getSegmentationModelServerStatus,
  );
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState(
    "Allow camera and motion access to begin.",
  );

  // A targeted rescan only requires, guides toward, and accepts captures in
  // the selected sectors. Everything else keeps its stored measurements.
  const requiredSectors = useMemo<readonly number[] | null>(() => {
    if (!targetSectors || targetSectors.length === 0) return null;

    return Array.from(
      new Set(
        targetSectors.filter(
          (sector) =>
            Number.isInteger(sector) &&
            sector >= 0 &&
            sector < SECTOR_COUNT,
        ),
      ),
    ).sort((a, b) => a - b);
  }, [targetSectors]);

  const rescanMode = requiredSectors !== null;
  const requiredSectorList = requiredSectors ?? ALL_SECTORS;
  const requiredSectorSet = useMemo(
    () => new Set(requiredSectorList),
    [requiredSectorList],
  );

  useEffect(() => {
    onScanCompleteRef.current = onScanComplete;
  }, [onScanComplete]);

  // Pay for the model download while the observer is still reading the
  // instructions, not during the first capture — but only once the scanner is
  // actually on screen. Opening Settings should not download ~25 MB of WASM
  // that most visits never use.
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;

    if (typeof IntersectionObserver === "undefined") {
      void preloadDetectionModel();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;

        observer.disconnect();
        void preloadDetectionModel();
      },
      { rootMargin: "200px" },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async (): Promise<boolean> => {
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera access is unavailable. Open AstroLens using HTTPS or localhost in a supported browser.",
      );
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      const video = videoRef.current;

      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setError("The camera preview could not be initialized.");
        return false;
      }

      video.srcObject = stream;
      await video.play();
      setCameraReady(true);
      return true;
    } catch (caught) {
      const name = caught instanceof Error ? caught.name : "";

      if (name === "NotAllowedError" || name === "SecurityError") {
        setError(
          "Camera permission was denied. Allow camera access in your browser settings and try again.",
        );
      } else if (name === "NotFoundError") {
        setError("No compatible camera was found on this device.");
      } else {
        setError(
          "Could not start the camera. Check browser permissions and try again.",
        );
      }
      return false;
    }
  }, []);

  const enableSensors = useCallback(async (): Promise<boolean> => {
    setError(null);

    if (
      typeof window === "undefined" ||
      !("DeviceOrientationEvent" in window)
    ) {
      setError(
        "This browser does not expose device orientation. Try a supported mobile browser.",
      );
      return false;
    }

    try {
      const OrientationConstructor =
        window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<string>;
        };

      if (typeof OrientationConstructor.requestPermission === "function") {
        const permission = await OrientationConstructor.requestPermission();
        if (permission !== "granted") {
          setError(
            "Motion permission was not granted. Enable it in your browser settings to use the guided scan.",
          );
          return false;
        }
      }

      setMessage(
        "Sensors enabled. Hold the phone upright and point toward the skyline.",
      );
      return true;
    } catch {
      setError(
        "Could not enable orientation sensors. Check browser permissions and try again.",
      );
      return false;
    }
  }, []);

  const processAnalysisQueue = useCallback(async () => {
    if (analysisWorkerRef.current) return;
    analysisWorkerRef.current = true;

    try {
      while (analysisQueueRef.current.length > 0) {
        const task = analysisQueueRef.current.shift();
        if (!task) continue;

        try {
          const obstruction = await analyzeFrameHybrid(
            task.frame.imageDataUrl,
          );

          // Ignore results from an old scan or an image that has since been
          // replaced by a newer capture in the same sector.
          if (task.generation === scanGenerationRef.current) {
            const latestFrame = framesRef.current.get(task.sector);
            if (latestFrame?.capturedAt === task.frame.capturedAt) {
              const quality = evaluateCaptureQuality({
                ...task.conditions,
                detection: {
                  confidencePercent: obstruction.confidencePercent,
                  outcome: obstruction.outcome,
                  method: obstruction.method,
                },
              });
              const calibratedAltitude = task.calibration
                ? calibratedSkylineAltitude({
                    outcome: obstruction.outcome,
                    skylineYPercent: obstruction.skylineYPercent,
                    boundaryProfile: obstruction.boundaryProfile,
                    cameraPitchReadingDegrees:
                      task.frame.cameraPitchDegrees,
                    rollDegrees: task.frame.roll,
                    calibration: task.calibration,
                  })
                : null;
              const analyzedFrame = {
                ...latestFrame,
                obstruction,
                calibratedAltitude,
                quality,
              };
              framesRef.current.set(task.sector, analyzedFrame);
              setFrames(
                Array.from(framesRef.current.values()).sort(
                  (a, b) => a.azimuth - b.azimuth,
                ),
              );
            }
          }
        } catch (analysisError) {
          console.error("Image analysis failed:", analysisError);

          if (task.generation === scanGenerationRef.current) {
            const latestFrame = framesRef.current.get(task.sector);
            if (latestFrame?.capturedAt === task.frame.capturedAt) {
              const failed = failedAnalysis();
              const quality = evaluateCaptureQuality({
                ...task.conditions,
                detection: {
                  confidencePercent: failed.confidencePercent,
                  outcome: failed.outcome,
                  method: failed.method,
                },
              });
              const analyzedFrame = {
                ...latestFrame,
                obstruction: failed,
                calibratedAltitude: null,
                quality,
              };
              framesRef.current.set(task.sector, analyzedFrame);
              setFrames(
                Array.from(framesRef.current.values()).sort(
                  (a, b) => a.azimuth - b.azimuth,
                ),
              );
            }
          }
        } finally {
          setProcessingSectors((current) => {
            const anotherTaskForSector = analysisQueueRef.current.some(
              (queued) =>
                queued.sector === task.sector &&
                queued.generation === scanGenerationRef.current,
            );
            return anotherTaskForSector
              ? current
              : current.filter((sector) => sector !== task.sector);
          });
        }
      }
    } finally {
      analysisWorkerRef.current = false;

      // The queue is checked again on every loop iteration. JavaScript
      // cannot interleave another capture between the final check and this
      // synchronous cleanup, so no queued task is stranded here.
    }
  }, []);

  const captureFrame = useCallback(() => {
    if (captureInProgressRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const orientation = latestOrientationRef.current;

    if (!video || !canvas || !orientation) {
      setMessage("Waiting for a usable compass heading before capturing.");
      return;
    }

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      setMessage("Waiting for the camera image...");
      return;
    }

    const context = canvas.getContext("2d");
    if (!context) {
      setError("Could not initialize image capture.");
      return;
    }

    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    if (!sourceWidth || !sourceHeight) {
      setMessage("The camera has not produced an image yet.");
      return;
    }

    const sector = getSector(orientation.azimuth);

    if (!requiredSectorSet.has(sector)) {
      setMessage(
        `Sector ${sector + 1} is not part of this rescan. Rotate to one of the selected directions before capturing.`,
      );
      return;
    }

    captureInProgressRef.current = true;

    try {
      canvas.width = IMAGE_WIDTH;
      canvas.height = IMAGE_HEIGHT;

      const targetRatio = IMAGE_WIDTH / IMAGE_HEIGHT;
      const sourceRatio = sourceWidth / sourceHeight;
      let sx = 0;
      let sy = 0;
      let sw = sourceWidth;
      let sh = sourceHeight;

      if (sourceRatio > targetRatio) {
        sw = sourceHeight * targetRatio;
        sx = (sourceWidth - sw) / 2;
      } else {
        sh = sourceWidth / targetRatio;
        sy = (sourceHeight - sh) / 2;
      }

      context.drawImage(
        video,
        sx,
        sy,
        sw,
        sh,
        0,
        0,
        IMAGE_WIDTH,
        IMAGE_HEIGHT,
      );

      const imageDataUrl = canvas.toDataURL("image/jpeg", 0.7);
      const capturedAt = new Date();
      const conditions: CaptureConditions = {
        image: measureCapturedImage(canvas),
        motion: analyzeMotion(
          motionHistoryRef.current,
          capturedAt.getTime(),
        ),
        orientation: {
          pitch: orientation.pitch,
          roll: orientation.roll,
        },
      };
      const frame: HorizonScanFrame = {
        azimuth: orientation.azimuth,
        pitch: orientation.pitch,
        roll: orientation.roll,
        cameraPitchDegrees: cameraPitchFromDeviceOrientation(
          orientation.pitch,
          orientation.roll,
        ),
        imageDataUrl,
        capturedAt: capturedAt.toISOString(),
        headingSource: orientation.source,
      };

      framesRef.current.set(sector, frame);
      setFrames(
        Array.from(framesRef.current.values()).sort(
          (a, b) => a.azimuth - b.azimuth,
        ),
      );

      analysisQueueRef.current.push({
        sector,
        frame,
        generation: scanGenerationRef.current,
        conditions,
        calibration,
      });
      setProcessingSectors((current) =>
        current.includes(sector) ? current : [...current, sector],
      );

      setMessage(
        `Captured sector ${sector + 1} (${Math.round(
          orientation.azimuth,
        )}°, ${getDirection(orientation.azimuth)}). Image analysis is running in the background; you can continue scanning.`,
      );

      void processAnalysisQueue();
    } catch {
      setError("Could not capture this image. Try capturing the direction again.");
    } finally {
      // The lock protects only the quick camera-to-image copy, not AI analysis.
      captureInProgressRef.current = false;
    }
  }, [processAnalysisQueue, calibration, requiredSectorSet]);

  useEffect(() => {
    if (!scanning) return;

    let lastSeenSector: number | null = null;
    let sectorEnteredMs = 0;
    let previousHeading: number | null = null;
    let stableSince = 0;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const result = getHeading(event);

      if (!result) {
        setMessage(
          "Waiting for a reliable heading. Check motion permissions; manual capture is available when a heading is detected.",
        );
        return;
      }

      const nowMs = Date.now();
      const nextPitch = typeof event.beta === "number" ? event.beta : null;
      const nextRoll = typeof event.gamma === "number" ? event.gamma : null;

      latestOrientationRef.current = {
        azimuth: result.azimuth,
        pitch: nextPitch,
        roll: nextRoll,
        source: result.source,
      };

      setHeading(result.azimuth);
      setCameraPitch(
        cameraPitchFromDeviceOrientation(nextPitch, nextRoll),
      );
      setRoll(nextRoll);
      setHeadingSource(result.source);

      motionHistoryRef.current.push({
        timeMs: nowMs,
        heading: result.azimuth,
        pitch: nextPitch,
        roll: nextRoll,
      });

      motionHistoryRef.current = motionHistoryRef.current
        .filter((sample) => nowMs - sample.timeMs <= 2_000)
        .slice(-120);

      const sector = getSector(result.azimuth);
      setCurrentSector(sector);

      if (sector !== lastSeenSector) {
        lastSeenSector = sector;
        sectorEnteredMs = nowMs;
        stableSince = nowMs;
        previousHeading = result.azimuth;

        const existingIssue = sectorIssue(
          framesRef.current.get(sector),
        );
        setMessage(
          `Facing sector ${sector + 1}/24 (${getDirection(
            result.azimuth,
          )}). ${
            existingIssue === null
              ? "This direction is captured."
              : existingIssue === "missing"
                ? "Hold steady briefly to capture it."
                : `Hold steady briefly to rebuild it (${issueLabel(
                    existingIssue,
                  )}).`
          }`,
        );
      } else if (
        previousHeading === null ||
        angularDifference(result.azimuth, previousHeading) >
          HEADING_TOLERANCE_DEGREES
      ) {
        stableSince = nowMs;
        previousHeading = result.azimuth;
      }

      const headingIsStable =
        stableSince > 0 && nowMs - stableSince >= STABLE_HEADING_MS;
      const selectedTargetMatches =
        selectedSector === null || selectedSector === sector;

      const currentFrame = framesRef.current.get(sector);
      const needsCapture =
        requiredSectorSet.has(sector) && sectorIssue(currentFrame) !== null;

      // Only rebuild a flagged sector once per visit. A capture made during
      // this visit (automatic or manual) also satisfies this, so analysis
      // finishing while the phone is still held there cannot cause a loop.
      const capturedThisVisit =
        currentFrame !== undefined &&
        Date.parse(currentFrame.capturedAt) >= sectorEnteredMs;

      if (
        headingIsStable &&
        needsCapture &&
        !capturedThisVisit &&
        selectedTargetMatches
      ) {
        captureFrame();
      }
    };

    window.addEventListener("deviceorientation", handleOrientation);
    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, [scanning, captureFrame, selectedSector, requiredSectorSet]);

  const startScan = async () => {
    setError(null);

    const [sensorsEnabled, cameraStarted] = await Promise.all([
      enableSensors(),
      startCamera(),
    ]);

    if (!cameraStarted || !sensorsEnabled) {
      stopCamera();
      return;
    }

    scanGenerationRef.current += 1;
    analysisQueueRef.current = [];
    framesRef.current.clear();
    latestOrientationRef.current = null;
    motionHistoryRef.current = [];
    captureInProgressRef.current = false;

    setFrames([]);
    setProcessingSectors([]);
    setHeading(null);
    setCameraPitch(null);
    setRoll(null);
    setHeadingSource(null);
    setCurrentSector(null);
    setSelectedSector(null);
    setMessage(
      rescanMode
        ? `Rescanning ${requiredSectorList.length} selected direction${
            requiredSectorList.length === 1 ? "" : "s"
          }. Rotate to each one, pause, and capture it. Other directions keep their stored measurements.`
        : "Start facing north, then rotate clockwise slowly. Pause in each 15-degree sector. Captures are saved immediately and analyzed in the background.",
    );
    setScanning(true);
  };

  const finishScan = () => {
    const capturedFrames = Array.from(framesRef.current.values()).sort(
      (a, b) => a.azimuth - b.azimuth,
    );

    const missing = requiredSectorList.filter(
      (sector) => !framesRef.current.has(sector),
    );

    if (missing.length > 0) {
      setError(
        `Captured ${requiredSectorList.length - missing.length} of ${
          requiredSectorList.length
        } required sectors. Missing: ${missing
          .map(
            (sector) =>
              `${sector + 1} (${Math.round(sectorCenter(sector))}°)`,
          )
          .join(", ")}. Select a missing sector, point toward it, and capture it before finishing.`,
      );
      return;
    }

    const pendingAnalysis = capturedFrames
      .filter((frame) => requiredSectorSet.has(getSector(frame.azimuth)))
      .some((frame) => !frame.obstruction);
    if (
      pendingAnalysis ||
      analysisQueueRef.current.length > 0 ||
      analysisWorkerRef.current
    ) {
      setError(
        "All images are captured, but some are still being analyzed. Wait for the analysis queue to finish before completing the scan.",
      );
      return;
    }

    setScanning(false);
    stopCamera();
    onScanCompleteRef.current(
      capturedFrames.filter((frame) =>
        requiredSectorSet.has(getSector(frame.azimuth)),
      ),
    );
  };

  const cancelScan = () => {
    scanGenerationRef.current += 1;
    analysisQueueRef.current = [];
    setProcessingSectors([]);
    setScanning(false);
    stopCamera();
    framesRef.current.clear();
    latestOrientationRef.current = null;
    motionHistoryRef.current = [];
    captureInProgressRef.current = false;

    setFrames([]);
    setCurrentSector(null);
    setSelectedSector(null);
    setError(null);
    setMessage("Scan cancelled.");
    onCancel?.();
  };

  useEffect(() => {
    return () => {
      scanGenerationRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const capturedCount = requiredSectorList.filter((sector) =>
    frames.some((frame) => getSector(frame.azimuth) === sector),
  ).length;
  const requiredCount = requiredSectorList.length;
  const coverage = Math.round((capturedCount / requiredCount) * 100);
  const analyzedCount = frames.filter((frame) => frame.obstruction).length;
  const analyzedRequiredCount = requiredSectorList.filter((sector) =>
    frames.some(
      (frame) =>
        getSector(frame.azimuth) === sector && Boolean(frame.obstruction),
    ),
  ).length;
  const pendingCount = processingSectors.length;

  // Guidance, attention lists, and completion only consider the sectors this
  // scan is responsible for. A rescan never reports an unselected direction
  // as missing.

  const assessments = assessScanSectors(frames);
  const assessmentBySector = new Map(
    assessments.map((assessment) => [assessment.sector, assessment]),
  );

  const guidedAssessments = rescanMode
    ? assessments.filter((assessment) =>
        requiredSectorSet.has(assessment.sector),
      )
    : assessments;

  const guidedTarget = selectGuidedSector({
    assessments: guidedAssessments,
    currentAzimuth: heading,
    currentSector,
    selectedSector,
  });

  const guidedAssessment =
    guidedTarget === null
      ? undefined
      : assessmentBySector.get(guidedTarget);

  const attentionAssessments = guidedAssessments.filter(
    (
      assessment,
    ): assessment is ScanSectorAssessment & {
      issue: ScanSectorIssue;
    } => assessment.issue !== null,
  );
  const attentionCounts = {
    missing: attentionAssessments.filter(
      (assessment) => assessment.issue === "missing",
    ).length,
    failed: attentionAssessments.filter(
      (assessment) => assessment.issue === "failed",
    ).length,
    uncertain: attentionAssessments.filter(
      (assessment) => assessment.issue === "uncertain",
    ).length,
    lowQuality: attentionAssessments.filter(
      (assessment) => assessment.issue === "low-quality",
    ).length,
  };
  const attentionTotal = attentionAssessments.length;
  const attentionSummary = [
    attentionCounts.missing > 0
      ? `${attentionCounts.missing} missing`
      : null,
    attentionCounts.failed > 0
      ? `${attentionCounts.failed} failed`
      : null,
    attentionCounts.uncertain > 0
      ? `${attentionCounts.uncertain} uncertain`
      : null,
    attentionCounts.lowQuality > 0
      ? `${attentionCounts.lowQuality} low quality`
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" · ");

  const turnInstruction = (() => {
    if (currentSector === null) {
      return "Hold your phone upright and wait for a compass heading.";
    }

    if (selectedSector !== null) {
      const selected = assessmentBySector.get(selectedSector);
      const selectedIssue = selected?.issue ?? null;

      return currentSector === selectedSector
        ? `You are pointing toward sector ${
            selectedSector + 1
          }${selectedIssue ? ` — ${issueLabel(selectedIssue)}` : ""}. Pause, then tap “Capture this direction”.`
        : `Rotate slowly toward sector ${selectedSector + 1} (${Math.round(
            sectorCenter(selectedSector),
          )}°)${selectedIssue ? ` — ${issueLabel(selectedIssue)}` : ""}.`;
    }

    if (capturedCount === requiredCount) {
      if (pendingCount > 0) {
        return `All ${requiredCount} required directions are captured. Wait for the remaining image analyses.`;
      }

      if (attentionTotal > 0 && guidedTarget !== null) {
        if (currentSector === guidedTarget) {
          return `All sectors are captured. You are pointing toward sector ${
            guidedTarget + 1
          } (${issueLabel(
            guidedAssessment?.issue,
          )}). Pause briefly to rebuild it, or finish and review the estimates.`;
        }

        return `All sectors are captured, but ${attentionTotal} direction${
          attentionTotal === 1 ? "" : "s"
        } still need attention. Next is sector ${
          guidedTarget + 1
        } (${Math.round(
          sectorCenter(guidedTarget),
        )}°, ${issueLabel(
          guidedAssessment?.issue,
        )}). Rotate there to rebuild it, or finish and review the estimates.`;
      }

      return `All ${requiredCount} required directions are captured and analyzed. Review the estimates before finishing.`;
    }

    if (guidedTarget === null) {
      return "Rotate slowly to review the horizon.";
    }

    if (currentSector === guidedTarget) {
      return `You are pointing toward sector ${
        currentSector + 1
      } — ${issueLabel(
        guidedAssessment?.issue,
      )}. Pause briefly to capture it.`;
    }

    const distance =
      heading === null
        ? null
        : Math.round(
            clockwiseDistanceDegrees(
              heading,
              sectorCenter(guidedTarget),
            ),
          );

    return `Rotate clockwise${
      distance === null ? "" : ` ${distance}°`
    } toward sector ${guidedTarget + 1} (${Math.round(
      sectorCenter(guidedTarget),
    )}°) — ${issueLabel(
      guidedAssessment?.issue,
    )}. Keep the skyline visible.`;
  })();

  const analyzedFrames = frames.filter((frame) => frame.obstruction);
  const reliableFrames = analyzedFrames.filter(
    (frame) =>
      frame.obstruction?.outcome === "detected" ||
      frame.obstruction?.outcome === "open-sky",
  );
  const averageObstruction =
    reliableFrames.length > 0
      ? Math.round(
          reliableFrames.reduce(
            (sum, frame) =>
              sum + (frame.obstruction?.obstructionPercent ?? 0),
            0,
          ) / reliableFrames.length,
        )
      : null;

  const uncertainCount = analyzedFrames.filter(
    (frame) => frame.obstruction?.outcome === "uncertain",
  ).length;
  const failedCount = analyzedFrames.filter(
    (frame) => frame.obstruction?.outcome === "failed",
  ).length;

  const qualityCounts = {
    good: analyzedFrames.filter(
      (frame) => frame.quality?.status === "good",
    ).length,
    fair: analyzedFrames.filter(
      (frame) => frame.quality?.status === "fair",
    ).length,
    poor: analyzedFrames.filter(
      (frame) => frame.quality?.status === "poor",
    ).length,
  };

  return (
    <section
      ref={rootRef}
      className="space-y-4 rounded-xl border border-observatory-line p-3 sm:space-y-5 sm:p-5"
    >
      <div>
        <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-blue-500 sm:text-sm">
          AstroLens · {rescanMode ? "targeted horizon rescan" : "24-sector horizon scan"}
          <span className="rounded-full border border-amber-500/50 px-2 py-0.5 text-[10px] font-semibold tracking-normal text-amber-600 dark:text-amber-300">
            Beta
          </span>
        </p>
        <h2 className="mt-1 text-xl font-semibold">
          {rescanMode ? "Rescan selected directions" : "Scan your surroundings"}
        </h2>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          {rescanMode
            ? `Only the ${requiredCount} selected direction${
                requiredCount === 1 ? "" : "s"
              } will be captured and reviewed. Every other stored measurement is kept unchanged.`
            : "Hold your phone vertically and rotate through a full 360 degrees. Each image is saved immediately and analyzed locally in the background, so you do not need to wait for the AI model between directions. Guidance prioritizes missing directions first, then failed, uncertain, or low-quality captures, and rebuilds a flagged direction when you pause in it."}
        </p>
        <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
          Beta: detection accuracy has not been validated against labeled field
          photos. Review every direction before saving.
        </p>
      </div>

      <SegmentationModelIndicator status={modelStatus} />

      <div className="relative overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="aspect-[4/3] w-full object-cover sm:aspect-video"
          aria-label="Live camera preview for the horizon scan"
        />

        {!cameraReady && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">
            Camera preview will appear here after you start the scan.
          </div>
        )}

        {cameraReady && heading !== null && (
          <div className="absolute bottom-2 left-2 right-2 flex items-center gap-2 rounded-xl border border-white/20 bg-black/75 p-2 text-white shadow-lg backdrop-blur-md sm:bottom-3 sm:left-3 sm:right-3 sm:gap-3 sm:rounded-2xl sm:p-3">
            <div className="relative h-16 w-16 shrink-0 sm:h-20 sm:w-20">
              <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2">
                <div className="h-0 w-0 border-x-[7px] border-b-[11px] border-x-transparent border-b-cyan-400" />
              </div>
              <div
                className="absolute inset-1 rounded-full border border-white/40 transition-transform duration-150"
                style={{ transform: `rotate(${-heading}deg)` }}
              >
                {["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map(
                  (label, index) => {
                    const angle = index * 45;
                    return (
                      <span
                        key={label}
                        className={`absolute left-1/2 top-1/2 text-[10px] font-semibold sm:text-xs ${
                          label === "N" ? "text-cyan-300" : "text-white/90"
                        }`}
                        style={{
                          transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-24px) rotate(${-angle}deg)`,
                        }}
                      >
                        {label}
                      </span>
                    );
                  },
                )}
                <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400" />
              </div>
            </div>

            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-white/60 sm:text-xs">
                Currently facing
              </p>
              <p className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                {getDirection(heading)}
                <span className="ml-2 text-base font-normal text-cyan-300 sm:text-lg">
                  {Math.round(heading)}°
                </span>
              </p>
              <p className="mt-1 text-[10px] text-white/70 sm:text-xs">
                {headingSource === "compass"
                  ? "Compass heading"
                  : "Estimated heading"}
              </p>
            </div>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <details className="rounded-lg border border-observatory-line px-3 py-2">
        <summary className="cursor-pointer py-1 text-sm font-medium">
          Technical sensor readings
        </summary>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900 sm:p-3">
            <p className="text-xs text-gray-500">Heading</p>
            <p className="mt-1 font-semibold tabular-nums">
              {heading === null ? "—" : `${heading.toFixed(0)}°`}
            </p>
          </div>
          <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900 sm:p-3">
            <p className="text-xs text-gray-500">Camera pitch</p>
            <p className="mt-1 font-semibold tabular-nums">
              {cameraPitch === null
                ? "—"
                : `${cameraPitch.toFixed(1)}°`}
            </p>
          </div>
          <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900 sm:p-3">
            <p className="text-xs text-gray-500">Roll</p>
            <p className="mt-1 font-semibold tabular-nums">
              {roll === null ? "—" : `${roll.toFixed(0)}°`}
            </p>
          </div>
        </div>
      </details>

      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900 dark:bg-blue-950 sm:p-4">
        <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
          {capturedCount === requiredCount
            ? pendingCount > 0
              ? `All required directions captured · ${pendingCount} analyses pending`
              : attentionTotal > 0
                ? `${attentionTotal} direction${
                    attentionTotal === 1 ? "" : "s"
                  } need attention`
                : `All ${requiredCount} required directions captured and analyzed`
            : guidedTarget !== null
              ? `Next target: sector ${guidedTarget + 1} · ${Math.round(
                  sectorCenter(guidedTarget),
                )}° · ${issueLabel(guidedAssessment?.issue)}`
              : "Waiting for compass heading"}
        </p>
        <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">
          {turnInstruction}
        </p>

        {attentionTotal > 0 && (
          <div className="mt-3 border-t border-blue-200 pt-3 dark:border-blue-900">
            <p className="text-xs font-medium text-blue-900 dark:text-blue-100">
              Needs attention · {attentionSummary}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {attentionAssessments
                .slice()
                .sort(
                  (a, b) => a.sector - b.sector,
                )
                .map((assessment) => (
                  <button
                    key={assessment.sector}
                    type="button"
                    onClick={() => {
                      setSelectedSector(assessment.sector);
                      setError(null);
                      setMessage(
                        `Sector ${assessment.sector + 1} selected (${Math.round(
                          sectorCenter(assessment.sector),
                        )}°) — ${issueLabel(
                          assessment.issue,
                        )}. Point the camera toward this heading, then capture it to update its estimate.`,
                      );
                    }}
                    className={`min-h-9 rounded-full border px-2.5 py-1 text-xs ${
                      assessment.sector === guidedTarget
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-blue-300 bg-white/60 text-blue-900 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-100"
                    }`}
                  >
                    {String(assessment.sector + 1).padStart(2, "0")} ·{" "}
                    {issueShortLabel(assessment.issue)}
                  </button>
                ))}
            </div>
            <p className="mt-2 text-xs text-blue-800/80 dark:text-blue-200/80">
              Flags are ordered missing/failed, then uncertain, then low
              quality. Automatic guidance follows the nearest flagged sector
              clockwise, and passing a flagged sector can rebuild it
              automatically once per visit.
            </p>
          </div>
        )}

        {headingSource === "estimated" && (
          <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
            Heading is approximate. Move slowly and use manual capture if
            directions appear inaccurate.
          </p>
        )}

        {selectedSector !== null && (
          <button
            type="button"
            onClick={() => setSelectedSector(null)}
            className="mt-3 min-h-10 rounded-lg border border-blue-300 px-3 py-2 text-sm dark:border-blue-700"
          >
            Return to automatic guidance
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">
            {rescanMode ? "Rescan coverage" : "Scan coverage"}
          </span>
          <span className="tabular-nums">
            {capturedCount}/{requiredCount} · {coverage}%
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
          role="progressbar"
          aria-label="Horizon scan coverage"
          aria-valuemin={0}
          aria-valuemax={requiredCount}
          aria-valuenow={capturedCount}
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-all"
            style={{ width: `${coverage}%` }}
          />
        </div>

        <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
          {Array.from({ length: SECTOR_COUNT }, (_, sector) => {
            const frame = frames.find(
              (item) => getSector(item.azimuth) === sector,
            );
            const captured = Boolean(frame);
            const analysis = frame?.obstruction;
            const isProcessing = processingSectors.includes(sector);
            const isCurrent = currentSector === sector;
            const isTarget = guidedTarget === sector;
            const center = sectorCenter(sector);
            const sectorAssessment = assessmentBySector.get(sector);
            const needsRecapture =
              sectorAssessment?.issue === "low-quality";
            const isRequired = requiredSectorSet.has(sector);

            return (
              <button
                key={sector}
                type="button"
                disabled={!isRequired}
                onClick={() => {
                  setSelectedSector(sector);
                  setError(null);
                  setMessage(
                    `Sector ${sector + 1} selected (${Math.round(
                      center,
                    )}°) — ${issueLabel(
                      sectorAssessment?.issue,
                    )}. Point the camera toward this heading, then capture it to update its estimate.`,
                  );
                }}
                aria-pressed={isTarget}
                aria-label={`Sector ${sector + 1}, ${Math.round(
                  center,
                )} degrees, ${
                  isProcessing
                    ? "analysis pending"
                    : sectorAssessment?.issue
                      ? issueShortLabel(sectorAssessment.issue)
                      : captured
                        ? "captured"
                        : "missing"
                }`}
                className={`min-h-[62px] rounded-lg border p-1 text-center text-xs transition sm:min-h-14 sm:p-2 sm:text-sm ${
                  !isRequired
                    ? "cursor-not-allowed opacity-40"
                    : ""
                } ${
                  isProcessing
                    ? "border-blue-500 bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-200"
                    : captured
                      ? analysis?.outcome === "failed"
                        ? "border-red-500 bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-200"
                        : analysis?.outcome === "uncertain"
                          ? "border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                          : needsRecapture
                            ? "border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-950 dark:text-orange-200"
                            : "border-green-600 bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"
                      : isTarget
                        ? "border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200"
                        : "border-gray-300 dark:border-gray-700"
                }${isTarget ? " ring-2 ring-blue-500" : ""}`}
              >
                <span className="block font-semibold">
                  {String(sector + 1).padStart(2, "0")}
                </span>
                <span className="block text-[10px] sm:text-xs">
                  {Math.round(center)}° {getDirection(center)}
                </span>
                <span className="block text-[10px] sm:text-xs">
                  {!isRequired
                    ? "Not in rescan"
                    : isProcessing
                    ? "Analyzing…"
                    : captured
                      ? analysis
                        ? analysis.outcome === "failed"
                          ? "Detection failed"
                          : analysis.outcome === "open-sky"
                            ? "Open sky"
                            : analysis.outcome === "uncertain"
                              ? `Uncertain · ${analysis.obstructionPercent}%`
                              : `${analysis.obstructionPercent}% blocked`
                        : "Analyzing…"
                      : isCurrent
                        ? "Here"
                        : "Missing"}
                </span>
                {captured && needsRecapture && (
                  <span className="block text-[10px] font-medium text-orange-600 dark:text-orange-400 sm:text-xs">
                    Recapture
                  </span>
                )}
                {captured &&
                  !needsRecapture &&
                  analysis?.outcome === "uncertain" && (
                    <span className="block text-[10px] sm:text-xs">
                      Check result
                    </span>
                  )}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-gray-500">
          Blue sectors are being analyzed; green sectors have a usable
          estimate; amber sectors are uncertain; orange sectors have low
          capture quality; red sectors failed detection. The guided target has
          a blue ring. Select any sector to target or recapture it.{" "}
          {rescanMode
            ? `Only the ${requiredCount} selected sector${
                requiredCount === 1 ? "" : "s"
              } can be captured; the rest keep their stored measurements.`
            : "All 24 sectors are required."}
        </p>
      </div>

      <section className="space-y-3 rounded-xl border border-observatory-line p-3 sm:p-4">
        <div>
          <h3 className="font-semibold">Obstruction analysis</h3>
          <p className="mt-1 text-xs text-gray-500">
            SegFormer and the colour heuristic analyze each saved image in
            parallel. Agreement raises confidence; disagreement or a weak
            boundary is reported as uncertain, and a failed detection is never
            treated as open sky.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
            <p className="text-xs text-gray-500">Mean image obstruction</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {averageObstruction === null ? "—" : `${averageObstruction}%`}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Across {reliableFrames.length} reliable sectors
            </p>
          </div>
          <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
            <p className="text-xs text-gray-500">Analysis remaining</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {pendingCount}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {uncertainCount} uncertain · {failedCount} failed
            </p>
          </div>
          <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-900">
            <p className="text-xs text-gray-500">Capture quality</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {analyzedCount === 0
                ? "—"
                : `${qualityCounts.good}/${analyzedCount}`}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {qualityCounts.good} good · {qualityCounts.fair} fair ·{" "}
              {qualityCounts.poor} poor
            </p>
          </div>
        </div>

        {analyzedFrames.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Captured sector estimates</p>
            {analyzedFrames
              .slice()
              .sort((a, b) => a.azimuth - b.azimuth)
              .map((frame) => {
                const analysis = frame.obstruction!;
                const sector = getSector(frame.azimuth);

                return (
                  <div
                    key={`${sector}-${frame.capturedAt}`}
                    className="rounded-lg border border-observatory-line p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">
                          Sector {String(sector + 1).padStart(2, "0")} ·{" "}
                          {Math.round(frame.azimuth)}° ·{" "}
                          {getDirection(frame.azimuth)}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {analysis.outcome === "failed"
                            ? "Detection failed"
                            : analysis.outcome === "open-sky"
                              ? "Open sky — no meaningful obstruction"
                              : analysis.outcome === "uncertain"
                                ? `Uncertain estimate · ${analysis.confidencePercent}% confidence`
                                : `${getObstructionLabel(analysis)} obstruction · ${analysis.confidencePercent}% confidence`}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          Method:{" "}
                          {analysis.method === "segformer"
                            ? "SegFormer AI segmentation"
                            : analysis.method === "hybrid"
                              ? "Hybrid SegFormer + heuristic"
                              : "Heuristic only"}
                        </p>
                      </div>
                      <p className="shrink-0 text-lg font-semibold tabular-nums">
                        {analysis.obstructionPercent}%
                      </p>
                    </div>

                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                      <div
                        className={`h-full rounded-full ${
                          analysis.outcome === "failed"
                            ? "bg-red-500"
                            : analysis.outcome === "uncertain"
                              ? "bg-amber-500"
                              : "bg-blue-600"
                        }`}
                        style={{
                          width: `${analysis.obstructionPercent}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-gray-500 sm:grid-cols-2 sm:gap-2">
                      <p>
                        Skyline position: {analysis.skylineYPercent}% down
                        from image top
                      </p>
                      <p>
                        Calibrated altitude:{" "}
                        {analysis.outcome === "failed"
                          ? "unavailable"
                          : analysis.outcome === "open-sky"
                            ? "open sky"
                            : frame.calibratedAltitude
                              ? formatCalibratedAltitude(
                                  frame.calibratedAltitude,
                                )
                              : calibration
                                ? "unavailable (no camera pitch)"
                                : "not calibrated"}
                      </p>
                    </div>

                    {frame.quality && (
                      <div className="mt-3 rounded-lg border border-observatory-line p-2 sm:p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium">
                            Capture quality
                          </p>
                          <p
                            className={`text-xs font-semibold ${
                              frame.quality.status === "good"
                                ? "text-green-700 dark:text-green-400"
                                : frame.quality.status === "fair"
                                  ? "text-amber-700 dark:text-amber-300"
                                  : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {frame.quality.score}/100 ·{" "}
                            {captureQualityLabel(frame.quality.status)}
                          </p>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-gray-500">
                          <p>
                            Heading stability:{" "}
                            {formatFactorPercent(
                              frame.quality.factors.headingStability,
                            )}
                          </p>
                          <p>
                            Image sharpness:{" "}
                            {formatFactorPercent(
                              frame.quality.factors.sharpness,
                            )}
                          </p>
                          <p>
                            Exposure:{" "}
                            {formatFactorPercent(
                              frame.quality.factors.exposure,
                            )}
                          </p>
                          <p>
                            Skyline detection:{" "}
                            {formatFactorPercent(
                              frame.quality.factors.detection,
                            )}
                          </p>
                        </div>

                        {frame.quality.issues.length > 0 && (
                          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-700 dark:text-amber-300">
                            {frame.quality.issues.map(
                              (issue, issueIndex) => (
                                <li key={issueIndex}>{issue}</li>
                              ),
                            )}
                          </ul>
                        )}

                        {frame.quality.recaptureRecommended && (
                          <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                            This capture may be unreliable. Capture this
                            direction again.
                          </p>
                        )}
                      </div>
                    )}


                  </div>
                );
              })}
          </div>
        )}

        {analyzedFrames.length === 0 && (
          <p className="text-sm text-gray-500">
            Obstruction estimates will appear here as images finish processing.
          </p>
        )}

        <p className="text-xs text-gray-500">
          Obstruction percentage estimates the portion of the image below the
          detected boundary. Skyline position is measured in image
          coordinates. A physical altitude is shown only when the camera is
          calibrated; it uses the calibrated vertical field of view and the
          recorded camera pitch, with an estimated uncertainty. Without
          calibration, skyline positions stay image-relative.
        </p>
      </section>

      <p
        className="rounded-lg border border-observatory-line p-3 text-sm text-gray-600 dark:text-gray-300"
        aria-live="polite"
      >
        {message}
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-300 p-3 text-sm text-red-700 dark:border-red-900 dark:text-red-300"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {!scanning ? (
          <button
            type="button"
            onClick={startScan}
            className="min-h-12 w-full rounded-xl bg-blue-600 px-5 py-3 text-base font-semibold text-white shadow-lg hover:bg-blue-700 sm:w-auto"
          >
            {rescanMode
              ? `Start rescan (${requiredCount} direction${
                  requiredCount === 1 ? "" : "s"
                })`
              : "Start 360° scan"}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={captureFrame}
              className="min-h-14 w-full rounded-xl bg-blue-600 px-5 py-3 text-base font-semibold text-white shadow-lg hover:bg-blue-700 sm:w-auto"
            >
              Capture this direction
            </button>
            <button
              type="button"
              onClick={finishScan}
              disabled={
                capturedCount !== requiredCount ||
                pendingCount > 0 ||
                analyzedRequiredCount !== requiredCount
              }
              className="min-h-12 w-full rounded-xl border border-observatory-line px-4 py-3 text-sm font-medium hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-gray-800 sm:w-auto"
            >
              {pendingCount > 0
                ? `Analyzing ${pendingCount}…`
                : rescanMode
                  ? "Finish rescan"
                  : "Finish scan"}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={cancelScan}
          className="min-h-12 w-full rounded-xl border border-observatory-line px-4 py-3 text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-800 sm:w-auto"
        >
          Cancel
        </button>
      </div>

      <p className="text-xs text-gray-500">
        Images and analysis are processed locally in the browser. Night
        scenes, clouds, haze, sunsets, and unusual foreground colors can
        produce inaccurate estimates. Capture quality combines heading
        stability, device movement, exposure, sharpness, and skyline detection
        confidence; it is a heuristic score, not a calibrated probability.
        Calibrated altitudes combine the measured vertical field of view with
        the device tilt sensor; they remain estimates. Level the phone while
        scanning and verify important directions independently. Images and
        measurements remain in browser memory unless the parent component
        saves them.
      </p>
    </section>
  );
}
