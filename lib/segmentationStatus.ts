/**
 * Status of the SegFormer download, kept in its own module.
 *
 * The scanner renders this state, but the module that actually loads the model
 * pulls in `@huggingface/transformers` and ONNX Runtime (hundreds of KB). If the
 * store lived there, every route importing the scanner would bundle the model
 * runtime in its initial JavaScript. Splitting the store out lets the scanner
 * subscribe to status for almost nothing and fetch the runtime on demand.
 */

export type SegmentationModelStatus =
  | { state: "idle" }
  | { state: "loading"; progressPercent: number | null }
  | { state: "ready" }
  | { state: "error"; message: string };

export const IDLE_SEGMENTATION_STATUS: SegmentationModelStatus = {
  state: "idle",
};

let modelStatus: SegmentationModelStatus = IDLE_SEGMENTATION_STATUS;
const statusListeners = new Set<() => void>();

/** Used by the segmentation runtime; the scanner only reads the status. */
export function setSegmentationModelStatus(
  next: SegmentationModelStatus,
): void {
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
  return IDLE_SEGMENTATION_STATUS;
}

export function subscribeToSegmentationModelStatus(
  listener: () => void,
): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}
