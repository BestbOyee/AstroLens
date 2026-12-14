"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import Link from "next/link";

import { astronomicalObjects } from "@/data/objects";
import { CONSTELLATIONS } from "@/lib/constellationLines";
import { useObservatory } from "@/context/ObservatoryContext";
import { buildConstellationLabels } from "@/lib/constellationLabels";
import type { ObservingGear } from "@/lib/equipmentGear";
import {
  describeObstructionCrossings,
  getLocalVisibilityLabel,
  type HorizonCoverage,
  type LocalHorizonAssessment,
  type ObstructionCrossings,
} from "@/lib/horizonVisibility";
import type { HorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import type { SkyTargetPath } from "@/lib/skyTargetPath";
import {
  clampViewPitch,
  compassLabel,
  interpolateViewAngles,
  normalizeAzimuth,
  shortestAzimuthDelta,
} from "@/lib/skyCoordinates";
import { focusViewOnTarget } from "@/lib/skyObjectSearch";
import { filterStarsByMagnitude } from "@/lib/starLabels";
import { buildEquatorialGrid } from "@/lib/equatorialGrid";
import { formatDistance } from "@/lib/units";
import type { ObjectCategory } from "@/lib/appSettings";
import {
  buildConstellationTargets,
  starTargetId,
} from "@/lib/skyCatalogTargets";
import type {
  SkyConstellationSegment,
  SkyStar,
  SkyTarget,
} from "@/lib/skyScene";
import { getNextPlanetaryEvent } from "@/lib/planetaryObservation";
import {
  describeAngularSize,
  getMeanSurfaceBrightness,
} from "@/lib/targetMetadata";

import SkyObjectFinder from "@/components/sky/SkyObjectFinder";
import SkyScene3D, {
  type SkyMotionCamera,
} from "@/components/sky/SkyScene3D";
import { useSkyMotion, type SkyMotion } from "@/hooks/useSkyMotion";

const MIN_FOV = 35;
const MAX_FOV = 95;
const DEFAULT_FOV = 75;
/** Rendering limit, not a catalog limit: fainter stars stay searchable. */
const MIN_LIMITING_MAGNITUDE = 3;
const MAX_LIMITING_MAGNITUDE = 6.5;
const LOOK_SENSITIVITY = 0.16;

/** Centring pans this long in degrees per millisecond, within these bounds. */
const CENTER_DURATION_MIN_MS = 280;
const CENTER_DURATION_MAX_MS = 700;
const CENTER_MS_PER_DEGREE = 5;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** One honest line about where the heading comes from and what to do about it. */
function motionNote(motion: SkyMotion): string {
  switch (motion.status) {
    case "idle":
      return "Motion view aims the dome with this phone's compass and tilt. Enabling it asks the browser for orientation permission; the sky works without it.";
    case "requesting":
      return "Waiting for the browser's motion permission…";
    case "active":
      return motion.source === "relative"
        ? "Motion tracking · relative heading (this browser reports no compass). Hold the phone north and tap Align north."
        : "Motion tracking · compass-referenced. Headings can follow magnetic north, so align north if the sky is offset.";
    case "paused":
      return "Motion tracking paused while this tab is hidden; the last orientation is held.";
    case "denied":
      return "Motion permission was denied. Drag, pinch, and the manual camera controls still work.";
    case "unavailable":
      return "No orientation readings are arriving. A phone needs HTTPS, and some desktops have no sensor; manual controls remain available.";
    case "unsupported":
      return "This browser does not expose device orientation. Manual controls remain available.";
  }
}

function clampFov(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FOV;
  return Math.max(MIN_FOV, Math.min(MAX_FOV, value));
}

function initialView(direction: string): { yaw: number; pitch: number } {
  switch (direction) {
    case "east":
      return { yaw: 90, pitch: 14 };
    case "south":
      return { yaw: 180, pitch: 14 };
    case "west":
      return { yaw: 270, pitch: 14 };
    case "zenith":
      return { yaw: 0, pitch: 89 };
    default:
      return { yaw: 0, pitch: 14 };
  }
}

function categoryForTarget(type: string): ObjectCategory | null {
  if (type === "planet" || type === "moon" || type === "sun") {
    return "planets";
  }
  if (type === "galaxy") return "galaxies";
  if (type === "nebula") return "nebulae";
  if (type === "cluster") return "clusters";

  return null;
}

function formatRightAscension(hours: number): string {
  const totalSeconds = Math.round(hours * 3600);
  const h = Math.floor(totalSeconds / 3600) % 24;
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;

  return `${h}h ${m.toString().padStart(2, "0")}m ${s
    .toString()
    .padStart(2, "0")}s`;
}

function pointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * The canvas renders on demand, so a new scene date needs an explicit frame;
 * otherwise the legend could update while the dome kept the previous sky.
 */
function SceneInvalidator({ previewTime }: { previewTime: Date }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    invalidate();
  }, [invalidate, previewTime]);

  return null;
}

/**
 * Next planetary event for the selected planet. The ephemeris search is the
 * one costly calculation in this card, so it is memoised on primitives rather
 * than re-run on every drag frame.
 */
function PlanetEventNote({
  planetId,
  previewTimeMs,
}: {
  planetId: string;
  previewTimeMs: number;
}) {
  const event = useMemo(
    () => getNextPlanetaryEvent(planetId, new Date(previewTimeMs)),
    [planetId, previewTimeMs],
  );

  if (!event) return null;

  return (
    <p className="mt-1 text-[11px] text-observatory-muted">
      Next: {event.title} ·{" "}
      {event.time.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}
    </p>
  );
}

/**
 * A camera-at-the-centre sky dome. Drag looks around, pinch or scroll changes
 * the field of view, and nothing rotates on its own.
 *
 * The scene, the reference time, and the selection come from the Sky route,
 * and astronomy is never recalculated here. This component owns only the
 * camera, the field of view, and the layer toggles.
 */
export default function SkyView3D({
  previewTime,
  stars,
  constellationSegments,
  targets,
  starTargets,
  horizonSilhouette,
  targetPath,
  pathDescription,
  selectedTargetId,
  onSelectTarget,
  onOpenPlanet,
  gear = null,
  horizonCoverage = null,
  selectedHorizon = null,
  selectedCrossings = null,
}: {
  previewTime: Date;
  stars: SkyStar[];
  constellationSegments: SkyConstellationSegment[];
  targets: SkyTarget[];
  starTargets: SkyTarget[];
  horizonSilhouette: HorizonSilhouette;
  /** Built by the route from the same position engine as the markers. */
  targetPath: SkyTargetPath | null;
  /** One-line set or obstruction time for the selected target. */
  pathDescription?: string | null;
  selectedTargetId: string | null;
  onSelectTarget: (id: string | null) => void;
  /** Opens the planet sheet on the Sky route; the 3D card cannot own it. */
  onOpenPlanet?: (id: string) => void;
  /** Active saved setup; its field is an overlay, not the camera zoom. */
  gear?: ObservingGear | null;
  /** Coverage of the stored profile, from the shared horizon sampler. */
  horizonCoverage?: HorizonCoverage | null;
  /** Selected target's local horizon, computed by the route. */
  selectedHorizon?: LocalHorizonAssessment | null;
  /** Sampled clearing times when the selected target is blocked. */
  selectedCrossings?: ObstructionCrossings | null;
}) {
  const { location, horizon, preferences, updatePreferences } =
    useObservatory();
  const planetarium = preferences.planetarium;
  const navigation = preferences.navigation;

  const motion = useSkyMotion();
  const [motionView, setMotionView] = useState<{
    yaw: number;
    pitch: number;
  } | null>(null);
  const lastMotionViewRef = useRef<{ yaw: number; pitch: number } | null>(
    null,
  );
  const viewAnimationRef = useRef<number | null>(null);

  const cancelViewAnimation = useCallback(() => {
    if (viewAnimationRef.current !== null) {
      cancelAnimationFrame(viewAnimationRef.current);
      viewAnimationRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      if (viewAnimationRef.current !== null) {
        cancelAnimationFrame(viewAnimationRef.current);
      }
    },
    [],
  );

  /** The sensor owns the camera whenever it has readings, including while paused. */
  const sensorCamera = motion.active;

  const handleMotionView = useCallback(
    (next: { yaw: number; pitch: number }) => {
      lastMotionViewRef.current = next;

      // The sensor reports ~10 times a second even when the phone is still.
      // Re-render only when the displayed whole degree changes.
      setMotionView((current) =>
        current &&
        Math.round(current.yaw) === Math.round(next.yaw) &&
        Math.round(current.pitch) === Math.round(next.pitch)
          ? current
          : next,
      );
    },
    [],
  );

  const motionCamera = useMemo<SkyMotionCamera>(
    () => ({
      target: motion.targetRef,
      active: sensorCamera,
      onView: handleMotionView,
    }),
    [motion.targetRef, sensorCamera, handleMotionView],
  );

  /**
   * Honour a motion default only where starting needs no user gesture. iOS
   * requires a tap for `requestPermission`, so there the existing Enable
   * motion button remains the explicit entry point.
   */
  const motionStartupRef = useRef(false);
  useEffect(() => {
    if (motionStartupRef.current) return;

    if (navigation.defaultMode !== "motion" || motion.status !== "idle") {
      return;
    }

    motionStartupRef.current = true;

    const Orientation = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<string>;
        })
      | undefined;

    if (typeof Orientation?.requestPermission === "function") return;

    void motion.enable();
  }, [navigation.defaultMode, motion]);

  const [fovOverride, setFovOverride] = useState<number | null>(null);
  const fov = clampFov(fovOverride ?? navigation.defaultFov);
  const limitingMagnitude = planetarium.limitingMagnitude;
  const showGrid = planetarium.showGrid;
  const showEquatorialGrid = planetarium.showEquatorialGrid;
  const showHorizon = planetarium.showHorizon;
  const showGround = planetarium.showGround;
  const showStarNames = planetarium.showStarNames;
  const showObjectLabels = planetarium.showObjectLabels;
  const showConstellationLines = planetarium.showConstellationLines;
  const showConstellationNames = planetarium.showConstellationNames;
  const showCardinals = planetarium.showCardinalDirections;
  const showZenith = planetarium.showZenith;

  // The equipment field is a separate overlay from the camera's own zoom, so
  // it has its own toggle and is never fed back into `fov`.
  const [showEquipmentField, setShowEquipmentField] = useState(false);
  const equipmentFieldDegrees = gear?.visual?.trueFieldDegrees ?? null;
  const equipmentFieldVisible = showEquipmentField && !!equipmentFieldDegrees;
  const equipmentFieldWiderThanView =
    equipmentFieldDegrees !== null && equipmentFieldDegrees > fov;

  const setPlanetarium = <K extends keyof typeof planetarium>(
    key: K,
    value: (typeof planetarium)[K],
  ) => updatePreferences("planetarium", { [key]: value });

  const surfaceRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const lastDragRef = useRef<{ x: number; y: number } | null>(null);
  const pinchRef = useRef<{ distance: number; fov: number } | null>(null);
  const dragTravelRef = useRef(0);
  const pointerCapturedRef = useRef(false);
  const fovRef = useRef(fov);

  useEffect(() => {
    fovRef.current = fov;
  }, [fov]);

  /** Constellation results centre a pattern; they never draw a marker. */
  const constellationTargets = useMemo(
    () => buildConstellationTargets({ constellations: CONSTELLATIONS, stars, horizon }),
    [stars, horizon],
  );

  const selectableTargets = useMemo(
    () => [...targets, ...starTargets, ...constellationTargets],
    [targets, starTargets, constellationTargets],
  );

  const focusedView = useMemo(() => {
    const target = selectedTargetId
      ? selectableTargets.find((entry) => entry.id === selectedTargetId)
      : undefined;

    return target ? focusViewOnTarget(target) : null;
  }, [selectedTargetId, selectableTargets]);

  /**
   * Drag state is keyed to the selection it was made under. A selection that
   * arrives from elsewhere (a deep link, the finder, another page) has no
   * matching drag state, so the camera falls back to centring that target.
   * Selecting a marker records the current angles first, which is why a tap
   * never moves the sky under the finger.
   */
  const [manualView, setManualView] = useState<{
    selection: string | null;
    angles: { yaw: number; pitch: number };
  } | null>(null);

  const defaultView = initialView(navigation.initialDirection);
  const view =
    manualView && manualView.selection === selectedTargetId
      ? manualView.angles
      : (focusedView ?? defaultView);

  /** What the HUD reports: the smoothed sensor view while motion is on. */
  const hudView = sensorCamera && motionView ? motionView : view;

  /**
   * Object visibility is a marker filter, not a catalog filter. The selected
   * target stays drawn so a search result cannot point at nothing, and the
   * finder still searches every target.
   */
  const visibleTargets = useMemo(
    () =>
      targets.filter((target) => {
        if (target.id === selectedTargetId) return true;

        const category = categoryForTarget(target.type);

        return category === null
          ? true
          : planetarium.objectVisibility[category];
      }),
    [targets, selectedTargetId, planetarium.objectVisibility],
  );

  // `blocked` also covers objects below the mathematical horizon; the legend
  // counts only real local obstructions so it matches the recommendation
  // engine's "blocked by horizon" state.
  const blockedCount = visibleTargets.filter(
    (target) => target.blocked && target.altitude > 0,
  ).length;

  /**
   * Only the render limit changes: the catalog and search keep every star. A
   * selected star is always drawn, even when it is fainter than the limit, so
   * a search result cannot point at an invisible sky.
   */
  const renderStars = useMemo(() => {
    if (!planetarium.showStars) {
      return stars.filter(
        (star) => starTargetId(star.name) === selectedTargetId,
      );
    }

    return filterStarsByMagnitude(
      stars,
      limitingMagnitude,
      (star) => starTargetId(star.name) === selectedTargetId,
    );
  }, [stars, limitingMagnitude, selectedTargetId, planetarium.showStars]);

  const equatorialSegments = useMemo(
    () =>
      planetarium.showEquatorialGrid
        ? buildEquatorialGrid(location, previewTime)
        : [],
    [planetarium.showEquatorialGrid, location, previewTime],
  );

  const selectedTarget = selectedTargetId
    ? selectableTargets.find((target) => target.id === selectedTargetId)
    : undefined;
  const selectedObject = selectedTarget
    ? astronomicalObjects.find((object) => object.id === selectedTarget.id)
    : undefined;
  const selectedMagnitude =
    selectedTarget?.magnitude ?? selectedObject?.magnitude;
  const selectedSurfaceBrightness = selectedObject
    ? getMeanSurfaceBrightness(selectedObject)
    : null;

  const selectedPlanetId =
    selectedTarget?.phaseFraction !== undefined ? selectedTarget.id : null;

  // Does the selected object fit the active eyepiece's field? Only answered
  // when both the field and the object's size are known.
  const selectedFieldFit =
    equipmentFieldDegrees !== null &&
    selectedObject?.angularWidthArcminutes !== undefined
      ? (selectedObject.angularWidthArcminutes / 60) /
          equipmentFieldDegrees <=
        0.95
      : null;

  const constellationLabels = useMemo(
    () =>
      buildConstellationLabels(
        CONSTELLATIONS,
        stars.filter((star) => star.altitude > 0),
      )
        // With all 88 IAU patterns, only the best-populated visible ones get a
        // name; the rest would cover the sky in text.
        .sort((left, right) => right.visibleStars - left.visibleStars)
        .slice(0, 12),
    [stars],
  );

  const horizonSources = new Set(
    horizonSilhouette.samples.map((sample) => sample.source),
  );

  useEffect(() => {
    const node = surfaceRef.current;
    if (!node) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      setFovOverride((current) =>
        clampFov((current ?? navigation.defaultFov) + event.deltaY * 0.05),
      );
    };

    node.addEventListener("wheel", handleWheel, { passive: false });

    return () => node.removeEventListener("wheel", handleWheel);
  }, [navigation.defaultFov]);

  const handlePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    dragTravelRef.current = 0;
    pointerCapturedRef.current = false;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) {
      lastDragRef.current = {
        x: event.clientX,
        y: event.clientY,
      };
      pinchRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const [first, second] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        distance: pointerDistance(first, second),
        fov: fovRef.current,
      };
      lastDragRef.current = null;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerCapturedRef.current = true;
    }
  };

  const handlePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!pointersRef.current.has(event.pointerId)) return;

    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size >= 2) {
      const [first, second] = Array.from(pointersRef.current.values());
      const distance = pointerDistance(first, second);

      if (pinchRef.current && distance > 0) {
        setFovOverride(
          clampFov(
            (pinchRef.current.fov * pinchRef.current.distance) / distance,
          ),
        );
      }
      return;
    }

    // Dragging must not fight the sensor; pinch still zooms and taps still
    // select, but the look direction belongs to the phone in motion mode.
    if (sensorCamera) return;

    if (!lastDragRef.current) return;

    // A centring pan must yield to the finger immediately.
    cancelViewAnimation();

    const deltaX = event.clientX - lastDragRef.current.x;
    const deltaY = event.clientY - lastDragRef.current.y;
    dragTravelRef.current += Math.hypot(deltaX, deltaY);

    // Capture only after the gesture becomes a drag. A plain tap must reach
    // the target sprites so it can open details instead of starting a look.
    if (
      dragTravelRef.current > 6 &&
      !pointerCapturedRef.current
    ) {
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerCapturedRef.current = true;
    }

    lastDragRef.current = { x: event.clientX, y: event.clientY };

    const sensitivity =
      LOOK_SENSITIVITY *
      navigation.lookSensitivity *
      (fovRef.current / DEFAULT_FOV);

    setManualView((current) => {
      const base =
        current && current.selection === selectedTargetId
          ? current.angles
          : view;

      return {
        selection: selectedTargetId,
        angles: {
          yaw: normalizeAzimuth(base.yaw + deltaX * sensitivity),
          pitch: clampViewPitch(base.pitch - deltaY * sensitivity),
        },
      };
    });
  };

  // There is deliberately no onLostPointerCapture handler: a touch pointer
  // starts with implicit capture on the canvas, and moving capture to this
  // element at the drag threshold fires lostpointercapture. Treating that as
  // a pointer-up ended every touch drag after its first move.
  /**
   * Arrow keys look around, +/− zoom, and C recentres the selected target, so
   * the dome is usable without a mouse.
   */
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 3;

    switch (event.key) {
      case "ArrowLeft":
        turnView(0 - step, 0);
        break;
      case "ArrowRight":
        turnView(step, 0);
        break;
      case "ArrowUp":
        turnView(0, step);
        break;
      case "ArrowDown":
        turnView(0, 0 - step);
        break;
      case "+":
      case "=":
        setFovOverride((current) => clampFov((current ?? fov) - 5));
        break;
      case "-":
      case "_":
        setFovOverride((current) => clampFov((current ?? fov) + 5));
        break;
      case "c":
      case "C":
        if (!selectedTargetId) return;
        focusTarget(selectedTargetId);
        break;
      default:
        return;
    }

    event.preventDefault();
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);

    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      lastDragRef.current = { ...remaining };
    } else {
      lastDragRef.current = null;
    }
  };

  /** Records an absolute look direction for the current selection. */
  const setLook = (yaw: number, pitch: number) => {
    cancelViewAnimation();
    setManualView({
      selection: selectedTargetId,
      angles: { yaw: normalizeAzimuth(yaw), pitch: clampViewPitch(pitch) },
    });
  };

  /**
   * Leaving motion keeps the sky where the phone was pointing, so switching to
   * manual controls never teleports the camera back to the old manual angles.
   */
  const leaveMotion = () => {
    if (!sensorCamera) return;

    const last = lastMotionViewRef.current;

    motion.disable();
    setMotionView(null);

    if (last) {
      setManualView({
        selection: selectedTargetId,
        angles: {
          yaw: normalizeAzimuth(last.yaw),
          pitch: clampViewPitch(last.pitch),
        },
      });
    }
  };

  const turnView = (deltaYaw: number, deltaPitch: number) => {
    if (sensorCamera) {
      const base = lastMotionViewRef.current ?? view;

      cancelViewAnimation();
      motion.disable();
      setMotionView(null);
      setManualView({
        selection: selectedTargetId,
        angles: {
          yaw: normalizeAzimuth(base.yaw + deltaYaw),
          pitch: clampViewPitch(base.pitch + deltaPitch),
        },
      });
      return;
    }

    setLook(view.yaw + deltaYaw, view.pitch + deltaPitch);
  };

  const faceNorth = () => panLook(() => ({ yaw: 0, pitch: 0 }));
  const lookUp = () => panLook((from) => ({ yaw: from.yaw, pitch: 90 }));

  const toggleMotion = async () => {
    if (sensorCamera) {
      leaveMotion();
      return;
    }

    await motion.enable();
  };

  const selectTarget = (id: string) => {
    if (dragTravelRef.current > 6) return;

    cancelViewAnimation();
    setManualView({ selection: id, angles: view });
    onSelectTarget(id);
  };

  /**
   * A star is only selectable when the marker is actually visible; a star
   * hidden by the measured silhouette stays drawn for context but cannot be
   * picked through the obstruction.
   */
  const selectStar = (name: string) => {
    if (dragTravelRef.current > 6) return;

    const target = starTargets.find((entry) => entry.name === name);
    if (!target || target.blocked) return;

    cancelViewAnimation();
    setManualView({ selection: target.id, angles: view });
    onSelectTarget(target.id);
  };

  /**
   * Pans to a new look direction along the shortest arc. The first state
   * update pins the current angles to the new selection so the selected
   * target's focus view cannot snap the camera before the first frame.
   */
  const animateView = (
    selection: string | null,
    from: { yaw: number; pitch: number },
    to: { yaw: number; pitch: number },
  ) => {
    cancelViewAnimation();

    const destination = {
      yaw: normalizeAzimuth(to.yaw),
      pitch: clampViewPitch(to.pitch),
    };
    const reducedMotion =
      preferences.accessibility.reducedMotion ||
      (typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ===
          true);
    const distance = Math.hypot(
      shortestAzimuthDelta(from.yaw, destination.yaw),
      destination.pitch - from.pitch,
    );

    setManualView({ selection, angles: from });

    if (reducedMotion || distance < 0.75) {
      setManualView({ selection, angles: destination });
      return;
    }

    const duration = Math.min(
      CENTER_DURATION_MAX_MS,
      Math.max(CENTER_DURATION_MIN_MS, distance * CENTER_MS_PER_DEGREE),
    );
    const startedAt = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const angles = interpolateViewAngles(
        from,
        destination,
        easeInOutCubic(progress),
      );

      setManualView({
        selection,
        angles: { yaw: angles.yaw, pitch: clampViewPitch(angles.pitch) },
      });

      viewAnimationRef.current =
        progress < 1 ? requestAnimationFrame(step) : null;
    };

    viewAnimationRef.current = requestAnimationFrame(step);
  };

  /** Points the dome at an object, star, or constellation result. */
  const focusTarget = (id: string) => {
    const target = selectableTargets.find((entry) => entry.id === id);
    if (!target) return;

    const from = sensorCamera ? (lastMotionViewRef.current ?? view) : view;

    leaveMotion();
    onSelectTarget(id);

    if (!navigation.autoRecenter) {
      setManualView({ selection: id, angles: from });
      return;
    }

    animateView(id, from, focusViewOnTarget(target));
  };

  /**
   * Pans to a look direction without changing the selection, so a reset keeps
   * the open details card and the selected ring.
   */
  const panLook = (resolve: (from: { yaw: number; pitch: number }) => {
    yaw: number;
    pitch: number;
  }) => {
    const from = sensorCamera ? (lastMotionViewRef.current ?? view) : view;

    leaveMotion();
    animateView(selectedTargetId, from, resolve(from));
  };

  const clearSelection = () => {
    cancelViewAnimation();
    setManualView({ selection: null, angles: view });
    onSelectTarget(null);
  };

  return (
    <section className="space-y-3">
      <div
        ref={surfaceRef}
        role="application"
        aria-label="Interactive 3D planetarium of the complete celestial sphere, with a magnitude-limited star field, IAU constellation lines, catalog objects above and below the horizon (dimmed below it, with an optional ground veil), and a measured horizon silhouette. Objects clear of your measured horizon are marked in green; blocked objects are marked in muted red. Marker symbols distinguish object types. Tap a catalog object or star to show its details over the dome. Every catalog star can also be found below the dome by name, Bayer or Flamsteed designation, HIP number, or constellation. Drag to look around, or pinch or scroll to zoom; arrow keys look and C recentres a selected target. Motion view instead aims the dome with the phone's compass and tilt. Layer toggles, a star magnitude limit, an object finder, and camera controls are below the dome; the time preview is below them and applies to the whole sky."
        className="relative h-[min(64dvh,44rem)] min-h-80 w-full touch-none select-none overflow-hidden rounded-xl border border-observatory-line/80 bg-observatory-950 text-observatory-text max-[359px]:h-80 sm:h-[min(70dvh,44rem)]"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <Canvas
          // Sensor mode needs a continuous loop; manual mode still renders
          // only when the camera or the scene actually changes.
          frameloop={motion.status === "active" ? "always" : "demand"}
          dpr={[1, 2]}
          gl={{
            antialias: true,
            powerPreference: "high-performance",
          }}
          camera={{
            fov,
            near: 0.1,
            far: 500,
            position: [0, 0, 0],
          }}
          onCreated={({ gl }) => {
            gl.setClearColor("#080d19");
          }}
        >
          <SceneInvalidator previewTime={previewTime} />

          <SkyScene3D
            yaw={view.yaw}
            pitch={view.pitch}
            fov={fov}
            motion={motionCamera}
            stars={renderStars}
            constellationSegments={constellationSegments}
            targets={visibleTargets}
            horizonSilhouette={horizonSilhouette}
            targetPath={targetPath}
            constellationLabels={constellationLabels}
            showGrid={showGrid}
            showEquatorialGrid={showEquatorialGrid}
            equatorialSegments={equatorialSegments}
            showHorizon={showHorizon}
            showGround={showGround}
            showStarNames={showStarNames}
            showObjectLabels={showObjectLabels}
            showConstellationLines={showConstellationLines}
            showConstellationNames={showConstellationNames}
            showCardinals={showCardinals}
            showZenith={showZenith}
            equipmentFieldDegrees={
              equipmentFieldVisible ? equipmentFieldDegrees : null
            }
            starBrightnessScale={planetarium.starBrightness}
            starSizeScale={planetarium.starSize}
            starColor={planetarium.starColor}
            highContrastLabels={
              preferences.accessibility.labelContrast === "high"
            }
            motionSmoothing={navigation.smoothing}
            selectedTargetId={selectedTargetId}
            selectedStarName={
              selectedTarget?.type === "star" ? selectedTarget.name : null
            }
            onSelectTarget={selectTarget}
            onSelectStar={selectStar}
          />
        </Canvas>

        {selectedTarget && (
          <div
            role="region"
            aria-live="polite"
            aria-label={`${selectedTarget.name} details`}
            onPointerDown={(event) => event.stopPropagation()}
            className="absolute inset-x-2 bottom-2 z-10 rounded-lg border border-observatory-line bg-observatory-950/95 p-3 text-observatory-text shadow-xl backdrop-blur-sm sm:bottom-3 sm:left-3 sm:right-auto sm:w-80"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-observatory-muted">
                  {selectedTarget.type}
                  {selectedMagnitude !== undefined &&
                    ` · V ${selectedMagnitude.toFixed(1)}`}
                  {selectedTarget.phaseName && ` · ${selectedTarget.phaseName}`}
                </p>
                <h2 className="mt-0.5 truncate text-base font-semibold">
                  {selectedTarget.name}
                </h2>
                {selectedTarget.subtitle && (
                  <p className="mt-0.5 truncate text-[11px] text-observatory-muted">
                    {selectedTarget.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Close object details"
                className="-mr-1 -mt-1 flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md text-xl text-observatory-muted hover:bg-observatory-900 hover:text-observatory-text"
              >
                ×
              </button>
            </div>

            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div>
                <dt className="text-observatory-muted">Altitude</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {selectedTarget.altitude.toFixed(1)}°
                </dd>
              </div>
              <div>
                <dt className="text-observatory-muted">Azimuth</dt>
                <dd className="mt-0.5 font-medium tabular-nums">
                  {selectedTarget.azimuth.toFixed(1)}°
                </dd>
              </div>
              <div>
                <dt className="text-observatory-muted">Status</dt>
                <dd
                  className={`mt-0.5 font-medium ${
                    selectedTarget.blocked
                      ? "text-observatory-blocked"
                      : "text-observatory-clear"
                  }`}
                >
                  {selectedTarget.blocked ? "Blocked" : "Clear"}
                </dd>
              </div>
            </dl>

            {selectedTarget.star && (
              <details className="mt-2 rounded-md border border-observatory-line/60 px-2 py-1">
                <summary className="flex min-h-9 cursor-pointer list-none items-center text-[11px] font-medium text-observatory-muted [&::-webkit-details-marker]:hidden">
                  Catalog data
                </summary>
                <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5 pb-1 text-[11px]">
                  {selectedTarget.star.bayer && (
                    <div>
                      <dt className="text-observatory-muted">Bayer</dt>
                      <dd className="font-medium">{selectedTarget.star.bayer}</dd>
                    </div>
                  )}
                  {selectedTarget.star.flamsteed && (
                    <div>
                      <dt className="text-observatory-muted">Flamsteed</dt>
                      <dd className="font-medium">
                        {selectedTarget.star.flamsteed}
                      </dd>
                    </div>
                  )}
                  {selectedTarget.star.constellationName && (
                    <div>
                      <dt className="text-observatory-muted">Constellation</dt>
                      <dd className="font-medium">
                        {selectedTarget.star.constellationName}
                      </dd>
                    </div>
                  )}
                  {selectedTarget.star.hip && (
                    <div>
                      <dt className="text-observatory-muted">HIP</dt>
                      <dd className="font-medium tabular-nums">
                        {selectedTarget.star.hip}
                      </dd>
                    </div>
                  )}
                  {selectedTarget.star.spectralType && (
                    <div>
                      <dt className="text-observatory-muted">Spectral</dt>
                      <dd className="font-medium">
                        {selectedTarget.star.spectralType}
                      </dd>
                    </div>
                  )}
                  {selectedTarget.star.distancePc !== undefined && (
                    <div>
                      <dt className="text-observatory-muted">Distance</dt>
                      <dd className="font-medium tabular-nums">
                        {formatDistance(
                          selectedTarget.star.distancePc,
                          preferences.units.distance,
                        )}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-observatory-muted">RA (J2000)</dt>
                    <dd className="font-medium tabular-nums">
                      {formatRightAscension(
                        selectedTarget.star.rightAscension,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-observatory-muted">Dec (J2000)</dt>
                    <dd className="font-medium tabular-nums">
                      {selectedTarget.star.declination.toFixed(2)}°
                    </dd>
                  </div>
                </dl>
                <p className="pb-1 text-[10px] leading-4 text-observatory-muted">
                  Catalog values from the merged IAU-name and HYG catalogs;
                  the dome applies proper motion and precession to the
                  displayed position.
                </p>
              </details>
            )}

            {selectedHorizon && (
              <p className="mt-2 text-[11px] leading-4 text-observatory-muted">
                <span
                  className={`font-medium ${
                    selectedHorizon.state === "clear"
                      ? "text-observatory-clear"
                      : selectedHorizon.state === "marginal"
                        ? "text-amber-300"
                        : "text-observatory-blocked"
                  }`}
                >
                  {getLocalVisibilityLabel(selectedHorizon.state)}
                </span>
                {" · "}
                {selectedHorizon.summary}
              </p>
            )}

            {pathDescription && (
              <p className="mt-2 text-[11px] leading-4 text-observatory-muted">
                {pathDescription}
              </p>
            )}

            {selectedCrossings && (
              <p className="mt-1 text-[11px] leading-4 text-observatory-muted">
                {describeObstructionCrossings(selectedCrossings, previewTime)}
              </p>
            )}

            {selectedTarget.phaseFraction !== undefined && (
              <>
                <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-observatory-line/60 pt-2 text-xs">
                  <div>
                    <dt className="text-observatory-muted">Illuminated</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {(selectedTarget.phaseFraction * 100).toFixed(0)}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-observatory-muted">Angular size</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {selectedTarget.angularDiameterArcsec?.toFixed(1)}″
                    </dd>
                  </div>
                </dl>

                {selectedTarget.type === "planet" && (
                  <PlanetEventNote
                    planetId={selectedTarget.id}
                    previewTimeMs={previewTime.getTime()}
                  />
                )}

                <p className="mt-1 text-[10px] leading-4 text-observatory-muted">
                  Disc size is exaggerated so the phase is visible on the whole
                  sky; the illuminated fraction is current.
                </p>
              </>
            )}

            {selectedObject?.description && (
              <p className="mt-2 line-clamp-2 text-xs leading-5 text-observatory-muted max-[359px]:hidden">
                {selectedObject.description}
              </p>
            )}

            {selectedTarget.type === "star" &&
              selectedTarget.magnitude !== undefined &&
              selectedTarget.magnitude > limitingMagnitude && (
                <p className="mt-2 text-[10px] leading-4 text-observatory-muted">
                  Fainter than your V ≤ {limitingMagnitude.toFixed(1)} star
                  limit; it is drawn because it is selected.
                </p>
              )}

            {selectedObject && selectedObject.rightAscension !== undefined && (
              <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-observatory-line/60 pt-2 text-[11px]">
                {selectedObject.constellation && (
                  <div>
                    <dt className="text-observatory-muted">Constellation</dt>
                    <dd className="mt-0.5 font-medium">
                      {selectedObject.constellation}
                    </dd>
                  </div>
                )}
                {selectedObject.angularWidthArcminutes !== undefined && (
                  <div>
                    <dt className="text-observatory-muted">Angular size</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {describeAngularSize(
                        selectedObject,
                        preferences.units.angularSize,
                      ) ?? "—"}
                    </dd>
                  </div>
                )}
                {selectedSurfaceBrightness !== null && (
                  <div>
                    <dt className="text-observatory-muted">Mean SB</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {selectedSurfaceBrightness.toFixed(1)} mag/arcsec²
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {selectedObject && gear?.visual && (
              <div className="mt-2 rounded-md border border-observatory-line/70 bg-observatory-900/60 p-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-observatory-muted">
                  With {gear.configurationName}
                </p>
                <dl className="mt-1 grid grid-cols-3 gap-1.5 text-[11px]">
                  <div>
                    <dt className="text-observatory-muted">Mag.</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {gear.visual.magnification !== null
                        ? `${gear.visual.magnification.toFixed(0)}×`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-observatory-muted">Field</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {gear.visual.trueFieldDegrees !== null
                        ? `${gear.visual.trueFieldDegrees.toFixed(2)}°`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-observatory-muted">Exit pupil</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {gear.visual.exitPupilMm !== null
                        ? `${gear.visual.exitPupilMm.toFixed(1)} mm`
                        : "—"}
                    </dd>
                  </div>
                </dl>
                {selectedFieldFit !== null && (
                  <p
                    className={`mt-1 text-[10px] leading-4 ${selectedFieldFit ? "text-observatory-muted" : "text-amber-300"}`}
                  >
                    {selectedFieldFit
                      ? "The object fits in this field."
                      : "The object is larger than this field; a lower-power eyepiece would show all of it."}
                  </p>
                )}
                <p className="mt-1 text-[10px] leading-4 text-observatory-muted">
                  Field is approximate and comes from the eyepiece specifications;
                  it is not the dome zoom.
                </p>
              </div>
            )}

            {selectedTarget.score !== undefined && (
              <p className="mt-2 text-[10px] leading-4 text-observatory-muted">
                Observing index {selectedTarget.score.toFixed(0)}/100 — a
                comparison with other targets, not a probability of seeing it.
              </p>
            )}

            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-[11px] text-observatory-muted">
                {selectedTarget.altitude < 0
                  ? "Below the horizon at this time"
                  : selectedTarget.blocked
                    ? "Hidden by your measured horizon"
                    : "Above your measured horizon"}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => focusTarget(selectedTarget.id)}
                  className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-2.5 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
                >
                  Center
                </button>
                {selectedTarget.type === "planet" && onOpenPlanet && (
                  <button
                    type="button"
                    onClick={() => onOpenPlanet(selectedTarget.id)}
                    className="inline-flex min-h-11 items-center text-xs font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
                  >
                    Planetary view
                  </button>
                )}
                {selectedObject && !selectedPlanetId && (
                  <Link
                    href={`/objects/${selectedObject.id}`}
                    className="inline-flex min-h-11 items-center text-xs font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
                  >
                    Full details
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 p-3">
          <div className="inline-block rounded-lg border border-observatory-line/80 bg-observatory-950/90 px-2.5 py-2 backdrop-blur-sm sm:px-3">
            <div className="flex items-center gap-2">
              <span className="h-px w-4 bg-observatory-gold/80" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-observatory-gold">
                Sky dome
              </p>
            </div>
            <p className="mt-0.5 text-lg font-semibold tabular-nums sm:mt-1 sm:text-xl">
              {Math.abs(hudView.pitch) >= 89.5 ? (
                <span className="text-observatory-gold">
                  {hudView.pitch > 0 ? "Zenith" : "Nadir"}
                </span>
              ) : (
                <>
                  {Math.round(hudView.yaw)}°{" "}
                  <span className="text-observatory-gold">
                    {compassLabel(hudView.yaw)}
                  </span>
                </>
              )}
            </p>
            <p className="text-[10px] text-observatory-muted sm:text-[11px]">
              {Math.abs(hudView.pitch) >= 89.5
                ? "Pitch ±90°"
                : `Pitch ${Math.round(hudView.pitch)}°`}{" "}
              · FOV {Math.round(fov)}° ·{" "}
              <span className={sensorCamera ? "text-observatory-gold" : ""}>
                {sensorCamera ? "motion" : "manual"}
              </span>
            </p>
            {equipmentFieldVisible && equipmentFieldDegrees !== null && (
              <p className="mt-1 max-w-56 text-[10px] leading-4 text-observatory-muted">
                <span className="text-observatory-gold">
                  Eyepiece field {equipmentFieldDegrees.toFixed(2)}°
                </span>
                {gear?.visual?.magnification
                  ? ` · ${gear.visual.magnification.toFixed(0)}×`
                  : ""}
                {equipmentFieldWiderThanView
                  ? " · wider than this view; zoom out to see the whole circle"
                  : ""}
              </p>
            )}
          </div>
        </div>

      </div>

      <div className="flex flex-wrap items-start justify-between gap-2">
        <details
          className="rounded-lg border border-observatory-line/70 bg-observatory-900/40 px-3"
        >
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-observatory-muted [&::-webkit-details-marker]:hidden">
            Layers &amp; labels
          </summary>
          <div
            role="group"
            aria-label="Sky layers"
            className="flex flex-wrap items-center gap-1.5 pb-2"
          >
          <button
            type="button"
            onClick={() => setPlanetarium("showGrid", !showGrid)}
            aria-pressed={showGrid}
            title="Toggle a 30° altitude and azimuth grid"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showGrid
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Grid
          </button>
          <button
            type="button"
            onClick={() => setPlanetarium("showHorizon", !showHorizon)}
            aria-pressed={showHorizon}
            title="Show or hide your measured horizon silhouette"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showHorizon
                ? "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
                : "border-observatory-line/60 bg-observatory-950 text-observatory-muted/70 hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Horizon
          </button>
          <button
            type="button"
            onClick={() => setPlanetarium("showGround", !showGround)}
            aria-pressed={showGround}
            title="Show the translucent ground over the lower hemisphere, or reveal the full sphere below the horizon"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showGround
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Ground
          </button>
          <button
            type="button"
            onClick={() =>
              setPlanetarium(
                "showConstellationLines",
                !showConstellationLines,
              )
            }
            aria-pressed={showConstellationLines}
            title="Toggle IAU constellation lines"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showConstellationLines
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Lines
          </button>
          <button
            type="button"
            onClick={() =>
              setPlanetarium("showEquatorialGrid", !showEquatorialGrid)
            }
            aria-pressed={showEquatorialGrid}
            title="Toggle the right ascension and declination grid"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showEquatorialGrid
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Eq. grid
          </button>
          {equipmentFieldDegrees !== null && (
            <button
              type="button"
              onClick={() => setShowEquipmentField((current) => !current)}
              aria-pressed={equipmentFieldVisible}
              title="Draw the active eyepiece's true field around the view centre. This is the equipment field, not the dome zoom."
              className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
                equipmentFieldVisible
                  ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                  : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
              }`}
            >
              Field
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setPlanetarium("showObjectLabels", !showObjectLabels)
            }
            aria-pressed={showObjectLabels}
            title="Toggle catalog object names over the dome"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showObjectLabels
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Objects
          </button>
          <button
            type="button"
            onClick={() => setPlanetarium("showStarNames", !showStarNames)}
            aria-pressed={showStarNames}
            title="Toggle names for stars of magnitude 1.5 or brighter"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showStarNames
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Names
          </button>
          <button
            type="button"
            onClick={() =>
              setPlanetarium(
                "showConstellationNames",
                !showConstellationNames,
              )
            }
            aria-pressed={showConstellationNames}
            title="Toggle constellation names"
            className={`min-h-11 rounded-md border px-2.5 py-2 text-[11px] font-medium ${
              showConstellationNames
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            Const.
          </button>
          </div>
          <label className="flex min-h-11 items-center gap-2 pb-2 text-[11px] text-observatory-muted">
            <span className="font-semibold uppercase tracking-[0.16em]">
              Star limit
            </span>
            <input
              type="range"
              min={MIN_LIMITING_MAGNITUDE}
              max={MAX_LIMITING_MAGNITUDE}
              step={0.5}
              value={limitingMagnitude}
              onChange={(event) =>
                setPlanetarium(
                  "limitingMagnitude",
                  Number(event.target.value),
                )
              }
              aria-label="Limiting magnitude for rendered stars"
              className="h-11 w-28 accent-[#d8b56f]"
            />
            <span className="tabular-nums text-observatory-text">
              V ≤ {limitingMagnitude.toFixed(1)}
            </span>
          </label>
        </details>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={toggleMotion}
            aria-pressed={sensorCamera}
            title="Aim the dome with this phone's compass and tilt, or return to dragging"
            className={`min-h-11 rounded-md border px-3 py-2 text-xs font-medium ${
              sensorCamera
                ? "border-observatory-gold/55 bg-observatory-gold/10 text-observatory-gold"
                : "border-observatory-line bg-observatory-900 text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
            }`}
          >
            {sensorCamera ? "Stop motion" : "Enable motion"}
          </button>
          <button
            type="button"
            onClick={faceNorth}
            className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-3 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            Face north
          </button>
          <button
            type="button"
            onClick={lookUp}
            className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-3 py-2 text-xs font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
          >
            Zenith
          </button>
        </div>
      </div>

      <SkyObjectFinder targets={selectableTargets} onFocus={focusTarget} />

      <p className="text-[11px] text-observatory-muted">
        {sensorCamera
          ? "Turn and tilt the phone to look · pinch to zoom · Stop motion returns to dragging"
          : "Drag to look · pinch or scroll to zoom · arrow keys look · C recentres the selected target"}
      </p>

      <div className="space-y-1.5 text-[11px] text-observatory-muted">
        <p aria-live="polite">{motionNote(motion)}</p>
        {sensorCamera && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={motion.alignNorth}
              className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-3 py-2 text-[11px] font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
              title="Point the phone north, then tap to make the sky's current heading north"
            >
              Align north
            </button>
            {motion.alignment !== 0 && (
              <button
                type="button"
                onClick={motion.resetAlignment}
                className="min-h-11 rounded-md border border-observatory-line bg-observatory-900 px-3 py-2 text-[11px] font-medium text-observatory-muted hover:border-observatory-accent/60 hover:text-observatory-text"
              >
                Reset alignment ({Math.round(motion.alignment)}°)
              </button>
            )}
            {(motion.source === "relative" || motion.alignment !== 0) && (
              <span>
                {motion.alignment === 0
                  ? "Hold the phone north and align before trusting the heading."
                  : "Sky shifted by your alignment correction."}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1.5 text-xs text-observatory-muted">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p>
            Same refracted sky model as the rest of AstroLens, evaluated at the
            preview time.
          </p>
          <p className="tabular-nums">
            {location.latitude.toFixed(2)}°,{" "}
            {location.longitude.toFixed(2)}° · {renderStars.length} of{" "}
            {stars.length} stars drawn · {constellationSegments.length}{" "}
            segments · {targets.length} objects
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-observatory-clear" />
            Clear of your measured horizon
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-observatory-blocked" />
            Blocked by your measured horizon
            {blockedCount > 0 ? ` (${blockedCount})` : ""}
          </span>
          {targetPath && (
            <span className="flex items-center gap-1.5">
              <span className="h-px w-4 border-t border-dashed border-[#d8b56f]" />
              Selected target&apos;s next {targetPath.hours} h
            </span>
          )}
          <span>Marker shape identifies object type; tap a marker or star for details</span>
        </div>

        {horizonCoverage && horizonCoverage.level !== "surveyed" && (
          <p>{horizonCoverage.summary}</p>
        )}

        {horizon.points.length === 0 ? (
          <p>
            No measured horizon saved; the skyline is open.{" "}
            <Link
              href="/settings#horizon"
              className="font-medium text-observatory-gold underline underline-offset-2 hover:text-[#ecd39d]"
            >
              Measure your horizon
            </Link>
            .
          </p>
        ) : !horizonSilhouette.hasSilhouette ? (
          <p>
            The saved horizon is flat at 0°; there is no obstruction
            silhouette to draw.
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {horizonSources.has("measured") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#8ecae6]" />
                Measured direction
              </span>
            )}
            {horizonSources.has("interpolated") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#6f9fc4]" />
                Interpolated
              </span>
            )}
            {horizonSources.has("bounded") && (
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#a99ac9]" />
                Wide-gap bound
              </span>
            )}
            {horizonSources.has("constant") && (
              <span>One measurement applied all around</span>
            )}
            {horizonSilhouette.uncertaintyMarkers.length > 0 && (
              <span>± caps mark recorded uncertainty</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}