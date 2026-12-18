/**
 * Renderer back-end helpers shared by the WebGL default and the opt-in WebGPU
 * path (see `docs/specs/webgpu-live-effects.md`).
 *
 * R3F types `state.gl` as `WebGLRenderer`. On the opt-in path it is a
 * `WebGPURenderer`, which has no `getContext()`, `capabilities` or
 * `webglcontextlost` events. The helpers here keep those differences in one
 * place; nothing in this module imports `three/webgpu`, so the default bundle
 * does not grow.
 */

import type { Scene } from 'three';

/** The query parameter that opts the live game into `WebGPURenderer`. */
export const RENDERER_QUERY = 'renderer';

export type RendererBackendRequest = 'webgl' | 'webgpu';

export function readRendererRequest(search: string): RendererBackendRequest {
  return new URLSearchParams(search).get(RENDERER_QUERY) === 'webgpu' ? 'webgpu' : 'webgl';
}

/** Structural view of the members that differ between the two renderers. */
interface RendererLike {
  readonly isWebGPURenderer?: boolean;
  readonly capabilities?: { getMaxAnisotropy(): number };
  getMaxAnisotropy?(): number;
}

export function isWebGPURenderer(renderer: unknown): boolean {
  return (
    typeof renderer === 'object' &&
    renderer !== null &&
    (renderer as RendererLike).isWebGPURenderer === true
  );
}

/** Largest supported anisotropic filtering level on either back end. */
export function getMaxAnisotropy(renderer: unknown): number {
  const like = renderer as RendererLike;
  if (typeof like.getMaxAnisotropy === 'function') return like.getMaxAnisotropy();
  return like.capabilities?.getMaxAnisotropy() ?? 1;
}

/** Clamps a preset anisotropy to what the renderer supports (at least 1). */
export function clampAnisotropy(requested: number, renderer: unknown): number {
  return Math.max(1, Math.min(requested, getMaxAnisotropy(renderer)));
}

/**
 * How the WebGPU renderer reaches the canvas. `direct` makes every material
 * write display colours as `WebGLRenderer` does without a composer (Low);
 * otherwise the scene goes through linear buffers (`webgpu/displayOutput.ts`).
 */
export interface DisplayOutput {
  run<T>(direct: boolean, scene: Scene, draw: () => T): T;
}

const displayOutputs = new WeakMap<object, DisplayOutput>();

export function registerDisplayOutput(renderer: object, output: DisplayOutput): void {
  displayOutputs.set(renderer, output);
}

/** Draws or compiles in the output mode of the current tier; plain `draw()` on WebGL. */
export function withDisplayOutput<T>(
  renderer: object,
  postProcessing: boolean,
  scene: Scene,
  draw: () => T,
): T {
  const output = displayOutputs.get(renderer);
  return output ? output.run(!postProcessing, scene, draw) : draw();
}

/**
 * WebGPU fallback state for this page session. When the opt-in renderer
 * cannot start, or its GPU device is lost, the live canvas switches to the
 * default WebGL renderer and stays on it until the page reloads.
 *
 * `remounts` changes only when the canvas itself must be replaced: a canvas
 * that already holds a WebGPU context cannot also give a WebGL one.
 */
export interface WebGPUFallbackState {
  readonly reason: string | null;
  readonly remounts: number;
}

let fallbackState: WebGPUFallbackState = { reason: null, remounts: 0 };
const fallbackListeners = new Set<() => void>();

export function getWebGPUFallback(): WebGPUFallbackState {
  return fallbackState;
}

export function subscribeWebGPUFallback(listener: () => void): () => void {
  fallbackListeners.add(listener);
  return () => fallbackListeners.delete(listener);
}

/** Records the first failure; later failures only add a remount when one is needed. */
export function recordWebGPUFallback(reason: string, options: { remount: boolean }): void {
  const next: WebGPUFallbackState = {
    reason: fallbackState.reason ?? reason,
    remounts: fallbackState.remounts + (options.remount ? 1 : 0),
  };
  if (next.reason === fallbackState.reason && next.remounts === fallbackState.remounts) return;
  fallbackState = next;
  console.warn(`[renderer] WebGPU unavailable, using WebGL: ${reason}`);
  for (const listener of fallbackListeners) listener();
}

/** Test helper: back to the initial state. */
export function resetWebGPUFallback(): void {
  fallbackState = { reason: null, remounts: 0 };
  for (const listener of fallbackListeners) listener();
}

/** The back end the live canvas should create now. */
export function resolveRendererBackend(
  search: string,
  fallback: WebGPUFallbackState,
): RendererBackendRequest {
  return readRendererRequest(search) === 'webgpu' && fallback.reason === null ? 'webgpu' : 'webgl';
}

/** WebGPU failed before it touched the canvas, so WebGL can still use the same canvas. */
export class WebGPUUnavailableError extends Error {
  override name = 'WebGPUUnavailableError';
}
