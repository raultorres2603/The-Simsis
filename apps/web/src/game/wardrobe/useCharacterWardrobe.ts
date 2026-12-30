import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import type { BodySupport } from '../cloth/clothPart';
import { useGameStore } from '../../state/useGameStore';
import type { AttachmentFrames } from '../cosmetics/applyCosmetics';
import type { BodyPart } from '../makehuman/wornLooks';
import type { CharacterLook } from '../makehuman/useCharacterLook';
import { getAdaptiveLevel } from '../settings/useEffectiveGraphicsConfig';
import {
  CharacterWardrobe,
  wardrobeStructureKey,
  type WardrobeStepStats,
} from './characterWardrobe';
import { motionSchedulerFor, registerMotionClient, type MotionClient } from './motionScheduler';
import { getWardrobeQuality } from './wardrobeQuality';

export interface BodyRest {
  support: BodySupport;
  /** Height of the ground in the world. */
  ground: number;
  /** Lying down or getting up: the clothes follow the bones. */
  isTurning: boolean;
}

export interface CharacterWardrobeInput {
  readonly scene: THREE.Object3D;
  readonly look: CharacterLook;
  readonly frames: AttachmentFrames;
  readonly fitScale: number;
  readonly castShadow: boolean;
  readonly isLocal: boolean;
  /** Parts with nothing on (TASK-091). The files of what is off stay loaded, to put it on again at once. */
  readonly bare: ReadonlySet<BodyPart>;
}

/**
 * Builds the character's wardrobe in a layout effect. Call it after the tint
 * effect (the skin fill copies the tinted body) and before `useWarmCompile`,
 * passing the returned structure key as the warm-compile version.
 */
export function useCharacterWardrobe(input: CharacterWardrobeInput) {
  const { scene, look, frames, fitScale, castShadow, isLocal, bare } = input;
  const setting = useGameStore((state) => state.graphics);
  const quality = getWardrobeQuality(setting);
  const wardrobeRef = useRef<CharacterWardrobe | null>(null);
  const structure = useMemo(
    () =>
      `${look.complete}|${wardrobeStructureKey(look.appearance, look.equipment, quality, look.fitted)}`,
    [look, quality],
  );

  useLayoutEffect(() => {
    const wardrobe = new CharacterWardrobe({
      scene,
      appearance: look.appearance,
      equipment: look.equipment,
      fitted: look.fitted,
      frames,
      fitScale,
      quality,
      castShadow,
      isLocal,
      bare,
    });
    wardrobeRef.current = wardrobe;
    return () => {
      wardrobe.dispose();
      if (wardrobeRef.current === wardrobe) wardrobeRef.current = null;
    };
  }, [bare, castShadow, fitScale, frames, isLocal, look, quality, scene]);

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
  /** What the body rests on, written by the animation callback of the same frame. */
  resting: { readonly current: BodyRest },
): void {
  const clientRef = useRef<{ client: MotionClient; unregister: () => void } | null>(null);
  const schedulerRef = useRef<ReturnType<typeof motionSchedulerFor> | null>(null);
  const scratch = useRef<WardrobeStepStats>({ springSteps: 0 });
  const clothFrame = useRef({ delta: 0, support: 'feet' as BodyRest['support'], ground: 0 });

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
    // (a man/woman switch keeps this component but swaps the scene).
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
    wardrobe.update(Math.min(delta, 0.1), client.allowed, scheduler.budget, stats);
    client.stats.springJoints = wardrobe.springJoints;
    client.stats.clothParticles = wardrobe.clothParticles;
    client.stats.springSteps += stats.springSteps;
    if (wardrobe.clothParticles === 0) return;
    const started = performance.now();
    const frame = clothFrame.current;
    frame.delta = delta;
    frame.support = resting.current.support;
    frame.ground = resting.current.ground;
    client.stats.clothSteps += wardrobe.updateCloth(
      frame,
      client.clothAllowed && !resting.current.isTurning,
    );
    scheduler.spendCloth(performance.now() - started);
  });
}
