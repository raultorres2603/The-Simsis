/**
 * The live canvas's `gl` prop (see `docs/specs/webgpu-live-effects.md`).
 *
 * WebGL is the default. With `?renderer=webgpu` the factory lazily loads the
 * WebGPU renderer and, when that fails, still hands R3F a working WebGL
 * renderer: R3F turns a rejected factory into a render error, which would take
 * down the game screen.
 *
 * - The WebGPU code failed to load, or WebGPU is unavailable before the canvas
 *   was touched: WebGL starts on the same canvas.
 * - The WebGPU start failed after it touched the canvas (a canvas keeps its
 *   first context type), or the device is lost later: the failure is recorded
 *   with a remount, `GameCanvas` replaces the canvas, and the new one uses WebGL.
 *   Until then a renderer on a detached canvas keeps R3F's setup from failing.
 */
import { WebGLRenderer } from 'three';
import type { CanvasProps } from '@react-three/fiber';
import { WebGPUUnavailableError, recordWebGPUFallback } from './settings/rendererBackend';
// Type-only: the WebGPU chunk still loads lazily.
import type { createLiveRenderer } from './webgpu/createLiveRenderer';

type PowerPreference = 'high-performance' | 'low-power';
type CreateLiveRenderer = typeof createLiveRenderer;

export interface RendererDefaults {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly powerPreference?: PowerPreference;
  readonly antialias?: boolean;
  readonly alpha?: boolean;
}

/** Loads the WebGPU renderer chunk; replaced in tests. */
export type LoadWebGPU = () => Promise<{ createLiveRenderer: CreateLiveRenderer }>;

/** Builds a WebGL renderer with the same options R3F's default path uses. */
export type CreateWebGL = (options: RendererDefaults) => WebGLRenderer;

export interface FactoryEnvironment {
  readonly load: LoadWebGPU;
  readonly webgl: CreateWebGL;
  /** A canvas outside the page, for the renderer that lives until the remount. */
  readonly detachedCanvas: () => HTMLCanvasElement | OffscreenCanvas;
}

const browserEnvironment: FactoryEnvironment = {
  load: () => import('./webgpu/createLiveRenderer'),
  webgl: (options) => new WebGLRenderer(options),
  detachedCanvas: () => document.createElement('canvas'),
};

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createWebGPUFactory(
  powerPreference: PowerPreference,
  { load, webgl, detachedCanvas }: FactoryEnvironment = browserEnvironment,
) {
  return async (defaults: RendererDefaults): Promise<WebGLRenderer> => {
    const options: RendererDefaults = { ...defaults, antialias: true, powerPreference };
    let canvasTouched = false;
    try {
      const { createLiveRenderer } = await load();
      const fail = (reason: string) => recordWebGPUFallback(reason, { remount: true });
      // Throws `WebGPUUnavailableError` before it uses the canvas.
      const renderer = createLiveRenderer(defaults.canvas, powerPreference, fail).catch(
        (error: unknown) => {
          canvasTouched = !(error instanceof WebGPUUnavailableError);
          throw error;
        },
      );
      // R3F types `gl` as WebGLRenderer; `settings/rendererBackend.ts` covers the gaps.
      return (await renderer) as unknown as WebGLRenderer;
    } catch (error) {
      recordWebGPUFallback(reasonOf(error), { remount: canvasTouched });
      if (canvasTouched) return webgl({ ...options, canvas: detachedCanvas() });
      const renderer = webgl(options);
      if ('dataset' in options.canvas) options.canvas.dataset.renderer = 'webgl-fallback';
      return renderer;
    }
  };
}

/** The `gl` prop for a live canvas on the given back end. */
export function liveRendererProps(
  backend: 'webgl' | 'webgpu',
  powerPreference: PowerPreference,
): CanvasProps['gl'] {
  if (backend === 'webgl') return { antialias: true, powerPreference };
  return createWebGPUFactory(powerPreference) as unknown as CanvasProps['gl'];
}
