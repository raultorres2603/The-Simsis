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
