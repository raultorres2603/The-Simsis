/**
 * Renderer back-end helpers shared by both engines, and the choice between them (TASK-105).
 *
 * Automatic asks for WebGPU first and has WebGL 2 as the way out. R3F types `state.gl` as `WebGLRenderer`; with WebGPU it is a `WebGPURenderer`, which has no
 * `getContext()`, `capabilities` or `webglcontextlost` events. The helpers here
 * keep those differences in one place; nothing in this module imports
 * `three/webgpu`, so who plays with WebGL does not download it.
 */

import type { Scene } from 'three';

export type RendererBackend = 'webgl' | 'webgpu';

export const RENDERER_PREFERENCES = ['auto', 'webgpu', 'webgl'] as const;
export type RendererPreference = (typeof RENDERER_PREFERENCES)[number];

/** WebGPU did not pass the limits of TASK-105, so the player has to choose it. `auto` makes it the default. */
export const DEFAULT_RENDERER_PREFERENCE: RendererPreference = 'webgl';

export function isRendererPreference(value: unknown): value is RendererPreference {
  return (RENDERER_PREFERENCES as readonly unknown[]).includes(value);
}

/** The engine that `?renderer=` forces, for tests. It wins over the setting and the memory. */
export function readForcedRenderer(search: string): RendererBackend | null {
  const value = new URLSearchParams(search).get('renderer');
  return value === 'webgpu' || value === 'webgl' ? value : null;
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

/** Why the game draws with WebGL although WebGPU was wanted. Settings explains each one. */
export type WebGPUFailureReason =
  | 'no-webgpu'
  | 'no-adapter'
  | 'software'
  /** It failed in the last sessions (`rendererHealth.ts`). */
  | 'remembered'
  | 'download'
  | 'slow'
  | 'failed'
  | 'lost';

/** These do not change while the page is open, so there is nothing to try again. */
const PERMANENT: ReadonlySet<WebGPUFailureReason> = new Set([
  'no-webgpu',
  'no-adapter',
  'software',
]);

export class WebGPUFailure extends Error {
  override name = 'WebGPUFailure';
  readonly reason: WebGPUFailureReason;

  constructor(reason: WebGPUFailureReason, message: string) {
    super(message);
    this.reason = reason;
  }
}

/**
 * WebGPU fallback state for this page session. When WebGPU cannot start, or its
 * device is lost, the live canvas switches to WebGL and stays on it until the
 * page reloads or the player chooses an engine.
 *
 * `remounts` changes only when the canvas itself must be replaced: a canvas
 * keeps the type of its first context.
 */
export interface WebGPUFallbackState {
  readonly reason: WebGPUFailureReason | null;
  readonly remounts: number;
}

const INITIAL_STATE: WebGPUFallbackState = { reason: null, remounts: 0 };
let fallbackState = INITIAL_STATE;
const fallbackListeners = new Set<() => void>();

function setFallback(next: WebGPUFallbackState): void {
  if (next.reason === fallbackState.reason && next.remounts === fallbackState.remounts) return;
  fallbackState = next;
  for (const listener of fallbackListeners) listener();
}

export function getWebGPUFallback(): WebGPUFallbackState {
  return fallbackState;
}

export function subscribeWebGPUFallback(listener: () => void): () => void {
  fallbackListeners.add(listener);
  return () => fallbackListeners.delete(listener);
}

/** Records the first failure; later failures only add a remount when one is needed. */
export function recordWebGPUFallback(failure: WebGPUFailure, options: { remount: boolean }): void {
  console.warn(`[renderer] Using WebGL: ${failure.message}`);
  setFallback({
    reason: fallbackState.reason ?? failure.reason,
    remounts: fallbackState.remounts + (options.remount ? 1 : 0),
  });
}

/**
 * The player chose another engine: tries WebGPU again if it may work, and replaces the canvas if
 * the engine changes.
 */
export function changeRendererPreference(
  search: string,
  from: RendererPreference,
  to: RendererPreference,
): void {
  const { reason, remounts } = fallbackState;
  const isWorthTrying = to !== 'webgl' && reason !== null && !PERMANENT.has(reason);
  const next = { reason: isWorthTrying ? null : reason, remounts };
  const isOther =
    resolveRendererBackend(search, from, fallbackState) !==
    resolveRendererBackend(search, to, next);
  setFallback(isOther ? { ...next, remounts: remounts + 1 } : next);
}

/** Test helper: back to the initial state. */
export function resetWebGPUFallback(): void {
  setFallback(INITIAL_STATE);
}

/** The back end the live canvas should create now. */
export function resolveRendererBackend(
  search: string,
  preference: RendererPreference,
  fallback: WebGPUFallbackState,
): RendererBackend {
  if (fallback.reason !== null) return 'webgl';
  return readForcedRenderer(search) ?? (preference === 'webgl' ? 'webgl' : 'webgpu');
}
