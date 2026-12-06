/**
 * Renderer detection and external store for the GPU label.
 *
 * `parseRendererLabel` reads `WEBGL_debug_renderer_info` from a live WebGL2
 * context. The result is stored in a module-level external store and consumed
 * by `useRendererLabel` via `useSyncExternalStore`. The label is informational,
 * is not persisted, and is never sent over the network.
 *
 * `WEBGL_debug_renderer_info` can be absent, masked, or lost; every path
 * returns `null` rather than throwing.
 */

import { useSyncExternalStore } from 'react';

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

// ---------------------------------------------------------------------------
// External store: module-level, single primitive value, notifies on change.
// ---------------------------------------------------------------------------

let currentLabel: string | null = null;
const listeners = new Set<() => void>();

export function publishRendererLabel(label: string | null): void {
  if (currentLabel === label) return;
  currentLabel = label;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Swallow listener errors; the store must remain stable.
    }
  }
}

export function subscribeRendererLabel(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRendererLabelSnapshot(): string | null {
  return currentLabel;
}

/**
 * React hook for the current renderer label. Uses `useSyncExternalStore` with
 * the same snapshot for server and client; this is a client-only app, but the
 * pattern must not read a browser global during render.
 */
export function useRendererLabel(): string | null {
  return useSyncExternalStore(subscribeRendererLabel, getRendererLabelSnapshot, () => null);
}
