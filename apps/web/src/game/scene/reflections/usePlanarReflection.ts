/**
 * R3F driver for one selective planar reflector (TASK-058).
 *
 * The caller owns the uniforms (`useState(createPlanarReflectionUniforms)`), so
 * materials can be patched in a `useMemo` before this hook runs. The reflector (and its single
 * render target) lives only while the effective `size` is above 0; an adaptive
 * `reflection-off` rung or a preset change disposes it and the shader falls
 * back to the environment map through `uPrActive`, without a recompile.
 *
 * The update runs at priority -1, before the scene render (priority 1) and the
 * composer (priority 2), so it never takes over the render loop.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { PlanarReflector, type PlanarReflectionUniforms } from './planarReflection';

export interface PlanarReflectionOptions {
  /** Shared uniforms of every surface on this plane; keep the reference stable. */
  readonly uniforms: PlanarReflectionUniforms;
  /** World height of the reflecting plane. */
  readonly height: number;
  /** World bounds of the reflecting surfaces. Keep the reference stable. */
  readonly bounds: THREE.Box3;
  /** Longest side of the target in pixels; 0 disables the reflector. */
  readonly size: number;
  /** Render every Nth frame (1 = every frame). */
  readonly interval: number;
  /** Materials of the reflecting surfaces; hidden while the reflection renders. */
  readonly hidden: readonly THREE.Material[];
}

export function usePlanarReflection(options: PlanarReflectionOptions): void {
  const { uniforms, height, bounds, size, interval, hidden } = options;
  const reflector = useRef<PlanarReflector | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    // Off: the previous reflector's cleanup already set `uPrActive` to 0.
    if (!(size > 0)) return;
    const instance = new PlanarReflector({ height, bounds, size, uniforms });
    reflector.current = instance;
    frame.current = 0;
    return () => {
      instance.dispose();
      if (reflector.current === instance) reflector.current = null;
    };
  }, [height, bounds, size, uniforms]);

  useFrame((state) => {
    const current = reflector.current;
    if (!current) return;
    const step = Math.max(1, Math.floor(interval));
    const index = frame.current;
    frame.current = (index + 1) % step;
    if (index !== 0) return;
    current.update(state.gl, state.scene, state.camera, hidden);
  }, -1);
}
