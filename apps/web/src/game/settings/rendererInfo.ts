/**
 * Which engine draws the game and on which graphics card, for Settings (TASK-105). The live canvas
 * publishes it. It is shown and nothing else: not stored, sent or logged.
 *
 * `WEBGL_debug_renderer_info` can be absent, masked, or lost; every path
 * returns `null` rather than throwing.
 */

import { useSyncExternalStore } from 'react';
import type { WebGLRenderer } from 'three';
import type { AdapterInfo } from './gpuName';

/** The parts of `WebGPURenderer` that tell the graphics card. */
interface WebGPULike {
  readonly isWebGPURenderer: true;
  readonly backend: { readonly device?: { readonly adapterInfo?: AdapterInfo } | null };
}

type GlLike = Pick<WebGLRenderingContext, 'getExtension' | 'getParameter'> | null;

/**
 * Reads the unmasked renderer/vendor string from a WebGL context. Prefers
 * `UNMASKED_RENDERER_WEBGL`; falls back to `UNMASKED_VENDOR_WEBGL` if the
 * renderer is empty. Returns `null` when the extension, context, or strings
 * are unavailable.
 */
export function parseRendererLabel(gl: GlLike): string | null {
  if (!gl || typeof gl.getParameter !== 'function' || typeof gl.getExtension !== 'function') {
    return null;
  }

  let ext: { UNMASKED_RENDERER_WEBGL?: number; UNMASKED_VENDOR_WEBGL?: number } | null;
  try {
    ext = gl.getExtension('WEBGL_debug_renderer_info');
  } catch {
    return null;
  }

  if (!ext) return null;

  const rendererPname = ext.UNMASKED_RENDERER_WEBGL;
  const vendorPname = ext.UNMASKED_VENDOR_WEBGL;

  let renderer = '';
  if (typeof rendererPname === 'number') {
    try {
      const value = gl.getParameter(rendererPname);
      if (typeof value === 'string') renderer = value.trim();
    } catch {
      renderer = '';
    }
  }

  if (renderer) return renderer;

  if (typeof vendorPname === 'number') {
    try {
      const value = gl.getParameter(vendorPname);
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed) return trimmed;
      }
    } catch {
      // fall through to null
    }
  }

  return null;
}

/** The engine that is really drawing, and what it says about the graphics card. */
export type LiveEngine =
  | { readonly backend: 'webgl'; readonly label: string | null }
  | { readonly backend: 'webgpu'; readonly adapter: AdapterInfo | null };

/** `gl` is the renderer of the live canvas. */
export function readLiveEngine(gl: WebGLRenderer | WebGPULike): LiveEngine {
  if ('isWebGPURenderer' in gl) {
    return { backend: 'webgpu', adapter: gl.backend.device?.adapterInfo ?? null };
  }
  try {
    return { backend: 'webgl', label: parseRendererLabel(gl.getContext()) };
  } catch {
    return { backend: 'webgl', label: null };
  }
}

let liveEngine: LiveEngine | null = null;
const listeners = new Set<() => void>();

export function publishLiveEngine(engine: LiveEngine | null): void {
  liveEngine = engine;
  for (const listener of listeners) listener();
}

export function subscribeLiveEngine(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLiveEngine(): LiveEngine | null {
  return liveEngine;
}

/** One line for the development overlays. */
export function getLiveEngineLabel(): string | null {
  if (!liveEngine) return null;
  if (liveEngine.backend === 'webgl') return liveEngine.label;
  const { vendor, architecture } = liveEngine.adapter ?? {};
  return ['webgpu', vendor, architecture].filter(Boolean).join(' ');
}

export function useLiveEngine(): LiveEngine | null {
  return useSyncExternalStore(subscribeLiveEngine, getLiveEngine);
}
