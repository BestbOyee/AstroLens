"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { ConstellationLabel } from "@/lib/constellationLabels";
import { buildSkyGrid } from "@/lib/skyGrid";
import { selectLabeledStars } from "@/lib/starLabels";
import {
  horizonToVector,
  viewDirection,
} from "@/lib/skyCoordinates";
import type { SkyConstellationSegment, SkyStar, SkyTarget } from "@/lib/skyScene";
import type {
  HorizonSilhouette,
  HorizonSilhouetteSample,
} from "@/lib/skyHorizonSilhouette";

export const SKY_DOME_RADIUS = 100;

const STAR_RADIUS = SKY_DOME_RADIUS * 0.96;
const CONSTELLATION_RADIUS = SKY_DOME_RADIUS * 0.955;
const STAR_LABEL_RADIUS = SKY_DOME_RADIUS * 0.95;
const TARGET_RADIUS = SKY_DOME_RADIUS * 0.965;
const TARGET_LABEL_RADIUS = SKY_DOME_RADIUS * 0.94;
const HORIZON_SILHOUETTE_RADIUS = SKY_DOME_RADIUS * 0.99;
const HORIZON_EDGE_RADIUS = SKY_DOME_RADIUS * 0.991;
const SKY_GRID_RADIUS = SKY_DOME_RADIUS * 0.999;

const HORIZON_SOURCE_COLORS: Record<
  HorizonSilhouetteSample["source"],
  string
> = {
  measured: "#22d3ee",
  interpolated: "#38bdf8",
  bounded: "#a78bfa",
  constant: "#38bdf8",
  none: "#475569",
};
const REFERENCE_FOV = 75;

/** Keeps point symbols and labels a stable screen size as the FOV changes. */
function fovScale(fov: number): number {
  return (
    Math.tan((fov * Math.PI) / 360) /
    Math.tan((REFERENCE_FOV * Math.PI) / 360)
  );
}

const CARDINALS = [
  { azimuth: 0, label: "N", color: "#7dd3fc" },
  { azimuth: 90, label: "E", color: "#cbd5e1" },
  { azimuth: 180, label: "S", color: "#cbd5e1" },
  { azimuth: 270, label: "W", color: "#cbd5e1" },
];

interface CameraOrientationProps {
  yaw: number;
  pitch: number;
  fov: number;
}

interface SkyScene3DProps extends CameraOrientationProps {
  stars: SkyStar[];
  constellationSegments: SkyConstellationSegment[];
  targets: SkyTarget[];
  horizonSilhouette: HorizonSilhouette;
  constellationLabels: ConstellationLabel[];
  showGrid: boolean;
  showStarNames: boolean;
  showConstellationNames: boolean;
  onSelectTarget: (id: string) => void;
}

function createDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 256;

  const context = canvas.getContext("2d")!;
  const gradient = context.createLinearGradient(0, 0, 0, 256);

  gradient.addColorStop(0, "#02040a");
  gradient.addColorStop(0.36, "#06101f");
  gradient.addColorStop(0.48, "#102338");
  gradient.addColorStop(0.5, "#1d3550");
  gradient.addColorStop(0.505, "#0a1320");
  gradient.addColorStop(0.56, "#03060b");
  gradient.addColorStop(1, "#010204");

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

function SkyGrid() {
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

  return (
    <lineSegments renderOrder={0}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial
        color="#93b4d4"
        transparent
        opacity={0.28}
        depthTest={false}
        depthWrite={false}
      />
    </lineSegments>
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
        color="#6b8bb0"
        transparent
        opacity={0.75}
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
        color="#48627f"
        transparent
        opacity={0.55}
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
          color="#081522"
          side={THREE.DoubleSide}
          transparent
          opacity={0.97}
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
          opacity={0.9}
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
            color="#cbd5e1"
            transparent
            opacity={0.45}
            depthTest={false}
            depthWrite={false}
          />
        </lineSegments>
      )}
    </>
  );
}

function createStarTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;

  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);

  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.22, "rgba(255, 255, 255, 0.98)");
  gradient.addColorStop(0.45, "rgba(219, 234, 254, 0.35)");
  gradient.addColorStop(1, "rgba(219, 234, 254, 0)");

  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Stars arrive as horizontal positions from the shared scene model. Only the
 * EUS conversion happens here; the renderer never calculates star positions.
 */
function StarField({ stars, fov }: { stars: SkyStar[]; fov: number }) {
  const texture = useMemo(() => createStarTexture(), []);
  const scale = fovScale(fov);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <>
      {stars.map((star) => {
        const position = horizonToVector(
          star.altitude,
          star.azimuth,
          STAR_RADIUS,
        );
        const size =
          Math.max(1, 2.8 - star.magnitude * 0.4) * scale;

        return (
          <sprite
            key={star.name}
            position={[position.x, position.y, position.z]}
            scale={[size, size, 1]}
            renderOrder={1}
          >
            <spriteMaterial
              map={texture}
              color={star.magnitude < 1.2 ? "#ffffff" : "#bfdbfe"}
              transparent
              opacity={star.magnitude > 3 ? 0.7 : 0.95}
              depthTest={false}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </sprite>
        );
      })}
    </>
  );
}

const starLabelTextures = new Map<string, THREE.CanvasTexture>();

function getStarLabelTexture(name: string): THREE.CanvasTexture {
  const cached = starLabelTextures.get(name);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;

  const context = canvas.getContext("2d")!;
  context.font = "600 40px ui-sans-serif, system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.strokeStyle = "rgba(2, 6, 23, 0.92)";
  context.lineWidth = 5;
  context.strokeText(name, 256, 66);
  context.fillStyle = "#e2e8f0";
  context.fillText(name, 256, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  starLabelTextures.set(name, texture);

  return texture;
}

/**
 * Optional names for the brightest visible stars. renderOrder 1 keeps labels
 * under the silhouette fill, so a star hidden by the measured horizon cannot
 * leave its name floating over the terrain.
 */
function StarLabels({ stars, fov }: { stars: SkyStar[]; fov: number }) {
  const labeled = useMemo(() => selectLabeledStars(stars), [stars]);
  const labelWidth = 18 * fovScale(fov);

  return (
    <>
      {labeled.map((star) => {
        const position = horizonToVector(
          Math.min(90, star.altitude + 2.5),
          star.azimuth,
          STAR_LABEL_RADIUS,
        );

        return (
          <sprite
            key={star.name}
            position={[position.x, position.y, position.z]}
            scale={[labelWidth, labelWidth / 4, 1]}
            renderOrder={1}
          >
            <spriteMaterial
              map={getStarLabelTexture(star.name)}
              transparent
              opacity={0.9}
              depthTest={false}
              depthWrite={false}
            />
          </sprite>
        );
      })}
    </>
  );
}

const constellationLabelTextures = new Map<string, THREE.CanvasTexture>();

function getConstellationLabelTexture(name: string): THREE.CanvasTexture {
  const cached = constellationLabelTextures.get(name);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;

  const context = canvas.getContext("2d")!;
  context.font = "600 38px ui-sans-serif, system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.strokeStyle = "rgba(2, 6, 23, 0.92)";
  context.lineWidth = 5;
  context.strokeText(name, 256, 66);
  context.fillStyle = "#93c5fd";
  context.fillText(name, 256, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  constellationLabelTextures.set(name, texture);

  return texture;
}

function ConstellationNameLabels({
  labels,
  fov,
}: {
  labels: ConstellationLabel[];
  fov: number;
}) {
  const labelWidth = 22 * fovScale(fov);

  return (
    <>
      {labels.map((label) => {
        const position = horizonToVector(
          Math.min(90, label.altitude + 1.5),
          label.azimuth,
          SKY_DOME_RADIUS * 0.93,
        );

        return (
          <sprite
            key={label.name}
            position={[position.x, position.y, position.z]}
            scale={[labelWidth, labelWidth / 4, 1]}
            renderOrder={1}
          >
            <spriteMaterial
              map={getConstellationLabelTexture(label.name)}
              transparent
              opacity={0.72}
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
        color="#6d91c4"
        transparent
        opacity={0.5}
        depthTest={false}
        depthWrite={false}
      />
    </lineSegments>
  );
}

const targetLabelTextures = new Map<string, THREE.CanvasTexture>();

function getTargetLabelTexture(name: string): THREE.CanvasTexture {
  const cached = targetLabelTextures.get(name);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;

  const context = canvas.getContext("2d")!;
  context.font = "600 44px ui-sans-serif, system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.strokeStyle = "rgba(2, 6, 23, 0.92)";
  context.lineWidth = 6;
  context.strokeText(name, 256, 66);
  context.fillStyle = "#ffffff";
  context.fillText(name, 256, 66);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  targetLabelTextures.set(name, texture);

  return texture;
}

function createTargetMarkerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;

  const context = canvas.getContext("2d")!;
  context.strokeStyle = "#ffffff";
  context.lineWidth = 5;
  context.beginPath();
  context.arc(32, 32, 18, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(32, 32, 3, 0, Math.PI * 2);
  context.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Catalog objects above the mathematical horizon. Blocked objects stay
 * visible and turn amber instead of being removed. Labels sit slightly above
 * the marker so they do not cover it.
 */
function TargetField({
  targets,
  fov,
  onSelectTarget,
}: {
  targets: SkyTarget[];
  fov: number;
  onSelectTarget: (id: string) => void;
}) {
  const markerTexture = useMemo(() => createTargetMarkerTexture(), []);
  const scale = fovScale(fov);
  const markerSize = 3.4 * scale;
  const markerHitSize = 11 * scale;
  const labelWidth = 30 * scale;

  useEffect(() => () => markerTexture.dispose(), [markerTexture]);

  return (
    <>
      {targets.map((target) => {
        const marker = horizonToVector(
          target.altitude,
          target.azimuth,
          TARGET_RADIUS,
        );
        const label = horizonToVector(
          Math.min(90, target.altitude + 3.5),
          target.azimuth,
          TARGET_LABEL_RADIUS,
        );
        const color = target.blocked ? "#fde68a" : "#7dd3fc";

        return (
          <group
            key={target.id}
            onClick={(event) => {
              event.stopPropagation();
              onSelectTarget(target.id);
            }}
          >
            <sprite
              position={[marker.x, marker.y, marker.z]}
              scale={[markerHitSize, markerHitSize, 1]}
              renderOrder={4}
            >
              <spriteMaterial
                transparent
                opacity={0}
                depthTest={false}
                depthWrite={false}
              />
            </sprite>
            <sprite
              position={[marker.x, marker.y, marker.z]}
              scale={[markerSize, markerSize, 1]}
              renderOrder={4}
            >
              <spriteMaterial
                map={markerTexture}
                color={color}
                transparent
                opacity={target.blocked ? 0.85 : 0.95}
                depthTest={false}
                depthWrite={false}
              />
            </sprite>
            <sprite
              position={[label.x, label.y, label.z]}
              scale={[labelWidth, labelWidth / 4, 1]}
              renderOrder={5}
            >
              <spriteMaterial
                map={getTargetLabelTexture(target.name)}
                color={color}
                transparent
                opacity={0.95}
                depthTest={false}
                depthWrite={false}
              />
            </sprite>
          </group>
        );
      })}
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
 * Camera orientation is declarative: the look direction is converted to a
 * rotation matrix for the camera's −Z axis and handed to the camera. Nothing
 * mutates the Three camera object from React code.
 */
function CameraOrientation({ yaw, pitch, fov }: CameraOrientationProps) {
  const cameraRef = useRef<THREE.PerspectiveCamera>(null);
  const activeCamera = useThree((state) => state.camera);
  const set = useThree((state) => state.set);
  const invalidate = useThree((state) => state.invalidate);

  const quaternion = useMemo(() => {
    const direction = viewDirection(yaw, pitch);
    const matrix = new THREE.Matrix4().lookAt(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(direction.x, direction.y, direction.z),
      new THREE.Vector3(0, 1, 0),
    );

    return new THREE.Quaternion().setFromRotationMatrix(matrix);
  }, [yaw, pitch]);

  useEffect(() => {
    const camera = cameraRef.current;
    if (!camera) return;

    camera.quaternion.copy(quaternion);

    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // Register the camera once; dragging only updates its orientation.
    if (activeCamera !== camera) {
      set({ camera });
    }

    invalidate();
  }, [quaternion, fov, activeCamera, set, invalidate]);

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
  stars,
  constellationSegments,
  targets,
  horizonSilhouette,
  constellationLabels,
  showGrid,
  showStarNames,
  showConstellationNames,
  onSelectTarget,
}: SkyScene3DProps) {
  return (
    <>
      <CameraOrientation yaw={yaw} pitch={pitch} fov={fov} />
      <SkyDome />
      {showGrid && <SkyGrid />}
      <ConstellationLines segments={constellationSegments} />
      <StarField stars={stars} fov={fov} />
      {showStarNames && <StarLabels stars={stars} fov={fov} />}
      {showConstellationNames && (
        <ConstellationNameLabels
          labels={constellationLabels}
          fov={fov}
        />
      )}
      <HorizonSilhouetteMesh silhouette={horizonSilhouette} />
      <TargetField
        targets={targets}
        fov={fov}
        onSelectTarget={onSelectTarget}
      />
      <HorizonRing />
      <HorizonTicks />
      <CardinalLabels fov={fov} />
    </>
  );
}