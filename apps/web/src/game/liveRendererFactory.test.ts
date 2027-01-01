import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WEBGPU_DOWNLOAD_LIMIT_MS,
  WEBGPU_START_LIMIT_MS,
  createWebGPUFactory,
  liveRendererProps,
  type FactoryEnvironment,
  type RendererDefaults,
} from './liveRendererFactory';
import { WebGPUFailure, getWebGPUFallback, resetWebGPUFallback } from './settings/rendererBackend';

type CreateLiveRenderer = Awaited<ReturnType<FactoryEnvironment['load']>>['createLiveRenderer'];

const WEBGPU = { isWebGPURenderer: true };
const NEVER = new Promise<never>(() => undefined);

function setup(create: CreateLiveRenderer, changes: Partial<FactoryEnvironment> = {}) {
  const canvas = {
    dataset: {} as Record<string, string>,
    isConnected: true,
  } as unknown as HTMLCanvasElement & { isConnected: boolean };
  const detached = { dataset: {} } as unknown as HTMLCanvasElement;
  const webglCalls: RendererDefaults[] = [];
  const session = { fail: vi.fn(), close: vi.fn() };
  const load = vi.fn(() => Promise.resolve({ createLiveRenderer: create }));
  const env: FactoryEnvironment = {
    chooseCard: (wanted) => Promise.resolve(wanted),
    begin: () => Promise.resolve(session),
    load,
    webgl: (options) => {
      webglCalls.push(options);
      return { isWebGLRenderer: true } as unknown as WebGLRenderer;
    },
    detachedCanvas: () => detached,
    ...changes,
  };
  const factory = createWebGPUFactory('high-performance', env);
  const defaults: RendererDefaults = { canvas, powerPreference: 'high-performance', alpha: true };
  return { canvas, detached, webglCalls, session, load, run: () => factory(defaults) };
}

const works: CreateLiveRenderer = () => Promise.resolve(WEBGPU as never);

describe('live renderer factory', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    resetWebGPUFallback();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('keeps the usual WebGL options when WebGL is wanted', () => {
    expect(liveRendererProps('webgl', 'low-power')).toEqual({
      antialias: true,
      powerPreference: 'low-power',
    });
    expect(typeof liveRendererProps('webgpu', 'low-power')).toBe('function');
  });

  it('returns the WebGPU renderer and records no fallback when it starts', async () => {
    const { run, webglCalls, session } = setup(works);
    expect(await run()).toBe(WEBGPU);
    expect(webglCalls).toHaveLength(0);
    expect(session.fail).not.toHaveBeenCalled();
    expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 0 });
  });

  it.each(['no-webgpu', 'no-adapter', 'software'] as const)(
    'starts WebGL on the same canvas and downloads nothing: %s',
    async (reason) => {
      const { run, canvas, webglCalls, load } = setup(works, {
        chooseCard: () => Promise.reject(new WebGPUFailure(reason, 'test')),
      });
      expect(await run()).toEqual({ isWebGLRenderer: true });
      expect(webglCalls).toEqual([
        { canvas, powerPreference: 'high-performance', alpha: true, antialias: true },
      ]);
      expect(canvas.dataset.renderer).toBe('webgl-fallback');
      expect(load).not.toHaveBeenCalled();
      expect(getWebGPUFallback()).toEqual({ reason, remounts: 0 });
    },
  );

  it('starts with the card that was chosen, not with the one that was asked for', async () => {
    const create = vi.fn(works);
    const { run } = setup(create, { chooseCard: () => Promise.resolve('low-power') });
    await run();
    expect(create).toHaveBeenCalledWith(expect.anything(), 'low-power', expect.any(Function));
  });

  it('tries no card and downloads nothing when the last sessions failed', async () => {
    const chooseCard = vi.fn(() => Promise.resolve('low-power' as const));
    const { run, load } = setup(works, { begin: () => Promise.resolve(null), chooseCard });
    await run();
    expect(chooseCard).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(getWebGPUFallback()).toEqual({ reason: 'remembered', remounts: 0 });
  });

  it('starts WebGL on the same canvas when the WebGPU code fails to load', async () => {
    const { run, canvas, webglCalls, session } = setup(works, {
      load: () => Promise.reject(new Error('chunk load failed')),
    });
    await run();
    expect(webglCalls[0]?.canvas).toBe(canvas);
    expect(getWebGPUFallback()).toEqual({ reason: 'download', remounts: 0 });
    // A bad connection says nothing about the graphics card.
    expect(session.fail).not.toHaveBeenCalled();
    expect(session.close).toHaveBeenCalledOnce();
  });

  it('asks for a new canvas when WebGPU fails after taking the canvas', async () => {
    const { run, detached, webglCalls, session } = setup(() =>
      Promise.reject(new Error('device creation failed')),
    );
    await run();
    // A canvas keeps its first context type, so WebGL waits for the remount.
    expect(webglCalls[0]?.canvas).toBe(detached);
    expect(session.fail).toHaveBeenCalledOnce();
    expect(getWebGPUFallback()).toEqual({ reason: 'failed', remounts: 1 });
  });

  it('gives up on an adapter that never answers', async () => {
    vi.useFakeTimers();
    const { run, canvas, webglCalls } = setup(works, { chooseCard: () => NEVER });
    const started = run();
    await vi.advanceTimersByTimeAsync(WEBGPU_START_LIMIT_MS);
    await started;
    expect(webglCalls[0]?.canvas).toBe(canvas);
    expect(getWebGPUFallback()).toEqual({ reason: 'slow', remounts: 0 });
  });

  it.each([
    ['memory of failures', { begin: () => NEVER }, WEBGPU_START_LIMIT_MS, 'slow'],
    ['download', { load: () => NEVER }, WEBGPU_DOWNLOAD_LIMIT_MS, 'download'],
  ] as const)('does not wait forever for the %s', async (_, changes, limit, reason) => {
    vi.useFakeTimers();
    const { run } = setup(works, changes);
    const started = run();
    await vi.advanceTimersByTimeAsync(limit);
    await started;
    expect(getWebGPUFallback()).toEqual({ reason, remounts: 0 });
  });

  it('leaves the engine alone when a start that was replaced fails or loses its device', async () => {
    vi.useFakeTimers();
    let lose: (reason: string) => void = () => {};
    const { run, canvas, session } = setup((_canvas, _power, onLost) => {
      lose = onLost;
      return NEVER;
    });
    const started = run();
    await vi.advanceTimersByTimeAsync(1);
    canvas.isConnected = false;
    lose('gone');
    await vi.advanceTimersByTimeAsync(WEBGPU_START_LIMIT_MS);
    await started;
    expect(session.fail).not.toHaveBeenCalled();
    expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 0 });
  });

  it('gives up on a slow start and throws the late renderer away', async () => {
    vi.useFakeTimers();
    const late = { dispose: vi.fn() };
    const { run, detached, webglCalls } = setup(
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve(late as never), WEBGPU_START_LIMIT_MS + 1000);
        }),
    );
    const started = run();
    await vi.advanceTimersByTimeAsync(WEBGPU_START_LIMIT_MS);
    await started;
    expect(webglCalls[0]?.canvas).toBe(detached);
    expect(getWebGPUFallback()).toEqual({ reason: 'slow', remounts: 1 });
    expect(late.dispose).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(late.dispose).toHaveBeenCalledOnce();
  });

  it('switches to WebGL with a new canvas when the device is lost later', async () => {
    let lose: (reason: string) => void = () => {};
    const { run, session } = setup((_canvas, _power, onLost) => {
      lose = onLost;
      return Promise.resolve(WEBGPU as never);
    });
    await run();
    expect(getWebGPUFallback().reason).toBeNull();
    lose('gone');
    lose('gone again');
    expect(session.fail).toHaveBeenCalledOnce();
    expect(getWebGPUFallback()).toEqual({ reason: 'lost', remounts: 1 });
  });
});
