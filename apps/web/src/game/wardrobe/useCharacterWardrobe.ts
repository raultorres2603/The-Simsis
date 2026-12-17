import type { Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import type { AttachmentFrames } from '../cosmetics/applyCosmetics';
import { getAdaptiveLevel } from '../settings/useEffectiveGraphicsConfig';
import {
  CharacterWardrobe,
  wardrobeStructureKey,
  type WardrobeStepStats,
} from './characterWardrobe';
import { motionSchedulerFor, registerMotionClient, type MotionClient } from './motionScheduler';
import { getWardrobeQuality } from './wardrobeQuality';

export interface CharacterWardrobeInput {
  readonly scene: THREE.Object3D;
  readonly appearance: AvatarAppearance;
  readonly equipment: Equipment;
  readonly frames: AttachmentFrames;
  readonly fitScale: number;
  readonly castShadow: boolean;
}

/**
 * Builds the character's wardrobe in a layout effect. Call it after the tint
 * effect (the skin fill copies the tinted body) and before `useWarmCompile`,
 * passing the returned structure key as the warm-compile version.
 */
export function useCharacterWardrobe(input: CharacterWardrobeInput) {
  const { scene, appearance, equipment, frames, fitScale, castShadow } = input;
  const setting = useGameStore((state) => state.graphics);
  const quality = getWardrobeQuality(setting);
  const wardrobeRef = useRef<CharacterWardrobe | null>(null);
  const structure = useMemo(
    () => wardrobeStructureKey(appearance, equipment, quality),
    [appearance, equipment, quality],
  );

  useLayoutEffect(() => {
    const wardrobe = new CharacterWardrobe({
      scene,
      appearance,
      equipment,
      frames,
      fitScale,
      quality,
      castShadow,
    });
    wardrobeRef.current = wardrobe;
    return () => {
      wardrobe.dispose();
      if (wardrobeRef.current === wardrobe) wardrobeRef.current = null;
    };
  }, [appearance, castShadow, equipment, fitScale, frames, quality, scene]);

  return { wardrobeRef, structure };
}

/**
 * Secondary motion for one character. Declare it after the animation frame
 * callback: it reads the pose the mixer and overlays just wrote.
 */
export function useWardrobeMotion(
  wardrobeRef: { readonly current: CharacterWardrobe | null },
  anchor: { readonly current: THREE.Object3D | null },
  local: boolean,
  active: boolean,
): void {
  const clientRef = useRef<{ client: MotionClient; unregister: () => void } | null>(null);
  const schedulerRef = useRef<ReturnType<typeof motionSchedulerFor> | null>(null);
  const scratch = useRef<WardrobeStepStats>({ springSteps: 0, clothSteps: 0 });

  useEffect(
    () => () => {
      clientRef.current?.unregister();
      clientRef.current = null;
    },
    [],
  );

  useFrame((state, delta) => {
    const wardrobe = wardrobeRef.current;
    const object = anchor.current;
    if (!wardrobe || !object) return;
    const scheduler = motionSchedulerFor(state.camera);
    // Re-register when the camera's scheduler or the character scene changes
    // (a Remy/Kate switch keeps this component but swaps the scene).
    if (
      schedulerRef.current !== scheduler ||
      !clientRef.current ||
      clientRef.current.client.object !== object
    ) {
      clientRef.current?.unregister();
      clientRef.current = registerMotionClient(scheduler, object, local);
      schedulerRef.current = scheduler;
    }
    if (!active) return;
    scheduler.refresh(
      state.camera,
      state.clock.elapsedTime,
      useGameStore.getState().graphics,
      getAdaptiveLevel(),
    );
    const client = clientRef.current.client;
    const stats = scratch.current;
    stats.springSteps = 0;
    stats.clothSteps = 0;
    wardrobe.update(Math.min(delta, 0.1), client.allowed, scheduler.budget, stats);
    client.stats.springJoints = wardrobe.springJoints;
    client.stats.clothParticles = wardrobe.clothParticles;
    client.stats.clothDrape = wardrobe.clothDrape;
    client.stats.springSteps += stats.springSteps;
    client.stats.clothSteps += stats.clothSteps;
  });
}
