"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  deviceHeading,
  headingCorrectionDegrees,
  orientationQuaternion,
  rotateAboutVertical,
  type DeviceOrientationReading,
} from "@/lib/deviceOrientation";
import { normalizeAzimuth } from "@/lib/skyCoordinates";
import type { SkyQuaternion } from "@/lib/skyOrientation";

/**
 * Sensor lifecycle for motion view. Browser events live here; the geometry is
 * in `lib/deviceOrientation.ts`.
 *
 * The latest quaternion is written to a ref, not to state: orientation events
 * arrive at display rate and re-rendering the sky on each one would be an
 * expensive way to move a camera. React state changes only for the permission
 * status, the north reference, and the user's alignment correction.
 */

export type SkyMotionStatus =
  | "idle"
  | "requesting"
  | "active"
  | "paused"
  | "denied"
  | "unsupported"
  | "unavailable";

/** Where the sensor's north reference comes from. */
export type SkyMotionSource = "absolute" | "compass" | "relative";

export interface SkyMotion {
  status: SkyMotionStatus;
  source: SkyMotionSource;
  /** True while readings are allowed to drive the camera. */
  active: boolean;
  /** Latest sensor-derived orientation; mutated outside React. */
  targetRef: React.RefObject<SkyQuaternion | null>;
  /** User correction applied on top of the sensor heading, in degrees. */
  alignment: number;
  enable: () => Promise<void>;
  disable: () => void;
  alignNorth: () => void;
  resetAlignment: () => void;
}

type ExtendedDeviceOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
};

type OrientationConstructor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<PermissionState | "granted" | "denied">;
};

interface SensorHandlers {
  absolute: (event: DeviceOrientationEvent) => void;
  plain: (event: DeviceOrientationEvent) => void;
  visibility: () => void;
}

function readScreenAngle(): number {
  if (typeof window === "undefined") return 0;

  const angle = window.screen?.orientation?.angle;

  if (typeof angle === "number" && Number.isFinite(angle)) return angle;

  const legacy = (window as Window & { orientation?: number }).orientation;

  return typeof legacy === "number" ? legacy : 0;
}

function readCompassHeading(
  event: DeviceOrientationEvent,
): number | null {
  const heading = (event as ExtendedDeviceOrientationEvent).webkitCompassHeading;

  return typeof heading === "number" && Number.isFinite(heading)
    ? normalizeAzimuth(heading)
    : null;
}

function isNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function useSkyMotion(): SkyMotion {
  const [status, setStatus] = useState<SkyMotionStatus>("idle");
  const [source, setSource] = useState<SkyMotionSource>("relative");
  const [alignment, setAlignment] = useState(0);

  const targetRef = useRef<SkyQuaternion | null>(null);
  const readingRef = useRef<DeviceOrientationReading | null>(null);
  /** Absolute alpha already follows north, so it needs no compass correction. */
  const absoluteRef = useRef(false);
  const compassRef = useRef<number | null>(null);
  const alignmentRef = useRef(0);
  /** Compass correction from the last reading, kept for the align action. */
  const correctionRef = useRef(0);
  const lastEventRef = useRef(0);
  const handlersRef = useRef<SensorHandlers | null>(null);
  const statusRef = useRef<SkyMotionStatus>("idle");
  const mountedRef = useRef(true);

  const updateStatus = useCallback((next: SkyMotionStatus) => {
    if (statusRef.current === next) return;

    statusRef.current = next;
    setStatus(next);
  }, []);

  const recompute = useCallback(() => {
    const reading = readingRef.current;
    if (!reading) return;

    const raw = orientationQuaternion(reading);
    if (!raw) return;

    const heading = deviceHeading(reading);
    let correction = 0;

    if (
      !absoluteRef.current &&
      heading !== null &&
      compassRef.current !== null
    ) {
      correction = headingCorrectionDegrees(heading, compassRef.current);
    }

    correctionRef.current = correction;
    targetRef.current = rotateAboutVertical(
      raw,
      correction + alignmentRef.current,
    );
  }, []);

  const handleReading = useCallback(
    (event: DeviceOrientationEvent, compass: number | null) => {
      if (document.hidden) return;

      if (compass !== null) compassRef.current = compass;

      // Both are needed to build a camera; gamma is optional at gimbal lock.
      if (!isNumber(event.alpha) || !isNumber(event.beta)) return;

      readingRef.current = {
        alpha: event.alpha,
        beta: event.beta,
        gamma: event.gamma,
        screenAngle: readScreenAngle(),
      };
      lastEventRef.current = performance.now();

      if (compass !== null) {
        setSource((current) => (current === "compass" ? current : "compass"));
      } else if (event.absolute) {
        setSource((current) => (current === "absolute" ? current : "absolute"));
      }

      recompute();
      updateStatus("active");
    },
    [recompute, updateStatus],
  );

  const detach = useCallback(() => {
    const handlers = handlersRef.current;
    if (!handlers) return;

    window.removeEventListener("deviceorientationabsolute", handlers.absolute);
    window.removeEventListener("deviceorientation", handlers.plain);
    document.removeEventListener("visibilitychange", handlers.visibility);
    handlersRef.current = null;
  }, []);

  const enable = useCallback(async () => {
    // A previous attempt that found no sensor keeps its listeners; clear them
    // so "Enable motion" can genuinely retry.
    detach();

    if (
      typeof window === "undefined" ||
      !("DeviceOrientationEvent" in window)
    ) {
      updateStatus("unsupported");
      return;
    }

    updateStatus("requesting");

    const Orientation = window
      .DeviceOrientationEvent as OrientationConstructor;

    if (typeof Orientation.requestPermission === "function") {
      try {
        const permission = await Orientation.requestPermission();

        if (permission !== "granted") {
          updateStatus("denied");
          return;
        }
      } catch {
        updateStatus("denied");
        return;
      }
    }

    if (!mountedRef.current) return;

    const absolute = (event: DeviceOrientationEvent) => {
      absoluteRef.current = true;
      handleReading(event, readCompassHeading(event));
    };
    const plain = (event: DeviceOrientationEvent) => {
      const compass = readCompassHeading(event);

      // Android can deliver both events; the absolute one is authoritative
      // unless this event carries an iOS compass heading.
      if (absoluteRef.current && compass === null) return;

      handleReading(event, compass);
    };
    const visibility = () => {
      if (document.hidden) {
        updateStatus("paused");
        return;
      }

      // Readings resume on their own; the last orientation is held meanwhile.
      updateStatus(lastEventRef.current > 0 ? "active" : "requesting");
    };

    handlersRef.current = { absolute, plain, visibility };

    window.addEventListener("deviceorientationabsolute", absolute);
    window.addEventListener("deviceorientation", plain);
    document.addEventListener("visibilitychange", visibility);

    // A desktop browser can expose the constructor without a sensor. Keep the
    // listeners attached, but say so instead of showing a frozen sky.
    window.setTimeout(() => {
      if (!mountedRef.current) return;

      if (lastEventRef.current === 0) {
        updateStatus("unavailable");
      }
    }, 2500);
  }, [detach, handleReading, updateStatus]);

  const disable = useCallback(() => {
    detach();
    targetRef.current = null;
    readingRef.current = null;
    lastEventRef.current = 0;
    absoluteRef.current = false;
    compassRef.current = null;
    correctionRef.current = 0;
    alignmentRef.current = 0;
    setAlignment(0);
    updateStatus("idle");
  }, [detach, updateStatus]);

  const alignNorth = useCallback(() => {
    const reading = readingRef.current;
    if (!reading) return;

    const heading = deviceHeading(reading);
    if (heading === null) return;

    // The heading the dome is currently showing, including any compass
    // correction. Zero it so the phone's current aim becomes north.
    const effective = normalizeAzimuth(
      heading + correctionRef.current + alignmentRef.current,
    );
    const next = (((-effective + 180) % 360) + 360) % 360 - 180;

    alignmentRef.current = next;
    setAlignment(next);
    recompute();
  }, [recompute]);

  const resetAlignment = useCallback(() => {
    alignmentRef.current = 0;
    setAlignment(0);
    recompute();
  }, [recompute]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      detach();
    };
  }, [detach]);

  return {
    status,
    source,
    active: status === "active" || status === "paused",
    targetRef,
    alignment,
    enable,
    disable,
    alignNorth,
    resetAlignment,
  };
}
