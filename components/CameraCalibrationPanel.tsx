"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  CALIBRATION_CENTER_ROW_PERCENT,
  CALIBRATION_LOWER_ROW_PERCENT,
  CALIBRATION_UPPER_ROW_PERCENT,
  cameraPitchFromDeviceOrientation,
  computeCameraCalibration,
  type CameraCalibration,
} from "@/lib/cameraCalibration";

interface CameraCalibrationPanelProps {
  calibration: CameraCalibration | null;
  onChange: (calibration: CameraCalibration | null) => void;
}

type CalibrationStep = "center" | "upper" | "lower";

interface LiveReading {
  beta: number | null;
  gamma: number | null;
  cameraPitchDegrees: number | null;
}

const MAX_LEVEL_ROLL_DEGREES = 8;

const STEP_ROWS: Record<CalibrationStep, number> = {
  center: CALIBRATION_CENTER_ROW_PERCENT,
  upper: CALIBRATION_UPPER_ROW_PERCENT,
  lower: CALIBRATION_LOWER_ROW_PERCENT,
};

const STEP_NUMBER: Record<CalibrationStep, number> = {
  center: 1,
  upper: 2,
  lower: 3,
};

function stepInstruction(step: CalibrationStep): string {
  if (step === "center") {
    return "Level the phone side-to-side so the true horizon sits exactly on the middle line, then record the centre reference.";
  }

  if (step === "upper") {
    return "Tilt the phone downward until the true horizon sits exactly on the upper line (20%), then record that reference.";
  }

  return "Tilt the phone upward until the true horizon sits exactly on the lower line (80%). This final reference verifies the calibration.";
}

function formatOffset(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}°`;
}

export default function CameraCalibrationPanel({
  calibration,
  onChange,
}: CameraCalibrationPanelProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const latestReadingRef = useRef<LiveReading>({
    beta: null,
    gamma: null,
    cameraPitchDegrees: null,
  });

  const [active, setActive] = useState(false);
  const [step, setStep] = useState<CalibrationStep>("center");
  const [cameraReady, setCameraReady] = useState(false);
  const [reading, setReading] = useState<LiveReading>({
    beta: null,
    gamma: null,
    cameraPitchDegrees: null,
  });
  const [centerPitch, setCenterPitch] = useState<number | null>(null);
  const [upperPitch, setUpperPitch] = useState<number | null>(null);
  const [message, setMessage] = useState(
    "Calibrate once from a place with a clear horizon to turn skyline rows into physical altitudes.",
  );
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }, []);

  // The preview mounts when calibration starts; attach the stream after mount.
  useEffect(() => {
    if (!active) return;

    const video = videoRef.current;
    if (video && streamRef.current) {
      video.srcObject = streamRef.current;
      void video.play().catch(() => {
        setError("Could not start the camera preview. Try again.");
      });
    }
  }, [active]);

  useEffect(() => {
    if (!active) return;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const beta =
        typeof event.beta === "number" && Number.isFinite(event.beta)
          ? event.beta
          : null;
      const gamma =
        typeof event.gamma === "number" && Number.isFinite(event.gamma)
          ? event.gamma
          : null;

      const next: LiveReading = {
        beta,
        gamma,
        cameraPitchDegrees: cameraPitchFromDeviceOrientation(beta, gamma),
      };

      latestReadingRef.current = next;
      setReading(next);
    };

    window.addEventListener("deviceorientation", handleOrientation);
    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, [active]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const startCalibration = async () => {
    setError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "Camera access is unavailable. Open AstroLens using HTTPS or localhost in a supported browser.",
      );
      return;
    }

    if (
      typeof window === "undefined" ||
      !("DeviceOrientationEvent" in window)
    ) {
      setError(
        "This browser does not expose device orientation. Camera calibration needs the tilt sensor.",
      );
      return;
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
            "Motion permission was not granted. Enable it in your browser settings and try again.",
          );
          return;
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });

      streamRef.current = stream;
      setCenterPitch(null);
      setUpperPitch(null);
      setStep("center");
      setCameraReady(true);
      setActive(true);
      setMessage(stepInstruction("center"));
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
    }
  };

  const cancelCalibration = () => {
    stopCamera();
    setActive(false);
    setStep("center");
    setCenterPitch(null);
    setUpperPitch(null);
    setReading({ beta: null, gamma: null, cameraPitchDegrees: null });
    latestReadingRef.current = {
      beta: null,
      gamma: null,
      cameraPitchDegrees: null,
    };
    setError(null);
    setMessage("Calibration cancelled.");
  };

  const rollIsLevel =
    reading.gamma !== null &&
    Math.abs(reading.gamma) <= MAX_LEVEL_ROLL_DEGREES;
  const canRecord =
    cameraReady &&
    reading.cameraPitchDegrees !== null &&
    rollIsLevel;

  const recordReference = () => {
    setError(null);

    const live = latestReadingRef.current;

    if (live.cameraPitchDegrees === null) {
      setError(
        "Waiting for a device tilt reading. Hold the phone upright and try again.",
      );
      return;
    }

    if (live.gamma === null || Math.abs(live.gamma) > MAX_LEVEL_ROLL_DEGREES) {
      setError(
        "Level the phone side-to-side so the horizon can sit on the horizontal line.",
      );
      return;
    }

    if (step === "center") {
      setCenterPitch(live.cameraPitchDegrees);
      setStep("upper");
      setMessage(stepInstruction("upper"));
      return;
    }

    if (step === "upper") {
      setUpperPitch(live.cameraPitchDegrees);
      setStep("lower");
      setMessage(stepInstruction("lower"));
      return;
    }

    if (centerPitch === null || upperPitch === null) {
      setError("A previous reference is missing. Restart the calibration.");
      return;
    }

    const result = computeCameraCalibration({
      centerPitchDegrees: centerPitch,
      upperPitchDegrees: upperPitch,
      lowerPitchDegrees: live.cameraPitchDegrees,
    });

    if (!result.ok) {
      setError(result.reason);
      return;
    }

    onChange(result.calibration);
    stopCamera();
    setActive(false);
    setStep("center");
    setCenterPitch(null);
    setUpperPitch(null);
    setReading({ beta: null, gamma: null, cameraPitchDegrees: null });
    latestReadingRef.current = {
      beta: null,
      gamma: null,
      cameraPitchDegrees: null,
    };
    setMessage(
      `Calibration saved: ${result.calibration.verticalFovDegrees.toFixed(
        1,
      )}° vertical field of view. Skyline detections can now be converted to physical altitudes.`,
    );
  };

  const recordLabel =
    step === "center"
      ? "Record centre reference"
      : step === "upper"
        ? "Record upper reference"
        : "Finish with lower reference";

  return (
    <details
      className="rounded-xl border border-observatory-line p-3 sm:p-4"
      onToggle={(event) => {
        if (!event.currentTarget.open && active) cancelCalibration();
      }}
    >
      <summary className="cursor-pointer text-sm font-semibold">
        Camera calibration
        {calibration
          ? ` · ${calibration.verticalFovDegrees.toFixed(1)}° vertical FOV`
          : " · not calibrated"}
      </summary>

      <div className="mt-3 space-y-3">
        {!active && calibration && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900">
                <p className="text-xs text-gray-500">Vertical FOV</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {calibration.verticalFovDegrees.toFixed(1)}°
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900">
                <p className="text-xs text-gray-500">Pitch offset</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {formatOffset(calibration.pitchOffsetDegrees)}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900">
                <p className="text-xs text-gray-500">Reference check</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {calibration.verificationErrorDegrees === null
                    ? "Not run"
                    : `${calibration.verificationErrorDegrees.toFixed(1)}°`}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900">
                <p className="text-xs text-gray-500">Calibrated</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {calibration.calibratedAt.slice(0, 10)}
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-500">
              This calibration applies to the 16:9 capture frame on this device
              and browser. Recalibrate after changing the camera, lens, or
              capture orientation.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={startCalibration}
                className="min-h-11 rounded-lg border border-observatory-line px-4 py-2 text-sm font-medium"
              >
                Recalibrate
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setMessage(
                    "Calibration removed. Skyline detections stay image-relative until you calibrate again.",
                  );
                }}
                className="min-h-11 rounded-lg border border-observatory-line px-4 py-2 text-sm font-medium"
              >
                Remove calibration
              </button>
            </div>
          </div>
        )}

        {!active && !calibration && (
          <div className="space-y-3">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              A detected skyline row is only image-relative until the app knows
              two device-specific values: the camera&apos;s vertical field of
              view and the offset in its tilt sensor. This measures both from a
              clear, true horizon in daylight.
            </p>

            <button
              type="button"
              onClick={startCalibration}
              className="min-h-12 w-full rounded-xl bg-blue-600 px-5 py-3 text-base font-semibold text-white hover:bg-blue-700 sm:w-auto"
            >
              Calibrate with the horizon
            </button>
          </div>
        )}

        {active && (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl bg-black">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="aspect-video w-full object-cover"
                aria-label="Live camera preview for horizon calibration"
              />

              {[20, 50, 80].map((row) => {
                const isActiveRow = row === STEP_ROWS[step];
                return (
                  <div
                    key={row}
                    className={`pointer-events-none absolute left-0 right-0 border-t ${
                      isActiveRow
                        ? "border-amber-300"
                        : "border-white/40"
                    }`}
                    style={{ top: `${row}%` }}
                  >
                    <span
                      className={`absolute right-1 -translate-y-1/2 rounded px-1 text-[10px] font-semibold ${
                        isActiveRow
                          ? "bg-amber-300 text-black"
                          : "bg-black/60 text-white/80"
                      }`}
                    >
                      {row}%
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="text-sm text-gray-700 dark:text-gray-200">
              {stepInstruction(step)}
            </p>

            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900">
                <p className="text-gray-500">Camera pitch</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {reading.cameraPitchDegrees === null
                    ? "—"
                    : `${reading.cameraPitchDegrees.toFixed(1)}°`}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 p-2 dark:bg-gray-900">
                <p className="text-gray-500">Roll</p>
                <p className="mt-1 font-semibold tabular-nums">
                  {reading.gamma === null
                    ? "—"
                    : `${reading.gamma.toFixed(1)}°`}
                </p>
              </div>
              <div className="col-span-2 rounded-lg bg-gray-50 p-2 dark:bg-gray-900 sm:col-span-1">
                <p className="text-gray-500">Level</p>
                <p
                  className={`mt-1 font-semibold ${
                    rollIsLevel
                      ? "text-green-700 dark:text-green-400"
                      : "text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {reading.gamma === null
                    ? "Waiting for tilt"
                    : rollIsLevel
                      ? "Level"
                      : "Tilted"}
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-500">
              Use a clear horizon such as the sea or flat distant land. The
              horizon must be visible on all three lines; obstructions,
              buildings, and slopes invalidate the reference. Reference{" "}
              {STEP_NUMBER[step]} of 3.
            </p>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={recordReference}
                disabled={!canRecord}
                className="min-h-12 w-full rounded-xl bg-blue-600 px-5 py-3 text-base font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {recordLabel}
              </button>
              <button
                type="button"
                onClick={cancelCalibration}
                className="min-h-12 w-full rounded-xl border border-observatory-line px-4 py-3 text-sm font-medium sm:w-auto"
              >
                Cancel
              </button>
            </div>

            {!reading.cameraPitchDegrees && cameraReady && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Waiting for the tilt sensor. Keep the phone upright and give the
                sensor a moment.
              </p>
            )}
          </div>
        )}

        <p
          className="rounded-lg border border-observatory-line p-2 text-sm text-gray-600 dark:text-gray-300"
          aria-live="polite"
        >
          {message}
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-300 p-2 text-sm text-red-700 dark:border-red-900 dark:text-red-300"
          >
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
