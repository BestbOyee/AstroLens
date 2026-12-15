"use client";

import { createContext, useContext, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  LABEL_COLLISION_PADDING_PX,
  resolveLabelCollisions,
  type ScreenLabelInput,
} from "@/lib/labelCollision";

/**
 * One label as seen from the dome's camera. The label layers register a
 * getter and an apply callback, so the manager can decide visibility once per
 * frame across every layer: a target name can yield to a brighter star name,
 * and the selected object's name always stays.
 */
export interface CollisionLabel {
  id: string;
  /** World-space anchor in the dome. */
  position: { x: number; y: number; z: number };
  widthPx: number;
  heightPx: number;
  priority: number;
  pinned?: boolean;
}

export interface LabelLayer {
  getLabels: () => readonly CollisionLabel[];
  apply: (visible: ReadonlySet<string>) => void;
}

interface LabelCollisionRegistry {
  providers: Set<LabelLayer>;
  /** Last accepted label ids, so a newly registered layer starts in sync. */
  getLastVisible: () => ReadonlySet<string> | null;
  setLastVisible: (visible: ReadonlySet<string>) => void;
  register: (provider: LabelLayer) => () => void;
}

/**
 * The registry lives once per dome. Its layers are registered from effects and
 * read inside the frame loop, never during render, so it is not React state.
 */
function createLabelCollisionRegistry(): LabelCollisionRegistry {
  const providers = new Set<LabelLayer>();
  let lastVisible: ReadonlySet<string> | null = null;

  return {
    providers,
    getLastVisible: () => lastVisible,
    setLastVisible: (visible) => {
      lastVisible = visible;
    },
    register(provider) {
      providers.add(provider);

      if (lastVisible) {
        provider.apply(lastVisible);
      }

      return () => {
        providers.delete(provider);
      };
    },
  };
}

const LabelCollisionContext = createContext<LabelCollisionRegistry | null>(
  null,
);

/**
 * Wrap the scene's label layers and mount `LabelCollisionFrame` after them.
 * The manager is display-only: it never changes a star or object position.
 */
export function LabelCollisionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [registry] = useState(createLabelCollisionRegistry);

  return (
    <LabelCollisionContext.Provider value={registry}>
      {children}
    </LabelCollisionContext.Provider>
  );
}

export function useLabelCollision(): LabelCollisionRegistry {
  const registry = useContext(LabelCollisionContext);

  if (!registry) {
    throw new Error(
      "Label layers must sit inside LabelCollisionProvider.",
    );
  }

  return registry;
}

/**
 * Resolve label overlaps once per frame. Mount it after the camera driver and
 * every label layer, because R3F runs frame callbacks in mount order and the
 * camera quaternion must already reflect this frame.
 *
 * Labels are projected to CSS pixels at their real sprite size, so the result
 * matches what the observer sees. Off-screen and behind-the-camera labels are
 * dropped before collision, and labels only re-apply when the accepted set
 * changes, so dragging does not rebuild instance attributes every frame.
 */
export function LabelCollisionFrame() {
  const registry = useContext(LabelCollisionContext);
  const projected = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);
  const signatureRef = useRef<string | null>(null);

  useFrame(({ camera, size }) => {
    if (!registry) return;

    const inputs: ScreenLabelInput[] = [];

    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);

    for (const provider of registry.providers) {
      for (const label of provider.getLabels()) {
        const toX = label.position.x - camera.position.x;
        const toY = label.position.y - camera.position.y;
        const toZ = label.position.z - camera.position.z;

        if (toX * forward.x + toY * forward.y + toZ * forward.z <= 0) {
          continue;
        }

        projected
          .set(label.position.x, label.position.y, label.position.z)
          .project(camera);

        const x = (projected.x * 0.5 + 0.5) * size.width;
        const y = (-projected.y * 0.5 + 0.5) * size.height;
        const margin = Math.max(label.widthPx, label.heightPx);

        if (
          x < -margin ||
          x > size.width + margin ||
          y < -margin ||
          y > size.height + margin
        ) {
          continue;
        }

        inputs.push({
          id: label.id,
          x,
          y,
          width: label.widthPx,
          height: label.heightPx,
          priority: label.priority,
          pinned: label.pinned,
        });
      }
    }

    const visible = resolveLabelCollisions(
      inputs,
      LABEL_COLLISION_PADDING_PX,
    );
    registry.setLastVisible(visible);
    const signature = [...visible].sort().join("|");

    if (signature === signatureRef.current) return;
    signatureRef.current = signature;

    for (const provider of registry.providers) {
      provider.apply(visible);
    }
  });

  return null;
}
