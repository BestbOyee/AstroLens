"use client";

import { useCallback, useSyncExternalStore } from "react";

import {
  parseCameraCalibration,
  type CameraCalibration,
} from "@/lib/cameraCalibration";

export const CAMERA_CALIBRATION_STORAGE_KEY =
  "astrolens-camera-calibration";

let cachedCalibration: CameraCalibration | null = null;
let hasLoadedFromStorage = false;
const listeners = new Set<() => void>();

function readStoredCalibration(): CameraCalibration | null {
  if (typeof window === "undefined") return null;

  try {
    return parseCameraCalibration(
      window.localStorage.getItem(CAMERA_CALIBRATION_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

function getSnapshot(): CameraCalibration | null {
  if (!hasLoadedFromStorage) {
    hasLoadedFromStorage = true;
    cachedCalibration = readStoredCalibration();
  }

  return cachedCalibration;
}

function getServerSnapshot(): CameraCalibration | null {
  return null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function persistCalibration(next: CameraCalibration | null): void {
  cachedCalibration = next;
  hasLoadedFromStorage = true;

  try {
    if (next) {
      window.localStorage.setItem(
        CAMERA_CALIBRATION_STORAGE_KEY,
        JSON.stringify(next),
      );
    } else {
      window.localStorage.removeItem(CAMERA_CALIBRATION_STORAGE_KEY);
    }
  } catch {
    // Storage may be unavailable; the in-memory calibration still applies.
  }

  listeners.forEach((listener) => listener());
}

/**
 * Reads and persists this device's camera calibration. `useSyncExternalStore`
 * keeps hydration consistent: the server snapshot is "not calibrated" and the
 * client re-renders with the stored value after hydration.
 */
export function useCameraCalibration(): {
  calibration: CameraCalibration | null;
  setCalibration: (calibration: CameraCalibration | null) => void;
} {
  const calibration = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const setCalibration = useCallback(
    (next: CameraCalibration | null) => persistCalibration(next),
    [],
  );

  return { calibration, setCalibration };
}
