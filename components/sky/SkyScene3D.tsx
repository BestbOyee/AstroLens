"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

import {
  LabelCollisionFrame,
  LabelCollisionProvider,
  useLabelCollision,
} from "@/components/sky/LabelCollision";
import type { ConstellationLabel } from "@/lib/constellationLabels";
import {
  LABEL_PRIORITY,
  PINNED_LABEL_PRIORITY,
} from "@/lib/labelCollision";
import type { EquatorialGridSegment } from "@/lib/equatorialGrid";
import { buildSkyGrid } from "@/lib/skyGrid";
import {
  LABEL_SCREEN_PX,
  spriteWorldHeight,
  starBrightness,
  starSizePx,
} from "@/lib/skyLabelMetrics";
import {
  labelMagnitudeLimitForFov,
  selectLabeledStars,
} from "@/lib/starLabels";
import { starColorFromColorIndex } from "@/lib/starColor";
import { horizonToVector } from "@/lib/skyCoordinates";
import {
  quaternionToView,
  smoothQuaternion,
  yawPitchQuaternion,
  type SkyQuaternion,
} from "@/lib/skyOrientation";
import type { SkyConstellationSegment, SkyStar, SkyTarget } from "@/lib/skyScene";
import {
  buildMarkerAtlasPlan,
  hasPhaseDisc,
  MARKER_CELL_PIXELS,
  markerAtlasSignature,
  type MarkerAtlasPlan,
  type MarkerSymbol,
} from "@/lib/targetMarkerAtlas";
import {
  labelAtlasSignature,
  planLabelAtlas,
  type LabelAtlasPlan,
} from "@/lib/targetLabelAtlas";
import { buildPhasePath } from "@/lib/planetaryObservation";
import type { HorizonSilhouette } from "@/lib/skyHorizonSilhouette";
import type { SkyTargetPath } from "@/lib/skyTargetPath";
import { HORIZON_SOURCE_COLORS } from "@/components/sky/horizonSources";

export const SKY_DOME_RADIUS = 100;

const STAR_RADIUS = SKY_DOME_RADIUS * 0.96;
const CONSTELLATION_RADIUS = SKY_DOME_RADIUS * 0.955;
const STAR_LABEL_RADIUS = SKY_DOME_RADIUS * 0.95;
const TARGET_RADIUS = SKY_DOME_RADIUS * 0.965;
const TARGET_LABEL_RADIUS = SKY_DOME_RADIUS * 0.94;
const TARGET_PATH_RADIUS = SKY_DOME_RADIUS * 0.96;
const HORIZON_SILHOUETTE_RADIUS = SKY_DOME_RADIUS * 0.99;
const HORIZON_EDGE_RADIUS = SKY_DOME_RADIUS * 0.991;
const SKY_GRID_RADIUS = SKY_DOME_RADIUS * 0.999;

const TARGET_CLEAR_COLOR = "#94c9a8";
const TARGET_BLOCKED_COLOR = "#cf9b9b";
const REFERENCE_FOV = 75;
/** Half of a 44 px touch target, expressed in screen pixels. */
const STAR_HIT_RADIUS_PX = 22;
/** Hidden labels must not keep an invisible tap target. */
const skipLabelRaycast = () => {};

/** Keeps point symbols and labels a stable screen size as the FOV changes. */
function fovScale(fov: number): number {
  return (
    Math.tan((fov * Math.PI) / 360) /
    Math.tan((REFERENCE_FOV * Math.PI) / 360)
  );
}

const CARDINALS = [
  { azimuth: 0, label: "N", color: "#d8b56f" },
  { azimuth: 90, label: "E", color: "#9fb1c5" },
  { azimuth: 180, label: "S", color: "#9fb1c5" },
  { azimuth: 270, label: "W", color: "#9fb1c5" },
];

interface CameraOrientationProps {
  yaw: number;
  pitch: number;
  fov: number;
  motion?: SkyMotionCamera;
  /** Exponential time constant for sensor smoothing, in seconds. */
  motionSmoothing?: number;
}

/** Sensor state handed to the camera; the quaternion is mutated outside React. */
export interface SkyMotionCamera {
  target: RefObject<SkyQuaternion | null>;
  active: boolean;
  /** Smoothing readout, called a few times a second rather than per frame. */
  onView?: (view: { yaw: number; pitch: number }) => void;
}

interface SkyScene3DProps extends CameraOrientationProps {
  stars: SkyStar[];
  constellationSegments: SkyConstellationSegment[];
  targets: SkyTarget[];
  horizonSilhouette: HorizonSilhouette;
  targetPath: SkyTargetPath | null;
  constellationLabels: ConstellationLabel[];
  showGrid: boolean;
  showEquatorialGrid: boolean;
  equatorialSegments: EquatorialGridSegment[];
  showHorizon: boolean;
  showStarNames: boolean;
  showObjectLabels: boolean;
  showConstellationLines: boolean;
  showConstellationNames: boolean;
  showGround: boolean;
  showCardinals: boolean;
  showZenith: boolean;
  /**
   * Angular diameter of the active eyepiece field, or null to hide the ring.
   * The ring is a visual aid for the equipment's field, not the camera zoom.
   */
  equipmentFieldDegrees?: number | null;
  starBrightnessScale: number;
  starSizeScale: number;
  starColor: boolean;
  highContrastLabels: boolean;
  motionSmoothing?: number;
  selectedTargetId: string | null;
  /** Selected catalog star, always labelled even below the label limit. */
  selectedStarName?: string | null;
  onSelectTarget: (id: string) => void;
  onSelectStar: (name: string) => void;
}

function createDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;

  const context = canvas.getContext("2d")!;
  const gradient = context.createLinearGradient(0, 0, 0, 256);

  gradient.addColorStop(0, "#050912");
  gradient.addColorStop(0.36, "#07101d");
  gradient.addColorStop(0.48, "#0b1929");
  gradient.addColorStop(0.5, "#14283a");
  gradient.addColorStop(0.505, "#09131e");
  gradient.addColorStop(0.56, "#050a12");
  gradient.addColorStop(1, "#030609");

  context.fillStyle = gradient;
  context.fillRect(0, 0, 4, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

function SkyDome() {
  const texture = useMemo(() => createDomeTexture(), []);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh renderOrder={-1}>
      <sphereGeometry args={[SKY_DOME_RADIUS, 48, 32]} />
      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * A translucent floor over the lower hemisphere. It is not terrain: it is a
 * visual cue that the observer's ground lies below altitude 0, so sub-horizon
 * stars read as below the ground instead of floating in open sky. It is
 * deliberately translucent so the nadir and the lower half stay explorable.
 */
function GroundVeil() {
  return (
    <mesh renderOrder={2}>
      <sphereGeometry
        args={[
          SKY_DOME_RADIUS * 0.993,
          48,
          12,
          0,
          Math.PI * 2,
          Math.PI / 2,
          Math.PI / 2,
        ]}
      />
      <meshBasicMaterial
        color="#04080f"
        side={THREE.BackSide}
        transparent
        opacity={0.5}
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

const gridLabelTextures = new Map<string, LabelTexture>();

function getGridLabelTexture(text: string): LabelTexture {
  const cached = gridLabelTextures.get(text);
  if (cached) return cached;

  const label = createTextLabel(text, {
    color: "#a9bccd",
    fontPx: 34,
    weight: 500,
  });

  gridLabelTextures.set(text, label);

  return label;
}

function SkyGrid({ fov }: { fov: number }) {
  const positions = useMemo(() => {
    const segments = buildSkyGrid();
    const points = new Float32Array(segments.length * 6);

    segments.forEach((segment, index) => {
      const from = horizonToVector(
        segment.from.altitude,
        segment.from.azimuth,
        SKY_GRID_RADIUS,
      );
      const to = horizonToVector(
        segment.to.altitude,
        segment.to.azimuth,
        SKY_GRID_RADIUS,
      );
      const offset = index * 6;

      points[offset] = from.x;
      points[offset + 1] = from.y;
      points[offset + 2] = from.z;
      points[offset + 3] = to.x;
      points[offset + 4] = to.y;
      points[offset + 5] = to.z;
    });

    return points;
  }, []);

  const labels = useMemo(
    () =>
      [30, 60].flatMap((altitude) =>
        [0, 180].map((azimuth) => ({
          key: `${altitude}-${azimuth}`,
          text: `${altitude}°`,
          position: horizonToVector(
            altitude,
            azimuth,
            SKY_DOME_RADIUS * 0.925,
          ),
        })),
      ),
    [],
  );
  const viewportHeight = useThree((state) => state.size.height);
  const labelHeight = spriteWorldHeight({
    screenPx: LABEL_SCREEN_PX.grid,
    radius: SKY_DOME_RADIUS * 0.925,
    fovDegrees: fov,
    viewportHeight,
  });

  return (
    <group>
      <lineSegments renderOrder={0}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color="#7f98b2"
          transparent
          opacity={0.16}
          depthTest={false}
          depthWrite={false}
        />
      </lineSegments>

      {labels.map((gridLabel) => {
        const label = getGridLabelTexture(gridLabel.text);

        return (
          <sprite
            key={gridLabel.key}
            position={[
              gridLabel.position.x,
              gridLabel.position.y,
              gridLabel.position.z,
            ]}
            scale={[labelHeight * label.aspect, labelHeight, 1]}
            renderOrder={1}
          >
            <spriteMaterial
              map={label.texture}
              transparent
              opacity={0.55}
              depthTest={false}
              depthWrite={false}
            />
          </sprite>
        );
      })}
    </group>
  );
}

function EquatorialGrid({
  segments,
}: {
  segments: EquatorialGridSegment[];
}) {
  const positions = useMemo(() => {
    const points = new Float32Array(segments.length * 6);

    segments.forEach((segment, index) => {
      const from = horizonToVector(
        segment.from.altitude,
        segment.from.azimuth,
        SKY_GRID_RADIUS,
      );
      const to = horizonToVector(
        segment.to.altitude,
        segment.to.azimuth,
        SKY_GRID_RADIUS,
      );
      const offset = index * 6;

      points[offset] = from.x;
      points[offset + 1] = from.y;
      points[offset + 2] = from.z;
      points[offset + 3] = to.x;
      points[offset + 4] = to.y;
      points[offset + 5] = to.z;
    });

    return points;
  }, [segments]);

  if (segments.length === 0) return null;

  return (
    <lineSegments renderOrder={0}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color="#6f8fae"
        transparent
        opacity={0.2}
        depthTest={false}
        depthWrite={false}
      />
    </lineSegments>
  );
}

/**
 * The eyepiece's true field drawn around the current view direction.
 *
 * The circle is built from the equipment's angular diameter in the camera's
 * own frame, so it stays aligned with the sky and is not a zoom indicator. The
 * dome can be zoomed narrower than this circle; part of it then lies off screen,
 * which is the honest result of looking through a wider field than the view.
 */
function EquipmentFieldRing({ degrees }: { degrees: number }) {
  const camera = useThree((state) => state.camera);
  const ringRef = useRef<THREE.LineLoop>(null);
  const halfAngle = Math.max(
    0.0005,
    Math.min(85, degrees / 2) * (Math.PI / 180),
  );

  const positions = useMemo(() => {
    const segments = 180;
    const points = new Float32Array((segments + 1) * 3);
    const radius = SKY_DOME_RADIUS * 0.985;

    for (let index = 0; index <= segments; index += 1) {
      const phi = (index / segments) * Math.PI * 2;
      const offset = index * 3;

      points[offset] = Math.sin(halfAngle) * Math.cos(phi) * radius;
      points[offset + 1] = Math.sin(halfAngle) * Math.sin(phi) * radius;
      points[offset + 2] = -Math.cos(halfAngle) * radius;
    }

    return points;
  }, [halfAngle]);

  // The ring lives in the camera's orientation, so moving the camera moves the
  // circle with the sky instead of leaving it in a fixed place.
  useFrame(() => {
    const ring = ringRef.current;
    if (!ring) return;

    ring.quaternion.copy(camera.quaternion);
    ring.position.copy(camera.position);
  });

  return (
    <lineLoop ref={ringRef} renderOrder={4} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color="#e8c479"
        transparent
        opacity={0.5}
        depthTest={false}
        depthWrite={false}
      />
    </lineLoop>
  );
}

function HorizonRing() {
  const positions = useMemo(() => {
    const points = new Float32Array(361 * 3);

    for (let azimuth = 0; azimuth <= 360; azimuth += 1) {
      const point = horizonToVector(
        0,
        azimuth,
        SKY_DOME_RADIUS * 0.995,
      );
      const index = azimuth * 3;

      points[index] = point.x;
      points[index + 1] = point.y;
      points[index + 2] = point.z;
    }

    return points;
  }, []);

  return (
    <lineLoop renderOrder={3}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color="#536f88"
        transparent
        opacity={0.55}
        depthTest={false}
        depthWrite={false}
      />
    </lineLoop>
  );
}

function HorizonTicks() {
  const positions = useMemo(() => {
    const segments: number[] = [];

    for (let azimuth = 0; azimuth < 360; azimuth += 15) {
      const height = azimuth % 90 === 0 ? 2.4 : 1.1;
      const base = horizonToVector(
        0,
        azimuth,
        SKY_DOME_RADIUS * 0.99,
      );
      const top = horizonToVector(
        0,
        azimuth,
        SKY_DOME_RADIUS * 0.99,
      );

      segments.push(base.x, 0, base.z);
      segments.push(top.x, height, top.z);
    }

    return new Float32Array(segments);
  }, []);

  return (
    <lineSegments renderOrder={3}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color="#40566c"
        transparent
        opacity={0.38}
        depthTest={false}
        depthWrite={false}
      />
    </lineSegments>
  );
}

function HorizonSilhouetteMesh({
  silhouette,
}: {
  silhouette: HorizonSilhouette;
}) {
  const fillPositions = useMemo(() => {
    const points: number[] = [];
    const { samples } = silhouette;

    for (let index = 0; index < samples.length - 1; index++) {
      const current = samples[index];
      const next = samples[index + 1];
      const currentBottom = horizonToVector(
        0,
        current.azimuth,
        HORIZON_SILHOUETTE_RADIUS,
      );
      const currentTop = horizonToVector(
        current.altitude,
        current.azimuth,
        HORIZON_SILHOUETTE_RADIUS,
      );
      const nextBottom = horizonToVector(
        0,
        next.azimuth,
        HORIZON_SILHOUETTE_RADIUS,
      );
      const nextTop = horizonToVector(
        next.altitude,
        next.azimuth,
        HORIZON_SILHOUETTE_RADIUS,
      );

      points.push(
        currentBottom.x,
        currentBottom.y,
        currentBottom.z,
        currentTop.x,
        currentTop.y,
        currentTop.z,
        nextTop.x,
        nextTop.y,
        nextTop.z,
        currentBottom.x,
        currentBottom.y,
        currentBottom.z,
        nextTop.x,
        nextTop.y,
        nextTop.z,
        nextBottom.x,
        nextBottom.y,
        nextBottom.z,
      );
    }

    return new Float32Array(points);
  }, [silhouette]);

  const edgePositions = useMemo(() => {
    const segments = Math.max(silhouette.samples.length - 1, 0);
    const points = new Float32Array(segments * 6);
    const colors = new Float32Array(segments * 6);

    for (let index = 0; index < segments; index++) {
      const pair = [silhouette.samples[index], silhouette.samples[index + 1]];
      const offset = index * 6;

      pair.forEach((sample, vertex) => {
        const point = horizonToVector(
          sample.altitude,
          sample.azimuth,
          HORIZON_EDGE_RADIUS,
        );
        const color = new THREE.Color(
          HORIZON_SOURCE_COLORS[sample.source],
        );

        points[offset + vertex * 3] = point.x;
        points[offset + vertex * 3 + 1] = point.y;
        points[offset + vertex * 3 + 2] = point.z;
        color.toArray(colors, offset + vertex * 3);
      });
    }

    return { points, colors };
  }, [silhouette]);

  const uncertaintyPositions = useMemo(() => {
    const points = new Float32Array(
      silhouette.uncertaintyMarkers.length * 6,
    );

    silhouette.uncertaintyMarkers.forEach((marker, index) => {
      const bottom = horizonToVector(
        marker.altitude,
        marker.azimuth,
        HORIZON_EDGE_RADIUS,
      );
      const top = horizonToVector(
        Math.min(90, marker.altitude + marker.uncertaintyDegrees),
        marker.azimuth,
        HORIZON_EDGE_RADIUS,
      );
      const offset = index * 6;

      points[offset] = bottom.x;
      points[offset + 1] = bottom.y;
      points[offset + 2] = bottom.z;
      points[offset + 3] = top.x;
      points[offset + 4] = top.y;
      points[offset + 5] = top.z;
    });

    return points;
  }, [silhouette]);

  if (!silhouette.hasSilhouette) return null;

  return (
    <>
      <mesh renderOrder={2}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[fillPositions, 3]}
          />
        </bufferGeometry>
        <meshBasicMaterial
          color="#050b14"
          side={THREE.DoubleSide}
          transparent
          opacity={1}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>

      <lineSegments renderOrder={3}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[edgePositions.points, 3]}
          />
          <bufferAttribute
            attach="attributes-color"
            args={[edgePositions.colors, 3]}
          />
        </bufferGeometry>
        <lineBasicMaterial
          vertexColors
          transparent
          opacity={0.8}
          depthTest={false}
          depthWrite={false}
        />
      </lineSegments>

      {silhouette.uncertaintyMarkers.length > 0 && (
        <lineSegments renderOrder={4}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[uncertaintyPositions, 3]}
            />
          </bufferGeometry>
            <lineBasicMaterial
              color="#b8c5d4"
              transparent
              opacity={0.32}
              depthTest={false}
              depthWrite={false}
            />
        </lineSegments>
      )}
    </>
  );
}

const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aBrightness;
  attribute vec3 aColor;

  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vBrightness;

  void main() {
    vColor = aColor;
    vBrightness = aBrightness;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    // aSize is a diameter in CSS pixels; point sizes are device pixels.
    gl_PointSize = max(aSize, 1.6) * uPixelRatio;
  }
`;

const STAR_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vBrightness;

  void main() {
    float distanceToCenter = length(gl_PointCoord - vec2(0.5));
    if (distanceToCenter > 0.5) discard;

    float core = smoothstep(0.5, 0.28, distanceToCenter);
    float halo = smoothstep(0.5, 0.18, distanceToCenter);
    float alpha = (core * 0.95 + halo * 0.18) * vBrightness;

    if (alpha < 0.015) discard;

    gl_FragColor = vec4(vColor, alpha);
  }
`;

/**
 * Stars arrive as horizontal positions from the shared scene model. This
 * converts them to EUS once and draws the whole field in a single call. Point
 * size and brightness come from apparent magnitude; no star is fabricated.
 *
 * Picking reuses the same points object. Three's point threshold is in world
 * units, so it is derived from the current FOV and viewport height to keep a
 * 44 px touch target at every zoom level without adding a second marker layer.
 */
function StarField({
  stars,
  fov,
  onSelectStar,
  dimBelowHorizon,
  brightnessScale,
  sizeScale,
  useCatalogColor,
}: {
  stars: SkyStar[];
  fov: number;
  onSelectStar: (name: string) => void;
  dimBelowHorizon: boolean;
  brightnessScale: number;
  sizeScale: number;
  useCatalogColor: boolean;
}) {
  const height = useThree((state) => state.size.height);
  const dpr = useThree((state) => state.viewport.dpr);
  const starHitThreshold =
    ((2 * STAR_RADIUS * Math.tan((fov * Math.PI) / 360)) /
      Math.max(height, 1)) *
    STAR_HIT_RADIUS_PX;

  const uniforms = useMemo(
    () => ({ uPixelRatio: { value: Math.max(1, dpr) } }),
    [dpr],
  );

  const geometry = useMemo(() => {
    const positions = new Float32Array(stars.length * 3);
    const sizes = new Float32Array(stars.length);
    const brightness = new Float32Array(stars.length);
    const colors = new Float32Array(stars.length * 3);

    stars.forEach((star, index) => {
      const position = horizonToVector(
        star.altitude,
        star.azimuth,
        STAR_RADIUS,
      );
      // Colour comes from the catalog's measured B−V index, muted toward
      // white; stars without photometry stay neutral rather than invented.
      // The preference can switch to a neutral field without touching data.
      const color = new THREE.Color(
        useCatalogColor
          ? starColorFromColorIndex(star.colorIndex)
          : "#dce8f5",
      );
      color.multiplyScalar(0.82 + 0.18 * starBrightness(star.magnitude));

      positions[index * 3] = position.x;
      positions[index * 3 + 1] = position.y;
      positions[index * 3 + 2] = position.z;
      sizes[index] = starSizePx(star.magnitude) * sizeScale;
      // Stars below the mathematical horizon stay in the data and on the
      // sphere, but the ground veil plus this dimming keep them subordinate
      // to the part of the sky the observer can actually see.
      brightness[index] =
        Math.min(
          1,
          starBrightness(star.magnitude) * brightnessScale,
        ) * (dimBelowHorizon && star.altitude < 0 ? 0.85 : 1);
      color.toArray(colors, index * 3);
    });

    const nextGeometry = new THREE.BufferGeometry();
    nextGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    nextGeometry.setAttribute(
      "aSize",
      new THREE.BufferAttribute(sizes, 1),
    );
    nextGeometry.setAttribute(
      "aBrightness",
      new THREE.BufferAttribute(brightness, 1),
    );
    nextGeometry.setAttribute(
      "aColor",
      new THREE.BufferAttribute(colors, 3),
    );

    return nextGeometry;
  }, [stars, dimBelowHorizon, brightnessScale, sizeScale, useCatalogColor]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  if (stars.length === 0) return null;

  return (
    <points
      geometry={geometry}
      frustumCulled={false}
      renderOrder={1}
      raycast={function (
        this: THREE.Points,
        raycaster: THREE.Raycaster,
        intersects: THREE.Intersection[],
      ) {
        const previousThreshold = raycaster.params.Points.threshold;

        raycaster.params.Points.threshold = starHitThreshold;
        THREE.Points.prototype.raycast.call(this, raycaster, intersects);
        raycaster.params.Points.threshold = previousThreshold;
      }}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.index === undefined) return;

        const star = stars[event.index];
        if (!star) return;

        event.stopPropagation();
        onSelectStar(star.name);
      }}
    >
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={STAR_VERTEX_SHADER}
        fragmentShader={STAR_FRAGMENT_SHADER}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </points>
  );
}

interface LabelTexture {
  texture: THREE.CanvasTexture;
  /** Canvas width ÷ height, so a sprite can be sized by its height. */
  aspect: number;
}

const FONT_STACK = "ui-sans-serif, system-ui, sans-serif";

/**
 * Text sprites are measured, not padded into a fixed 4:1 canvas. The old
 * fixed canvas held a 36 px name in 128 px of height, so three quarters of
 * every sprite was transparent: the name rendered around 6 px tall and the
 * sprite's invisible width also enlarged its click area. Sizing the canvas to
 * the text fixes both.
 */
/**
 * Canvas size that fits `text` with its outline padding. Shared by the text
 * sprites and the target-label atlas so both measure names identically.
 */
function measureLabelCanvas(
  text: string,
  { fontPx, weight }: { fontPx: number; weight: number },
): { width: number; height: number } {
  const measureCanvas = document.createElement("canvas");
  const measureContext = measureCanvas.getContext("2d")!;

  measureContext.font = `${weight} ${fontPx}px ${FONT_STACK}`;

  const padding = Math.round(fontPx * 0.3);

  return {
    width: Math.max(
      8,
      Math.ceil(measureContext.measureText(text).width + padding * 2),
    ),
    height: Math.ceil(fontPx * 1.4),
  };
}

function createTextLabel(
  text: string,
  {
    color,
    fontPx,
    weight,
  }: { color: string; fontPx: number; weight: number },
): LabelTexture {
  const font = `${weight} ${fontPx}px ${FONT_STACK}`;
  const { width, height } = measureLabelCanvas(text, { fontPx, weight });

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d")!;
  const baseline = height / 2 + fontPx * 0.03;

  context.font = font;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.strokeStyle = "rgba(4, 8, 16, 0.92)";
  context.lineWidth = Math.max(3, fontPx * 0.12);
  context.strokeText(text, width / 2, baseline);
  context.fillStyle = color;
  context.fillText(text, width / 2, baseline);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return { texture, aspect: width / height };
}

const starLabelTextures = new Map<string, LabelTexture>();

function getStarLabelTexture(
  name: string,
  highContrast: boolean,
): LabelTexture {
  const key = `${highContrast ? "high" : "normal"}:${name}`;
  const cached = starLabelTextures.get(key);
  if (cached) return cached;

  const label = createTextLabel(name, {
    color: highContrast ? "#ffffff" : "#d4e2f1",
    fontPx: 40,
    weight: highContrast ? 700 : 600,
  });

  starLabelTextures.set(key, label);

  return label;
}

/**
 * Optional names for the brightest visible stars. renderOrder 1 keeps labels
 * under the silhouette fill, so a star hidden by the measured horizon cannot
 * leave its name floating over the terrain.
 */
function StarLabels({
  stars,
  fov,
  selectedStarName,
  onSelectStar,
  highContrast,
}: {
  stars: SkyStar[];
  fov: number;
  selectedStarName?: string | null;
  onSelectStar: (name: string) => void;
  highContrast: boolean;
}) {
  // The full scene includes the lower hemisphere; labels belong to the sky
  // above the ground, and labelling both halves would double the clutter.
  const magnitudeLimit = labelMagnitudeLimitForFov(fov);
  const labeled = useMemo(() => {
    const aboveHorizon = selectLabeledStars(
      stars.filter((star) => star.altitude > 0),
      magnitudeLimit,
    );

    // A selected star keeps its name even when it is fainter than the label
    // limit or below the ground, so the selection is always identifiable.
    if (
      !selectedStarName ||
      aboveHorizon.some((star) => star.name === selectedStarName)
    ) {
      return aboveHorizon;
    }

    const selected = stars.find((star) => star.name === selectedStarName);

    return selected ? [...aboveHorizon, selected] : aboveHorizon;
  }, [stars, magnitudeLimit, selectedStarName]);
  const viewportHeight = useThree((state) => state.size.height);
  const labelHeight = spriteWorldHeight({
    screenPx: LABEL_SCREEN_PX.star,
    radius: STAR_LABEL_RADIUS,
    fovDegrees: fov,
    viewportHeight,
  });
  const labelRegistry = useLabelCollision();
  const spriteRefs = useRef(new Map<string, THREE.Sprite>());

  const entries = useMemo(
    () =>
      labeled.map((star) => {
        const position = horizonToVector(
          Math.min(90, star.altitude + 2.5),
          star.azimuth,
          STAR_LABEL_RADIUS,
        );
        const label = getStarLabelTexture(star.name, highContrast);
        const magnitudePriority = Number.isFinite(star.magnitude)
          ? Math.max(0, 6.5 - star.magnitude)
          : 0;

        return {
          id: `star:${star.name}`,
          name: star.name,
          position,
          widthPx: LABEL_SCREEN_PX.star * label.aspect,
          heightPx: LABEL_SCREEN_PX.star,
          priority: LABEL_PRIORITY.star + magnitudePriority,
          // The selected star keeps its name even when another label is
          // closer to the screen centre.
          pinned: star.name === selectedStarName,
        };
      }),
    [labeled, highContrast, selectedStarName],
  );

  useEffect(
    () =>
      labelRegistry.register({
        getLabels: () => entries,
        apply: (visible) => {
          for (const [id, sprite] of spriteRefs.current) {
            const shown = visible.has(id);

            sprite.visible = shown;
            sprite.raycast = shown ? THREE.Sprite.prototype.raycast : skipLabelRaycast;
          }
        },
      }),
    [entries, labelRegistry],
  );

  return (
    <>
      {entries.map((entry) => {
        const label = getStarLabelTexture(entry.name, highContrast);

        return (
          <sprite
            key={entry.id}
            ref={(sprite) => {
              if (sprite) {
                spriteRefs.current.set(entry.id, sprite);
              } else {
                spriteRefs.current.delete(entry.id);
              }
            }}
            position={[
              entry.position.x,
              entry.position.y,
              entry.position.z,
            ]}
            scale={[labelHeight * label.aspect, labelHeight, 1]}
            renderOrder={1}
            onClick={(event: ThreeEvent<MouseEvent>) => {
              event.stopPropagation();
              onSelectStar(entry.name);
            }}
          >
            <spriteMaterial
              map={label.texture}
              transparent
              opacity={highContrast ? 1 : 0.92}
              depthTest={false}
              depthWrite={false}
            />
          </sprite>
        );
      })}
    </>
  );
}

const constellationLabelTextures = new Map<string, LabelTexture>();

function getConstellationLabelTexture(
  name: string,
  highContrast: boolean,
): LabelTexture {
  const key = `${highContrast ? "high" : "normal"}:${name}`;
  const cached = constellationLabelTextures.get(key);
  if (cached) return cached;

  const label = createTextLabel(name, {
    color: highContrast ? "#e8f1fb" : "#93a9c0",
    fontPx: 38,
    weight: highContrast ? 700 : 600,
  });

  constellationLabelTextures.set(key, label);

  return label;
}

function ConstellationNameLabels({
  labels,
  fov,
  highContrast,
}: {
  labels: ConstellationLabel[];
  fov: number;
  highContrast: boolean;
}) {
  const viewportHeight = useThree((state) => state.size.height);
  const labelHeight = spriteWorldHeight({
    screenPx: LABEL_SCREEN_PX.constellation,
    radius: SKY_DOME_RADIUS * 0.93,
    fovDegrees: fov,
    viewportHeight,
  });
  const labelRegistry = useLabelCollision();
  const spriteRefs = useRef(new Map<string, THREE.Sprite>());

  const entries = useMemo(
    () =>
      labels
        .filter((constellation) => constellation.altitude > 0)
        .map((constellation) => {
          const position = horizonToVector(
            Math.min(90, constellation.altitude + 1.5),
            constellation.azimuth,
            SKY_DOME_RADIUS * 0.93,
          );
          const label = getConstellationLabelTexture(
            constellation.name,
            highContrast,
          );

          return {
            id: `constellation:${constellation.name}`,
            name: constellation.name,
            position,
            widthPx: LABEL_SCREEN_PX.constellation * label.aspect,
            heightPx: LABEL_SCREEN_PX.constellation,
            priority: LABEL_PRIORITY.constellation,
            pinned: false,
          };
        }),
    [labels, highContrast],
  );

  useEffect(
    () =>
      labelRegistry.register({
        getLabels: () => entries,
        apply: (visible) => {
          for (const [id, sprite] of spriteRefs.current) {
            const shown = visible.has(id);

            sprite.visible = shown;
            sprite.raycast = shown ? THREE.Sprite.prototype.raycast : skipLabelRaycast;
          }
        },
      }),
    [entries, labelRegistry],
  );

  return (
    <>
      {entries.map((entry) => {
        const label = getConstellationLabelTexture(
          entry.name,
          highContrast,
        );

        return (
          <sprite
            key={entry.id}
            ref={(sprite) => {
              if (sprite) {
                spriteRefs.current.set(entry.id, sprite);
              } else {
                spriteRefs.current.delete(entry.id);
              }
            }}
            position={[
              entry.position.x,
              entry.position.y,
              entry.position.z,
            ]}
            scale={[labelHeight * label.aspect, labelHeight, 1]}
            renderOrder={1}
          >
            <spriteMaterial
              map={label.texture}
              transparent
              opacity={highContrast ? 1 : 0.85}
              depthTest={false}
              depthWrite={false}
            />
          </sprite>
        );
      })}
    </>
  );
}

function ConstellationLines({
  segments,
}: {
  segments: SkyConstellationSegment[];
}) {
  const positions = useMemo(() => {
    const points = new Float32Array(segments.length * 6);

    segments.forEach((segment, index) => {
      const from = horizonToVector(
        segment.from.altitude,
        segment.from.azimuth,
        CONSTELLATION_RADIUS,
      );
      const to = horizonToVector(
        segment.to.altitude,
        segment.to.azimuth,
        CONSTELLATION_RADIUS,
      );
      const offset = index * 6;

      points[offset] = from.x;
      points[offset + 1] = from.y;
      points[offset + 2] = from.z;
      points[offset + 3] = to.x;
      points[offset + 4] = to.y;
      points[offset + 5] = to.z;
    });

    return points;
  }, [segments]);

  if (segments.length === 0) return null;

  return (
    <lineSegments renderOrder={0}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color="#58708a"
        transparent
        opacity={0.32}
        depthTest={false}
        depthWrite={false}
      />
    </lineSegments>
  );
}

/**
 * The selected target's forward path as a faint arc, with a dot per hour.
 * The samples are already alt/az from the route; this only projects them.
 */
function TargetPathLine({ path }: { path: SkyTargetPath | null }) {
  const geometry = useMemo(() => {
    const samples = (path?.samples ?? []).filter(
      (sample) => sample.altitude > 0,
    );

    if (samples.length < 2) return null;

    const points = samples.map((sample) =>
      horizonToVector(sample.altitude, sample.azimuth, TARGET_PATH_RADIUS),
    );
    const segments = new Float32Array((points.length - 1) * 6);
    const markers: number[] = [];

    for (let index = 1; index < points.length; index++) {
      const offset = (index - 1) * 6;

      segments[offset] = points[index - 1].x;
      segments[offset + 1] = points[index - 1].y;
      segments[offset + 2] = points[index - 1].z;
      segments[offset + 3] = points[index].x;
      segments[offset + 4] = points[index].y;
      segments[offset + 5] = points[index].z;
    }

    samples.forEach((sample, index) => {
      if (sample.minutesFromNow > 0 && sample.minutesFromNow % 60 === 0) {
        markers.push(points[index].x, points[index].y, points[index].z);
      }
    });

    return { segments, markers: new Float32Array(markers) };
  }, [path]);

  if (!geometry) return null;

  return (
    <>
      <lineSegments renderOrder={1}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[geometry.segments, 3]}
          />
        </bufferGeometry>
        <lineBasicMaterial
          color="#d8b56f"
          transparent
          opacity={0.45}
          depthTest={false}
          depthWrite={false}
        />
      </lineSegments>

      {geometry.markers.length > 0 && (
        <points renderOrder={1}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[geometry.markers, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#d8b56f"
            size={2.5}
            sizeAttenuation={false}
            transparent
            opacity={0.85}
            depthTest={false}
            depthWrite={false}
          />
        </points>
      )}
    </>
  );
}

const TARGET_LABEL_FONT_PX = 42;
const TARGET_LABEL_WEIGHT = 600;

interface TargetLabelAtlas {
  texture: THREE.CanvasTexture;
  plan: LabelAtlasPlan;
}

const targetLabelAtlases = new Map<string, TargetLabelAtlas>();

/**
 * One white-on-transparent cell per target name. The label field tints the
 * texture per instance, so a blocked or sub-horizon name keeps its colour
 * without a second copy of the text, and the dark outline stays dark.
 */
function drawLabelAtlas(plan: LabelAtlasPlan): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = plan.atlasWidth;
  canvas.height = plan.atlasHeight;

  const context = canvas.getContext("2d")!;

  context.font = `${TARGET_LABEL_WEIGHT} ${TARGET_LABEL_FONT_PX}px ${FONT_STACK}`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";
  context.strokeStyle = "rgba(4, 8, 16, 0.92)";
  context.lineWidth = Math.max(3, TARGET_LABEL_FONT_PX * 0.12);
  context.fillStyle = "#ffffff";

  for (const cell of plan.cells) {
    const centerX = cell.x + cell.widthPx / 2;
    const baseline = cell.y + cell.heightPx / 2 + TARGET_LABEL_FONT_PX * 0.03;

    context.strokeText(cell.key, centerX, baseline);
    context.fillText(cell.key, centerX, baseline);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Cells are packed top-down and the shader expects a canvas-top origin.
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

/**
 * The atlas is cached by measured name list, so the once-a-minute scene refresh
 * reuses one texture instead of re-measuring and re-uploading every name.
 */
function getTargetLabelAtlas(
  names: readonly string[],
): TargetLabelAtlas | null {
  if (names.length === 0) return null;

  const entries = names.map((name) => {
    const metrics = measureLabelCanvas(name, {
      fontPx: TARGET_LABEL_FONT_PX,
      weight: TARGET_LABEL_WEIGHT,
    });

    return { key: name, widthPx: metrics.width, heightPx: metrics.height };
  });
  const signature = labelAtlasSignature(entries);
  const cached = targetLabelAtlases.get(signature);

  if (cached) {
    targetLabelAtlases.delete(signature);
    targetLabelAtlases.set(signature, cached);

    return cached;
  }

  const plan = planLabelAtlas(entries);
  const atlas: TargetLabelAtlas = { texture: drawLabelAtlas(plan), plan };

  targetLabelAtlases.set(signature, atlas);

  // Targets change slowly; a handful of textures covers leftovers from an old
  // scene without letting the cache grow with every refresh.
  while (targetLabelAtlases.size > 8) {
    const oldestKey = targetLabelAtlases.keys().next().value;

    if (oldestKey === undefined) break;

    targetLabelAtlases.get(oldestKey)?.texture.dispose();
    targetLabelAtlases.delete(oldestKey);
  }

  return atlas;
}

const TARGET_LABEL_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aAnchor;
  attribute vec4 aRect;
  attribute vec2 aSize;
  attribute vec3 aColor;
  attribute float aOpacity;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    // Cell rects use a canvas-top origin, so the quad's bottom edge samples
    // the bottom of its cell.
    vUv = vec2(aRect.x + uv.x * aRect.z, aRect.y + (1.0 - uv.y) * aRect.w);
    vColor = aColor;
    vOpacity = aOpacity;

    vec4 mv = modelViewMatrix * vec4(aAnchor, 1.0);
    mv.xy += position.xy * aSize;
    gl_Position = projectionMatrix * mv;
  }
`;

const TARGET_LABEL_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    vec4 texel = texture2D(uAtlas, vUv);
    float alpha = texel.a * vOpacity;

    if (alpha < 0.02) discard;

    gl_FragColor = vec4(texel.rgb * vColor, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Every target name in one draw call.
 *
 * Names were one sprite each, so the label layer grew with the catalog. They
 * now share a measured text atlas and one instanced quad field that billboards
 * each cell in view space; the hit area is a screen-space rectangle per label,
 * so a name stays a 44 px touch target. Only the selected target's ring is
 * still a sprite.
 */
function TargetLabels({
  targets,
  fov,
  selectedTargetId,
  onSelectTarget,
  highContrast,
}: {
  targets: SkyTarget[];
  fov: number;
  selectedTargetId?: string | null;
  onSelectTarget: (id: string) => void;
  highContrast: boolean;
}) {
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const pointer = useThree((state) => state.pointer);
  const labelRegistry = useLabelCollision();

  const atlas = useMemo(
    () => getTargetLabelAtlas(targets.map((target) => target.name)),
    [targets],
  );

  const worldHeight = spriteWorldHeight({
    screenPx: LABEL_SCREEN_PX.target,
    radius: TARGET_LABEL_RADIUS,
    fovDegrees: fov,
    viewportHeight,
  });

  const layout = useMemo(() => {
    if (!atlas || worldHeight <= 0) return null;

    const count = targets.length;
    const anchors = new Float32Array(count * 3);
    const rects = new Float32Array(count * 4);
    const sizes = new Float32Array(count * 2);
    const colors = new Float32Array(count * 3);
    const opacities = new Float32Array(count);
    const widthsPx = new Float32Array(count);
    const visibility = new Uint8Array(count);
    const ids = targets.map((target) => `target:${target.id}`);

    targets.forEach((target, index) => {
      const cell = atlas.plan.cellByKey[target.name];
      const aspect = cell ? cell.widthPx / cell.heightPx : 1;
      const label = horizonToVector(
        Math.min(90, target.altitude + (target.type === "moon" ? 5.5 : 3.5)),
        target.azimuth,
        TARGET_LABEL_RADIUS,
      );
      const color = new THREE.Color(
        target.blocked
          ? TARGET_BLOCKED_COLOR
          : target.id === "sun"
            ? "#f3d19a"
            : target.type === "moon"
              ? "#ece5d3"
              : "#ffffff",
      );

      anchors[index * 3] = label.x;
      anchors[index * 3 + 1] = label.y;
      anchors[index * 3 + 2] = label.z;

      if (cell) {
        rects[index * 4] = cell.u0;
        rects[index * 4 + 1] = cell.v0;
        rects[index * 4 + 2] = cell.u1 - cell.u0;
        rects[index * 4 + 3] = cell.v1 - cell.v0;
      }

      sizes[index * 2] = worldHeight * aspect;
      sizes[index * 2 + 1] = worldHeight;
      color.toArray(colors, index * 3);
      widthsPx[index] = cell ? LABEL_SCREEN_PX.target * aspect : 0;
      opacities[index] = cell
        ? target.altitude < 0
          ? highContrast
            ? 0.55
            : 0.32
          : target.blocked
            ? highContrast
              ? 0.9
              : 0.72
            : highContrast
              ? 1
              : 0.9
        : 0;
    });

    const geometry = new THREE.InstancedBufferGeometry();

    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(
        new Float32Array([
          -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
        ]),
        3,
      ),
    );
    geometry.setAttribute(
      "uv",
      new THREE.BufferAttribute(
        new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
        2,
      ),
    );
    geometry.setAttribute(
      "aAnchor",
      new THREE.InstancedBufferAttribute(anchors, 3),
    );
    geometry.setAttribute(
      "aRect",
      new THREE.InstancedBufferAttribute(rects, 4),
    );
    geometry.setAttribute(
      "aSize",
      new THREE.InstancedBufferAttribute(sizes, 2),
    );
    geometry.setAttribute(
      "aColor",
      new THREE.InstancedBufferAttribute(colors, 3),
    );
    const opacityAttribute = new THREE.InstancedBufferAttribute(
      opacities,
      1,
    );
    geometry.setAttribute("aOpacity", opacityAttribute);
    geometry.instanceCount = count;
    // The quads are placed in the vertex shader, so the placeholder geometry's
    // own bounds say nothing about where the labels are.
    geometry.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(),
      SKY_DOME_RADIUS,
    );

    return {
      geometry,
      anchors,
      widthsPx,
      baseOpacities: opacities,
      opacityAttribute,
      visibility,
      ids,
    };
  }, [targets, atlas, worldHeight, highContrast]);

  useEffect(() => () => layout?.geometry.dispose(), [layout]);

  useEffect(() => {
    if (!layout) return;

    return labelRegistry.register({
      getLabels: () =>
        targets
          .map((target, index) => ({
            id: layout.ids[index],
            position: {
              x: layout.anchors[index * 3],
              y: layout.anchors[index * 3 + 1],
              z: layout.anchors[index * 3 + 2],
            },
            widthPx: layout.widthsPx[index],
            heightPx: LABEL_SCREEN_PX.target,
            priority:
              target.id === selectedTargetId
                ? PINNED_LABEL_PRIORITY
                : LABEL_PRIORITY.target,
            pinned: target.id === selectedTargetId,
          }))
          .filter((label) => label.widthPx > 0),
      apply: (visible) => {
        const attribute = layout.opacityAttribute;
        const values = attribute.array as Float32Array;
        let changed = false;

        for (let index = 0; index < targets.length; index += 1) {
          const shown =
            layout.widthsPx[index] > 0 &&
            visible.has(layout.ids[index]);
          const desired = shown ? layout.baseOpacities[index] : 0;

          if (values[index] !== desired) {
            values[index] = desired;
            changed = true;
          }

          layout.visibility[index] = shown ? 1 : 0;
        }

        if (changed) attribute.needsUpdate = true;
      },
    });
  }, [layout, targets, selectedTargetId, labelRegistry]);

  /**
   * Labels are billboarded in the shader, so their hit area is a screen-space
   * rectangle rather than the placeholder quad. A tap still needs no drag: the
   * dome's gesture handling already suppresses a click that moved the view.
   */
  const raycast = useMemo(
    () =>
      function raycastTargetLabel(
        this: THREE.Mesh,
        raycaster: THREE.Raycaster,
        intersects: THREE.Intersection[],
      ) {
        const camera = raycaster.camera;

        if (!layout || !camera) return;

        const forward = new THREE.Vector3();
        const projected = new THREE.Vector3();

        camera.getWorldDirection(forward);

        const pointerX = (pointer.x * 0.5 + 0.5) * viewportWidth;
        const pointerY = (-pointer.y * 0.5 + 0.5) * viewportHeight;

        for (let index = 0; index < targets.length; index += 1) {
          if (layout.visibility[index] === 0) continue;

          const x = layout.anchors[index * 3];
          const y = layout.anchors[index * 3 + 1];
          const z = layout.anchors[index * 3 + 2];
          const toLabelX = x - camera.position.x;
          const toLabelY = y - camera.position.y;
          const toLabelZ = z - camera.position.z;

          if (
            toLabelX * forward.x + toLabelY * forward.y + toLabelZ * forward.z <=
            0
          ) {
            continue;
          }

          projected.set(x, y, z).project(camera);

          const screenX = (projected.x * 0.5 + 0.5) * viewportWidth;
          const screenY = (-projected.y * 0.5 + 0.5) * viewportHeight;
          const halfWidth = Math.max(
            layout.widthsPx[index] / 2 + 4,
            STAR_HIT_RADIUS_PX,
          );
          const halfHeight = Math.max(
            LABEL_SCREEN_PX.target / 2 + 4,
            STAR_HIT_RADIUS_PX,
          );

          if (
            Math.abs(screenX - pointerX) > halfWidth ||
            Math.abs(screenY - pointerY) > halfHeight
          ) {
            continue;
          }

          intersects.push({
            distance: Math.hypot(toLabelX, toLabelY, toLabelZ),
            point: new THREE.Vector3(x, y, z),
            index,
            faceIndex: index,
            object: this,
          });
        }
      },
    [layout, targets, pointer, viewportWidth, viewportHeight],
  );

  const uniforms = useMemo(
    () => ({ uAtlas: { value: atlas?.texture ?? null } }),
    [atlas],
  );

  if (!layout) return null;

  return (
    <mesh
      geometry={layout.geometry}
      frustumCulled={false}
      renderOrder={5}
      raycast={raycast}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        const index = event.index ?? event.faceIndex ?? null;

        if (index === null) return;

        const target = targets[index];

        if (!target) return;

        event.stopPropagation();
        onSelectTarget(target.id);
      }}
    >
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={TARGET_LABEL_VERTEX_SHADER}
        fragmentShader={TARGET_LABEL_FRAGMENT_SHADER}
        transparent
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

const targetSelectionTexture = (() => {
  let texture: THREE.CanvasTexture | null = null;

  return (): THREE.CanvasTexture => {
    if (texture) return texture;

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;

    const context = canvas.getContext("2d")!;
    context.strokeStyle = "#ffffff";
    context.lineWidth = 5;
    context.beginPath();
    context.arc(64, 64, 48, 0, Math.PI * 2);
    context.stroke();
    context.globalAlpha = 0.45;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(64, 64, 57, 0, Math.PI * 2);
    context.stroke();

    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;

    return texture;
  };
})();

const planetDiscCanvases = new Map<string, HTMLCanvasElement>();

/**
 * A phase-shaded planet disc. The lit limb and illuminated fraction come from
 * the same geometry as the planetary page; only the drawn size is exaggerated
 * so the phase is legible on a whole-sky view. This returns a canvas so the
 * marker atlas can pack it with the other symbols into one texture.
 */
function getPlanetDiscCanvas(
  fill: "moon" | "planet",
  bucket: number,
  litSide: "left" | "right",
): HTMLCanvasElement {
  const key = `${fill}-${bucket}-${litSide}`;
  const cached = planetDiscCanvases.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;

  const context = canvas.getContext("2d")!;
  context.beginPath();
  context.arc(64, 64, 50, 0, Math.PI * 2);
  // The Moon's unlit limb keeps a faint earthshine fill so the disc reads
  // against the night sky instead of disappearing to black.
  context.fillStyle =
    fill === "moon"
      ? "rgba(150, 166, 186, 0.28)"
      : "rgba(8, 15, 26, 0.96)";
  context.fill();

  context.save();
  context.translate(64, 64);
  context.scale(0.92, 0.92);
  context.translate(-50, -50);
  context.fillStyle = "#ffffff";
  context.fill(new Path2D(buildPhasePath(bucket, litSide)));
  context.restore();

  context.beginPath();
  context.arc(64, 64, 52, 0, Math.PI * 2);
  context.strokeStyle = "rgba(255, 255, 255, 0.85)";
  context.lineWidth = 2.5;
  context.stroke();

  planetDiscCanvases.set(key, canvas);

  return canvas;
}

const targetSymbolCanvases = new Map<string, HTMLCanvasElement>();

function getTargetSymbolCanvas(type: MarkerSymbol): HTMLCanvasElement {
  const cached = targetSymbolCanvases.get(type);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;

  const context = canvas.getContext("2d")!;
  context.strokeStyle = "#ffffff";
  context.fillStyle = "#ffffff";
  context.lineWidth = 4.5;
  context.lineCap = "round";
  context.lineJoin = "round";

  if (type === "sun") {
    context.beginPath();
    context.arc(32, 32, 12, 0, Math.PI * 2);
    context.fill();
    context.lineWidth = 3;

    for (let index = 0; index < 8; index += 1) {
      const angle = (index * Math.PI) / 4;

      context.beginPath();
      context.moveTo(32 + Math.cos(angle) * 18, 32 + Math.sin(angle) * 18);
      context.lineTo(32 + Math.cos(angle) * 25, 32 + Math.sin(angle) * 25);
      context.stroke();
    }
  } else if (type === "planet") {
    context.beginPath();
    context.arc(32, 32, 17, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(32, 32, 3.5, 0, Math.PI * 2);
    context.fill();
  } else if (type === "moon") {
    context.beginPath();
    context.arc(32, 32, 18, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = "destination-out";
    context.beginPath();
    context.arc(40, 28, 16, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = "source-over";
  } else if (type === "galaxy") {
    context.beginPath();
    context.ellipse(32, 32, 21, 8, -0.55, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.ellipse(32, 32, 8, 3, -0.55, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(32, 32, 2.5, 0, Math.PI * 2);
    context.fill();
  } else if (type === "nebula") {
    context.globalAlpha = 0.92;
    context.beginPath();
    context.arc(24, 35, 9, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(38, 33, 11, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(31, 24, 8, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
  } else if (type === "cluster") {
    [
      [32, 16],
      [48, 32],
      [32, 48],
      [16, 32],
      [32, 32],
    ].forEach(([x, y], index) => {
      context.beginPath();
      context.arc(x, y, index === 4 ? 3 : 4.5, 0, Math.PI * 2);
      context.fill();
    });
  } else {
    context.lineWidth = 3;
    [0, Math.PI / 2].forEach((rotation) => {
      context.save();
      context.translate(32, 32);
      context.rotate(rotation);
      context.beginPath();
      context.moveTo(-18, 0);
      context.lineTo(18, 0);
      context.stroke();
      context.restore();
    });
    context.beginPath();
    context.arc(32, 32, 3, 0, Math.PI * 2);
    context.fill();
  }

  targetSymbolCanvases.set(type, canvas);

  return canvas;
}

const markerAtlases = new Map<string, THREE.CanvasTexture>();

/**
 * Pack every symbol and distinct phase disc into one texture. Cells are drawn
 * top-down and the texture is uploaded without a Y flip, so the shader's
 * `gl_PointCoord` (upper-left origin) can index a cell directly.
 *
 * The texture is cached by cell signature: the scene rebuilds its target list
 * every minute, but the drawn cells only change when a symbol appears or the
 * Moon's phase bucket moves, so a refresh must not redraw and re-upload it.
 */
function getMarkerAtlas(plan: MarkerAtlasPlan): THREE.CanvasTexture | null {
  if (plan.cells.length === 0) return null;

  const signature = markerAtlasSignature(plan);
  const cached = markerAtlases.get(signature);

  if (cached) {
    // Refresh the insertion order so the texture in use is never the one the
    // bounded cache evicts next.
    markerAtlases.delete(signature);
    markerAtlases.set(signature, cached);

    return cached;
  }

  const canvas = document.createElement("canvas");
  canvas.width = plan.columns * MARKER_CELL_PIXELS;
  canvas.height = plan.rows * MARKER_CELL_PIXELS;

  const context = canvas.getContext("2d")!;

  plan.cells.forEach((cell, index) => {
    const x = (index % plan.columns) * MARKER_CELL_PIXELS;
    const y = Math.floor(index / plan.columns) * MARKER_CELL_PIXELS;
    const source =
      cell.kind === "symbol"
        ? getTargetSymbolCanvas(cell.symbol)
        : getPlanetDiscCanvas(cell.fill, cell.bucket, cell.litSide);

    context.drawImage(source, x, y, MARKER_CELL_PIXELS, MARKER_CELL_PIXELS);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  // Mipmaps would blend neighbouring cells into each other, and these sprites
  // are never minified far enough to need them.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  markerAtlases.set(signature, texture);

  // A lunar cycle walks through the phase buckets; keep a bounded window of
  // textures instead of one per bucket ever drawn.
  while (markerAtlases.size > 16) {
    const oldestKey = markerAtlases.keys().next().value;

    if (oldestKey === undefined) break;

    markerAtlases.get(oldestKey)?.dispose();
    markerAtlases.delete(oldestKey);
  }

  return texture;
}

const TARGET_VERTEX_SHADER = /* glsl */ `
  attribute float aCell;
  attribute float aScale;
  attribute vec3 aColor;
  attribute float aOpacity;

  uniform float uPixelRatio;
  uniform float uMarkerSize;

  varying vec3 vColor;
  varying float vOpacity;
  varying float vCell;

  void main() {
    vCell = aCell;
    vColor = aColor;
    vOpacity = aOpacity;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = max(uMarkerSize * aScale, 2.0) * uPixelRatio;
  }
`;

const TARGET_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uColumns;
  uniform float uRows;

  varying vec3 vColor;
  varying float vOpacity;
  varying float vCell;

  void main() {
    float column = mod(vCell, uColumns);
    float row = floor(vCell / uColumns);
    vec2 uv = (vec2(column, row) + gl_PointCoord) / vec2(uColumns, uRows);

    vec4 texel = texture2D(uAtlas, uv);
    float alpha = texel.a * vOpacity;

    if (alpha < 0.02) discard;

    gl_FragColor = vec4(texel.rgb * vColor, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Every catalog object on the sphere in one draw call.
 *
 * Before Phase B each target owned up to four sprites (selection ring, hit
 * area, marker, label), so the layer's draw calls grew with the catalog. The
 * markers now share one atlas texture and one point-sprite field; the hit area
 * comes from the points raycast threshold, and only the selected target's ring
 * and the text labels remain sprites.
 *
 * Blocked objects stay visible and turn muted red; objects below the
 * mathematical horizon are dimmed further so the lower hemisphere still reads
 * as ground. The marker symbol identifies the object type; labels sit above
 * the marker.
 */
function TargetField({
  targets,
  fov,
  selectedTargetId,
  onSelectTarget,
  highContrastLabels,
  showLabels,
}: {
  targets: SkyTarget[];
  fov: number;
  selectedTargetId: string | null;
  onSelectTarget: (id: string) => void;
  highContrastLabels: boolean;
  showLabels: boolean;
}) {
  const viewportHeight = useThree((state) => state.size.height);
  const dpr = useThree((state) => state.viewport.dpr);

  const plan = useMemo(() => buildMarkerAtlasPlan(targets), [targets]);
  const atlas = useMemo(() => getMarkerAtlas(plan), [plan]);

  /** World units per CSS pixel at the marker radius. */
  const worldPerPx =
    (2 * TARGET_RADIUS * Math.tan((fov * Math.PI) / 360)) /
    Math.max(viewportHeight, 1);
  const markerPx = (3.2 * fovScale(fov)) / worldPerPx;
  const hitRadius = STAR_HIT_RADIUS_PX * worldPerPx;
  const selectionSize = 8.5 * fovScale(fov);

  const geometry = useMemo(() => {
    const positions = new Float32Array(targets.length * 3);
    const cells = new Float32Array(targets.length);
    const scales = new Float32Array(targets.length);
    const colors = new Float32Array(targets.length * 3);
    const opacities = new Float32Array(targets.length);

    targets.forEach((target, index) => {
      const marker = horizonToVector(
        target.altitude,
        target.azimuth,
        TARGET_RADIUS,
      );
      /** The Moon's disc is drawn in its own pale tint, not the clear green. */
      const color = new THREE.Color(
        target.blocked
          ? TARGET_BLOCKED_COLOR
          : target.id === "sun"
            ? "#f3d19a"
            : target.type === "moon"
              ? "#ece5d3"
              : TARGET_CLEAR_COLOR,
      );
      const hasDisc = hasPhaseDisc(target);
      // Relative apparent size, exaggerated so a 15–50″ disc is visible on a
      // 180° dome. This is a symbol, not a to-scale drawing.
      const discScale = hasDisc
        ? Math.min(
            target.type === "moon" ? 1.7 : 2,
            1 + (target.angularDiameterArcsec ?? 0) / 90,
          )
        : 1;

      positions[index * 3] = marker.x;
      positions[index * 3 + 1] = marker.y;
      positions[index * 3 + 2] = marker.z;
      cells[index] = plan.cellByTargetId[target.id] ?? 0;
      scales[index] = discScale;
      color.toArray(colors, index * 3);
      opacities[index] = target.altitude < 0
        ? 0.4
        : target.blocked
          ? 0.8
          : 0.9;
    });

    const nextGeometry = new THREE.BufferGeometry();
    nextGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    nextGeometry.setAttribute(
      "aCell",
      new THREE.BufferAttribute(cells, 1),
    );
    nextGeometry.setAttribute(
      "aScale",
      new THREE.BufferAttribute(scales, 1),
    );
    nextGeometry.setAttribute(
      "aColor",
      new THREE.BufferAttribute(colors, 3),
    );
    nextGeometry.setAttribute(
      "aOpacity",
      new THREE.BufferAttribute(opacities, 1),
    );

    return nextGeometry;
  }, [targets, plan]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const uniforms = useMemo(
    () => ({
      uPixelRatio: { value: Math.max(1, dpr) },
      uMarkerSize: { value: markerPx },
      uColumns: { value: plan.columns },
      uRows: { value: plan.rows },
      uAtlas: { value: atlas },
    }),
    [dpr, markerPx, plan.columns, plan.rows, atlas],
  );

  if (targets.length === 0 || !atlas) return null;

  const selected =
    targets.find((target) => target.id === selectedTargetId) ?? null;
  const selectedMarker = selected
    ? horizonToVector(selected.altitude, selected.azimuth, TARGET_RADIUS)
    : null;

  return (
    <>
      {selected && selectedMarker && (
        <sprite
          position={[selectedMarker.x, selectedMarker.y, selectedMarker.z]}
          scale={[selectionSize, selectionSize, 1]}
          renderOrder={6}
        >
          <spriteMaterial
            map={targetSelectionTexture()}
            color="#d8b56f"
            transparent
            opacity={0.95}
            depthTest={false}
            depthWrite={false}
          />
        </sprite>
      )}

      <points
        geometry={geometry}
        frustumCulled={false}
        renderOrder={4}
        raycast={function (
          this: THREE.Points,
          raycaster: THREE.Raycaster,
          intersects: THREE.Intersection[],
        ) {
          const previousThreshold = raycaster.params.Points.threshold;

          raycaster.params.Points.threshold = hitRadius;
          THREE.Points.prototype.raycast.call(this, raycaster, intersects);
          raycaster.params.Points.threshold = previousThreshold;
        }}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          if (event.index === undefined) return;

          const target = targets[event.index];
          if (!target) return;

          event.stopPropagation();
          onSelectTarget(target.id);
        }}
      >
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={TARGET_VERTEX_SHADER}
          fragmentShader={TARGET_FRAGMENT_SHADER}
          transparent
          depthTest={false}
          depthWrite={false}
        />
      </points>

      {showLabels && (
        <TargetLabels
          targets={targets}
          fov={fov}
          selectedTargetId={selectedTargetId}
          onSelectTarget={onSelectTarget}
          highContrast={highContrastLabels}
        />
      )}
    </>
  );
}

function createLabelTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;

  const context = canvas.getContext("2d")!;
  context.font = "bold 72px ui-sans-serif, system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = color;
  context.fillText(text, 64, 68);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

/**
 * A quiet zenith marker so the overhead direction is identifiable without the
 * grid. It sits just below 90° so the label stays readable at the pole.
 */
function ZenithReference({ fov }: { fov: number }) {
  const viewportHeight = useThree((state) => state.size.height);
  const labelHeight = spriteWorldHeight({
    screenPx: 11,
    radius: SKY_DOME_RADIUS * 0.9,
    fovDegrees: fov,
    viewportHeight,
  });
  const label = useMemo(
    () =>
      createTextLabel("ZENITH", {
        color: "#8ea5bb",
        fontPx: 32,
        weight: 600,
      }),
    [],
  );

  useEffect(() => () => label.texture.dispose(), [label]);

  // Just off the pole: at exactly 90° the billboard has no stable up.
  const position = horizonToVector(86, 0, SKY_DOME_RADIUS * 0.9);

  return (
    <sprite
      position={[position.x, position.y, position.z]}
      scale={[labelHeight * label.aspect, labelHeight, 1]}
      renderOrder={6}
    >
      <spriteMaterial
        map={label.texture}
        transparent
        opacity={0.6}
        depthTest={false}
        depthWrite={false}
      />
    </sprite>
  );
}

function CardinalLabels({ fov }: { fov: number }) {
  const labelScale = 7 * fovScale(fov);
  const labels = useMemo(
    () =>
      CARDINALS.map((cardinal) => ({
        ...cardinal,
        texture: createLabelTexture(cardinal.label, cardinal.color),
        position: horizonToVector(
          5,
          cardinal.azimuth,
          SKY_DOME_RADIUS * 0.93,
        ),
      })),
    [],
  );

  useEffect(
    () => () => labels.forEach((label) => label.texture.dispose()),
    [labels],
  );

  return (
    <>
      {labels.map((label) => (
        <sprite
          key={label.label}
          position={[label.position.x, label.position.y, label.position.z]}
          scale={[labelScale, labelScale, 1]}
          renderOrder={6}
        >
          <spriteMaterial
            map={label.texture}
            transparent
            depthTest={false}
            depthWrite={false}
          />
        </sprite>
      ))}
    </>
  );
}

/**
 * Camera orientation is declarative: yaw and pitch become a quaternion for
 * the camera's −Z axis. In motion mode a sensor quaternion replaces those
 * angles, and this component smooths toward it once per frame without a React
 * render. Only the small HUD readout is pushed back into React, at ~10 Hz.
 */
function CameraOrientation({
  yaw,
  pitch,
  fov,
  motion,
  motionSmoothing,
}: CameraOrientationProps) {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null);
  const activeCamera = useThree((state) => state.camera);
  const set = useThree((state) => state.set);
  const invalidate = useThree((state) => state.invalidate);
  const size = useThree((state) => state.size);

  // A camera created as a scene child keeps aspect 1 unless it is told the
  // canvas shape, which stretches the whole dome on a wide screen.
  const aspect = size.height > 0 ? size.width / size.height : 1;

  const manualQuaternion = useMemo(
    () => yawPitchQuaternion(yaw, pitch),
    [yaw, pitch],
  );

  const motionActive = motion?.active ?? false;
  const targetRef = motion?.target;
  const onView = motion?.onView;
  const onViewRef = useRef(onView);

  useEffect(() => {
    onViewRef.current = onView;
  }, [onView]);

  const smoothedRef = useRef<SkyQuaternion>(manualQuaternion);
  const motionStartedRef = useRef(false);
  const hudElapsedRef = useRef(0);

  useEffect(() => {
    if (!motionActive) motionStartedRef.current = false;
  }, [motionActive]);

  useFrame((_, delta) => {
    if (!motionActive || !targetRef) return;

    const camera = cameraRef.current;
    const target = targetRef.current;

    // Permission can be granted before the first sensor reading arrives.
    if (!camera || !target) return;

    if (!motionStartedRef.current) {
      // Start from the sensor rather than sweeping across the sky from the
      // last manual view.
      smoothedRef.current = target;
      motionStartedRef.current = true;
    } else {
      smoothedRef.current = smoothQuaternion(
        smoothedRef.current,
        target,
        Math.min(delta, 0.25),
        motionSmoothing === undefined
          ? undefined
          : { timeConstantSeconds: motionSmoothing },
      );
    }

    const smoothed = smoothedRef.current;
    camera.quaternion.set(smoothed.x, smoothed.y, smoothed.z, smoothed.w);

    // 10 Hz is fast enough that the readout does not visibly trail the sky,
    // and slow enough that sensor motion does not re-render the scene.
    hudElapsedRef.current += delta;
    if (hudElapsedRef.current >= 0.1) {
      hudElapsedRef.current = 0;
      onViewRef.current?.(quaternionToView(smoothed));
    }
  });

  useEffect(() => {
    const camera = cameraRef.current;
    if (!camera) return;

    if (!motionActive) {
      camera.quaternion.set(
        manualQuaternion.x,
        manualQuaternion.y,
        manualQuaternion.z,
        manualQuaternion.w,
      );
    }

    if (camera.fov !== fov || camera.aspect !== aspect) {
      camera.fov = fov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }

    // Register the camera once; dragging only updates its orientation.
    if (activeCamera !== camera) {
      set({ camera });
    }

    invalidate();
  }, [manualQuaternion, motionActive, fov, aspect, activeCamera, set, invalidate]);

  return (
    <perspectiveCamera
      ref={cameraRef}
      position={[0, 0, 0]}
      near={0.1}
      far={SKY_DOME_RADIUS * 5}
    />
  );
}

/**
 * Scene contents only. The camera sits at the observer's position and looks
 * outward; positions are astronomy altitude/azimuth converted to EUS, never
 * calculated here.
 */
export default function SkyScene3D({
  yaw,
  pitch,
  fov,
  motion,
  stars,
  constellationSegments,
  targets,
  horizonSilhouette,
  targetPath,
  constellationLabels,
  showGrid,
  showEquatorialGrid,
  equatorialSegments,
  showHorizon,
  showStarNames,
  showObjectLabels,
  showConstellationLines,
  showConstellationNames,
  showGround,
  showCardinals,
  showZenith,
  equipmentFieldDegrees,
  starBrightnessScale,
  starSizeScale,
  starColor,
  highContrastLabels,
  motionSmoothing,
  selectedTargetId,
  selectedStarName,
  onSelectTarget,
  onSelectStar,
}: SkyScene3DProps) {
  return (
    <LabelCollisionProvider>
      <CameraOrientation
        yaw={yaw}
        pitch={pitch}
        fov={fov}
        motion={motion}
        motionSmoothing={motionSmoothing}
      />
      {equipmentFieldDegrees ? (
        <EquipmentFieldRing degrees={equipmentFieldDegrees} />
      ) : null}
      <SkyDome />
      {showGround && <GroundVeil />}
      {showGrid && <SkyGrid fov={fov} />}
      {showEquatorialGrid && (
        <EquatorialGrid segments={equatorialSegments} />
      )}
      {showConstellationLines && (
        <ConstellationLines segments={constellationSegments} />
      )}
      <StarField
        stars={stars}
        fov={fov}
        onSelectStar={onSelectStar}
        dimBelowHorizon={showGround}
        brightnessScale={starBrightnessScale}
        sizeScale={starSizeScale}
        useCatalogColor={starColor}
      />
      {(showStarNames || selectedStarName) && (
        <StarLabels
          stars={stars}
          fov={fov}
          selectedStarName={selectedStarName}
          onSelectStar={onSelectStar}
          highContrast={highContrastLabels}
        />
      )}
      {showConstellationNames && (
        <ConstellationNameLabels
          labels={constellationLabels}
          fov={fov}
          highContrast={highContrastLabels}
        />
      )}
      <TargetPathLine path={targetPath} />
      {showHorizon && (
        <HorizonSilhouetteMesh silhouette={horizonSilhouette} />
      )}
      <TargetField
        targets={targets}
        fov={fov}
        selectedTargetId={selectedTargetId}
        onSelectTarget={onSelectTarget}
        highContrastLabels={highContrastLabels}
        showLabels={showObjectLabels}
      />
      <HorizonRing />
      <HorizonTicks />
      {showCardinals && <CardinalLabels fov={fov} />}
      {showZenith && <ZenithReference fov={fov} />}
      {/* Runs after the camera and every label layer each frame, so the
          accepted label set matches the view the observer sees. */}
      <LabelCollisionFrame />
    </LabelCollisionProvider>
  );
}