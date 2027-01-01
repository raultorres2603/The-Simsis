import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import { isWebGPURenderer } from '../settings/rendererBackend';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';
import {
  checkStaticMerge,
  mergeStaticMeshes,
  restoreStaticMerge,
  type StaticMergeResult,
} from './staticMerge';

/** How often the bake is checked against the React-owned sources. */
const CHECK_INTERVAL_SECONDS = 0.5;

/**
 * Batches the static meshes of its subtree into one draw per shared material
 * (TASK-049). See `staticMerge.ts` for what is merged.
 *
 * The bake runs in a layout effect after the children commit, so the first
 * painted frame (and the boot shader compile) already sees the batched scene.
 * A twice-a-second check rebuilds the bake when React changes a source; a
 * source that moves is treated as animated and stays a separate draw from then
 * on, so a swinging seat or a rotating sign never churns the batch.
 *
 * The tier's `staticMerge` flag turns the bake off (Low); the sources then
 * draw as they always did. WebGPU always bakes: each draw costs it more
 * processor time than it costs WebGL (TASK-105).
 */
export function StaticMerge({ children }: { children: ReactNode }) {
  const root = useRef<THREE.Group>(null);
  const bake = useRef<StaticMergeResult | null>(null);
  const animated = useRef(new WeakSet<THREE.Object3D>());
  const clock = useRef(0);
  const hasCostlyDraws = useThree((state) => isWebGPURenderer(state.gl));
  const enabled = useEffectiveGraphicsConfig().staticMerge || hasCostlyDraws;

  useLayoutEffect(() => {
    const group = root.current;
    if (!group || !enabled) return;
    bake.current = mergeStaticMeshes(group, animated.current);
    return () => {
      if (bake.current) restoreStaticMerge(bake.current);
      bake.current = null;
    };
  }, [enabled]);

  useFrame((_, delta) => {
    clock.current += Math.min(delta, 0.05);
    if (clock.current < CHECK_INTERVAL_SECONDS) return;
    clock.current = 0;
    const group = root.current;
    const current = bake.current;
    if (!group || !current) return;
    const { stale, moved } = checkStaticMerge(group, current, animated.current);
    if (!stale) return;
    for (const mesh of moved) animated.current.add(mesh);
    restoreStaticMerge(current);
    bake.current = mergeStaticMeshes(group, animated.current);
  });

  return (
    <group ref={root} name="static-merge-root">
      {children}
    </group>
  );
}
