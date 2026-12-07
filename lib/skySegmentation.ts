
import { env, pipeline } from "@huggingface/transformers";

const MODEL_ID = "Xenova/segformer-b2-finetuned-ade-512-512";
const MAX_IMAGE_DIMENSION = 512;

type SegmentationResult = {
  label: string;
  score: number | null;
  mask: {
    data: Uint8Array | Uint8ClampedArray;
    width: number;
    height: number;
    channels: number;
  };
};

type Segmenter = (
  image: string,
) => Promise<SegmentationResult[]>;

let segmenterPromise: Promise<Segmenter> | null = null;
let runtimeConfigured = false;

/**
 * Observable state of the SegFormer download. The scanner renders it so the
 * observer can tell why the first analyses are slow and whether detection is
 * available at all.
 */
export type SegmentationModelStatus =
  | { state: "idle" }
  | { state: "loading"; progressPercent: number | null }
  | { state: "ready" }
  | { state: "error"; message: string };

const IDLE_STATUS: SegmentationModelStatus = { state: "idle" };

let modelStatus: SegmentationModelStatus = IDLE_STATUS;
const statusListeners = new Set<() => void>();

function setModelStatus(next: SegmentationModelStatus): void {
  modelStatus = next;
  statusListeners.forEach((listener) => listener());
}

/** Returns the same object until the status changes, so it is safe as a
 * `useSyncExternalStore` snapshot. */
export function getSegmentationModelStatus(): SegmentationModelStatus {
  return modelStatus;
}

/** Server/hydration snapshot: nothing has been downloaded yet. */
export function getSegmentationModelServerStatus(): SegmentationModelStatus {
  return IDLE_STATUS;
}

export function subscribeToSegmentationModelStatus(
  listener: () => void,
): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

type ModelProgressInfo = {
  status?: string;
  progress?: number;
};

function handleModelProgress(info: ModelProgressInfo): void {
  if (info.status === "ready") {
    setModelStatus({ state: "ready" });
    return;
  }

  // Per-file byte progress arrives both as `progress_total` (aggregate across
  // every file) and as `progress` (one file). Only the aggregate is shown, and
  // the per-file event must not overwrite it with a smaller number.
  if (info.status === "progress_total") {
    const percent =
      typeof info.progress === "number" && Number.isFinite(info.progress)
        ? Math.min(100, Math.max(0, Math.round(info.progress)))
        : null;

    setModelStatus({ state: "loading", progressPercent: percent });
    return;
  }

  if (info.status === "progress") return;

  if (info.status === "initiate" || info.status === "download") {
    if (modelStatus.state !== "loading") {
      setModelStatus({ state: "loading", progressPercent: null });
    }
  }
}

function configureRuntime(): void {
  if (runtimeConfigured) return;
  runtimeConfigured = true;

  // The WASM backend loads the model and runs inference on the main thread
  // by default, freezing the scanner for several seconds per frame. ORT's
  // proxy worker moves that work off the UI thread so camera captures and
  // compass events keep flowing while the model downloads and runs.
  const wasm = env.backends.onnx?.wasm;
  if (wasm && typeof Worker !== "undefined") {
    wasm.proxy = true;
  }
}

async function getSegmenter(): Promise<Segmenter> {
  configureRuntime();

  if (!segmenterPromise) {
    setModelStatus({ state: "loading", progressPercent: null });

    segmenterPromise = pipeline("image-segmentation", MODEL_ID, {
      progress_callback: handleModelProgress,
    }) as unknown as Promise<Segmenter>;
  }

  try {
    const segmenter = await segmenterPromise;

    if (modelStatus.state !== "ready") {
      setModelStatus({ state: "ready" });
    }

    return segmenter;
  } catch (error) {
    segmenterPromise = null;
    setModelStatus({
      state: "error",
      message:
        error instanceof Error
          ? error.message
          : "The detection model could not be loaded.",
    });

    // If the proxy worker cannot start, retry on the main thread on the next
    // frame so detection still works, even if the UI is less responsive.
    const wasm = env.backends.onnx?.wasm;
    if (wasm?.proxy) {
      wasm.proxy = false;
    }

    throw error;
  }
}

/**
 * Start downloading and initializing the model before the first capture, so a
 * sweep does not spend its opening seconds on the download. Safe to call more
 * than once: the pipeline promise is shared. Failures are reported through
 * `getSegmentationModelStatus` and retried by the next capture.
 */
export async function preloadSegmentationModel(): Promise<void> {
  configureRuntime();

  // A failed load disables the proxy worker. An explicit retry should attempt
  // the off-main-thread path again instead of silently sticking with the
  // slower main-thread fallback for the rest of the session.
  const wasm = env.backends.onnx?.wasm;
  if (wasm && typeof Worker !== "undefined" && !wasm.proxy) {
    wasm.proxy = true;
  }

  try {
    await getSegmenter();
  } catch {
    // The status store already carries the failure. Captures fall back to the
    // heuristic detector and the next one retries the download.
  }
}

/**
 * Resize the original photograph before model inference.
 * This limits memory consumption and the size of the returned masks.
 */
async function prepareImage(imageUrl: string): Promise<string> {
  const image = new Image();
  image.src = imageUrl;

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () =>
      reject(new Error(`Could not load image: ${imageUrl}`));
  });

  const scale = Math.min(
    1,
    MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight),
  );

  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not create image preprocessing canvas.");
  }

  context.drawImage(image, 0, 0, width, height);

  return canvas.toDataURL("image/jpeg", 0.85);
}

export type SkySegmentation = {
  width: number;
  height: number;
  skyMask: Uint8Array;
  boundaryProfile: Array<{
    xPercent: number;
    yPercent: number;
  }>;
  skyCoveragePercent: number;
};

export async function segmentSky(
  imageUrl: string,
): Promise<SkySegmentation> {
  // Reduce the image size before inference.
  const preparedImage = await prepareImage(imageUrl);

  const segmenter = await getSegmenter();
  const results = await segmenter(preparedImage);

  const skyResult = results.find(
    (result) => result.label.toLowerCase() === "sky",
  );

  if (!skyResult) {
    throw new Error(
      "The segmentation model did not identify a sky region.",
    );
  }

  const { width, height, data, channels } = skyResult.mask;

  if (!width || !height || !data.length || !channels) {
    throw new Error("The model returned an invalid sky mask.");
  }

  const skyMask = new Uint8Array(width * height);
  let skyPixels = 0;

  for (let i = 0; i < width * height; i++) {
    const value = data[i * channels];

    if (value > 127) {
      skyMask[i] = 1;
      skyPixels++;
    }
  }

  const boundaryProfile: SkySegmentation["boundaryProfile"] = [];

  // Sample every second horizontal pixel.
  for (let x = 0; x < width; x += 2) {
    let firstForegroundY = -1;

    for (let y = 0; y < height - 1; y++) {
      const current = skyMask[y * width + x];
      const below = skyMask[(y + 1) * width + x];

      if (current === 1 && below === 0) {
        firstForegroundY = y + 1;
        break;
      }
    }

    if (firstForegroundY >= 0) {
      boundaryProfile.push({
        xPercent: (x / width) * 100,
        yPercent: (firstForegroundY / height) * 100,
      });
    }
  }

  return {
    width,
    height,
    skyMask,
    boundaryProfile,
    skyCoveragePercent: Math.round(
      (skyPixels / (width * height)) * 100,
    ),
  };
}
