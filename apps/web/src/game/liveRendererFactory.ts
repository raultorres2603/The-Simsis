/**
 * The live canvas's `gl` prop (TASK-105, `docs/specs/webgpu-live-effects.md`).
 *
 * For who chose Automatic or WebGPU. The factory chooses the graphics card, loads the WebGPU
 * renderer and starts it, and whatever fails still hands R3F a working WebGL renderer: R3F turns a rejected factory into a render
 * error, which would take down the game screen.
 *
 * - WebGPU cannot be used, or its code does not load: WebGL starts on the same canvas.
 * - The start fails or takes too long after it touched the canvas (a canvas keeps the type of its
 *   first context), or the device is lost later: the failure is recorded with a remount, `GameCanvas`
 *   replaces the canvas, and the new one uses WebGL. Until then a renderer on a detached canvas keeps
 *   R3F's setup from failing.
 * - The canvas was replaced while it started: whatever happens to it then concerns nobody.
 */
import { WebGLRenderer } from 'three';
import type { CanvasProps } from '@react-three/fiber';
import {
  WebGPUFailure,
  recordWebGPUFallback,
  type RendererBackend,
  type WebGPUFailureReason,
} from './settings/rendererBackend';
import { rendererHealth, type HealthSession } from './settings/rendererHealth';
import { chooseWebGPUCard, type PowerPreference } from './settings/webgpuSupport';
// Type-only: the WebGPU chunk still loads lazily.
import type { createLiveRenderer } from './webgpu/createLiveRenderer';

/** Longest time the graphics card has to answer and start. The download of the code does not count. */
export const WEBGPU_START_LIMIT_MS = 8000;
/** A connection that stalls must not hold the loading screen. */
export const WEBGPU_DOWNLOAD_LIMIT_MS = 30_000;

export interface RendererDefaults {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly powerPreference?: PowerPreference;
  readonly antialias?: boolean;
  readonly alpha?: boolean;
}

/** What the factory takes from the browser; replaced in tests. */
export interface FactoryEnvironment {
  readonly chooseCard: (wanted: PowerPreference) => Promise<PowerPreference>;
  /** The session in the memory of failures, or `null` when WebGL has to be used. */
  readonly begin: () => Promise<HealthSession | null>;
  /** Loads the WebGPU renderer chunk. */
  readonly load: () => Promise<{ createLiveRenderer: typeof createLiveRenderer }>;
  /** Builds a WebGL renderer with the same options R3F's default path uses. */
  readonly webgl: (options: RendererDefaults) => WebGLRenderer;
  /** A canvas outside the page, for the renderer that lives until the remount. */
  readonly detachedCanvas: () => HTMLCanvasElement | OffscreenCanvas;
}

const browserEnvironment: FactoryEnvironment = {
  chooseCard: (wanted) => chooseWebGPUCard(wanted),
  begin: () => rendererHealth.begin(),
  load: () => import('./webgpu/createLiveRenderer'),
  webgl: (options) => new WebGLRenderer(options),
  detachedCanvas: () => document.createElement('canvas'),
};

const failureOf = (error: unknown, reason: WebGPUFailureReason): WebGPUFailure =>
  error instanceof WebGPUFailure
    ? error
    : new WebGPUFailure(reason, error instanceof Error ? error.message : String(error));

const isReplaced = (canvas: RendererDefaults['canvas']): boolean =>
  'isConnected' in canvas && !canvas.isConnected;

/** Rejects when `work` takes longer than `ms`. */
function within<T>(work: Promise<T>, ms: number, reason: WebGPUFailureReason = 'slow'): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new WebGPUFailure(reason, 'WebGPU took too long to start.')),
      Math.max(0, ms),
    );
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

interface Prepared {
  readonly create: typeof createLiveRenderer;
  readonly card: PowerPreference;
  readonly session: HealthSession;
  readonly timeLeft: number;
}

/** Everything that happens before the canvas is touched. */
async function prepare(env: FactoryEnvironment, wanted: PowerPreference): Promise<Prepared> {
  // First of all: choosing a card may already draw with it.
  const session = await within(env.begin(), WEBGPU_START_LIMIT_MS);
  if (!session) throw new WebGPUFailure('remembered', 'WebGPU failed in the last sessions.');
  try {
    const startedAt = performance.now();
    const card = await within(env.chooseCard(wanted), WEBGPU_START_LIMIT_MS);
    const timeLeft = WEBGPU_START_LIMIT_MS - (performance.now() - startedAt);
    const code = await within(env.load(), WEBGPU_DOWNLOAD_LIMIT_MS, 'download');
    return { create: code.createLiveRenderer, card, session, timeLeft };
  } catch (error) {
    session.close();
    throw failureOf(error, 'download');
  }
}

export function createWebGPUFactory(
  powerPreference: PowerPreference,
  env: FactoryEnvironment = browserEnvironment,
) {
  return async (defaults: RendererDefaults): Promise<WebGLRenderer> => {
    const options: RendererDefaults = { ...defaults, antialias: true, powerPreference };
    const prepared = await prepare(env, powerPreference).catch((error: unknown) =>
      failureOf(error, 'failed'),
    );
    if (prepared instanceof WebGPUFailure) {
      if (!isReplaced(options.canvas)) recordWebGPUFallback(prepared, { remount: false });
      const renderer = env.webgl(options);
      if ('dataset' in options.canvas) options.canvas.dataset.renderer = 'webgl-fallback';
      return renderer;
    }

    const { create, card, session, timeLeft } = prepared;
    let hasFailed = false;
    const fail = (failure: WebGPUFailure): void => {
      if (hasFailed || isReplaced(defaults.canvas)) return;
      hasFailed = true;
      session.fail();
      recordWebGPUFallback(failure, { remount: true });
    };
    const start = create(defaults.canvas, card, (message) =>
      fail(new WebGPUFailure('lost', message)),
    );
    try {
      // R3F types `gl` as WebGLRenderer; `settings/rendererBackend.ts` covers the gaps.
      return (await within(start, timeLeft)) as unknown as WebGLRenderer;
    } catch (error) {
      fail(failureOf(error, 'failed'));
      // One that was only slow must not keep the graphics card.
      start.then((late) => late.dispose()).catch(() => undefined);
      return env.webgl({ ...options, canvas: env.detachedCanvas() });
    }
  };
}

/** The `gl` prop for a live canvas on the given back end. A forced engine leaves the memory alone. */
export function liveRendererProps(
  backend: RendererBackend,
  powerPreference: PowerPreference,
  isForced = false,
): CanvasProps['gl'] {
  if (backend === 'webgl') return { antialias: true, powerPreference };
  const untracked: HealthSession = { fail: () => undefined, close: () => undefined };
  const env = isForced
    ? { ...browserEnvironment, begin: () => Promise.resolve(untracked) }
    : browserEnvironment;
  return createWebGPUFactory(powerPreference, env) as unknown as CanvasProps['gl'];
}
