"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import {
  horizonToVector,
  viewDirection,
} from "@/lib/skyCoordinates";

export const SKY_DOME_RADIUS = 100;

const CARDINALS = [
  { azimuth: 0, label: "N", color: "#7dd3fc" },
  { azimuth: 90, label: "E", color: "#cbd5e1" },
  { azimuth: 180, label: "S", color: "#cbd5e1" },
  { azimuth: 270, label: "W", color: "#cbd5e1" },
];

interface SkyScene3DProps {
  yaw: number;
  pitch: number;
  fov: number;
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
    <lineLoop renderOrder={1}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#6b8bb0" transparent opacity={0.75} />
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
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#48627f" transparent opacity={0.55} />
    </lineSegments>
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

function CardinalLabels() {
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
          scale={[7, 7, 1]}
          renderOrder={2}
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
function CameraOrientation({ yaw, pitch, fov }: SkyScene3DProps) {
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
 * outward; positions are astronomy altitude/azimuth converted to EUN, never
 * calculated here.
 */
export default function SkyScene3D({ yaw, pitch, fov }: SkyScene3DProps) {
  return (
    <>
      <CameraOrientation yaw={yaw} pitch={pitch} fov={fov} />
      <SkyDome />
      <HorizonRing />
      <HorizonTicks />
      <CardinalLabels />
    </>
  );
}