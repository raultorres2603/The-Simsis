import type { WebGLRenderer } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createWebGPUFactory,
  liveRendererProps,
  type FactoryEnvironment,
  type LoadWebGPU,
  type RendererDefaults,
} from './liveRendererFactory';
import {
  WebGPUUnavailableError,
  getWebGPUFallback,
  resetWebGPUFallback,
} from './settings/rendererBackend';

type CreateLiveRenderer = Awaited<ReturnType<LoadWebGPU>>['createLiveRenderer'];

const WEBGPU = { isWebGPURenderer: true };

function setup(createLiveRenderer: CreateLiveRenderer | Error) {
  const canvas = { dataset: {} as Record<string, string> } as unknown as HTMLCanvasElement;
  const detached = { dataset: {} } as unknown as HTMLCanvasElement;
  const webglCalls: RendererDefaults[] = [];
  const env: FactoryEnvironment = {
    load: () =>
      createLiveRenderer instanceof Error
        ? Promise.reject(createLiveRenderer)
        : Promise.resolve({ createLiveRenderer }),
    webgl: (options) => {
      webglCalls.push(options);
      return { isWebGLRenderer: true } as unknown as WebGLRenderer;
    },
    detachedCanvas: () => detached,
  };
  const factory = createWebGPUFactory('high-performance', env);
  const defaults: RendererDefaults = { canvas, powerPreference: 'high-performance', alpha: true };
  return { canvas, detached, webglCalls, run: () => factory(defaults) };
}

describe('live renderer factory', () => {
  afterEach(() => {
    resetWebGPUFallback();
    vi.restoreAllMocks();
  });

  it('keeps the default WebGL options when WebGPU is not requested', () => {
    expect(liveRendererProps('webgl', 'low-power')).toEqual({
      antialias: true,
      powerPreference: 'low-power',
    });
    expect(typeof liveRendererProps('webgpu', 'low-power')).toBe('function');
  });

  it('returns the WebGPU renderer and records no fallback when it starts', async () => {
    const { run, webglCalls } = setup(async () => WEBGPU as never);
    expect(await run()).toBe(WEBGPU);
    expect(webglCalls).toHaveLength(0);
    expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 0 });
  });

  it('starts WebGL on the same canvas when WebGPU is unavailable', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { run, canvas, webglCalls } = setup(async () => {
      throw new WebGPUUnavailableError('No WebGPU adapter is available.');
    });
    const renderer = await run();
    expect(renderer).toEqual({ isWebGLRenderer: true });
    expect(webglCalls).toEqual([
      { canvas, powerPreference: 'high-performance', alpha: true, antialias: true },
    ]);
    expect(canvas.dataset.renderer).toBe('webgl-fallback');
    expect(getWebGPUFallback()).toEqual({
      reason: 'No WebGPU adapter is available.',
      remounts: 0,
    });
  });

  it('starts WebGL on the same canvas when the WebGPU code fails to load', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { run, canvas, webglCalls } = setup(new Error('chunk load failed'));
    await run();
    expect(webglCalls[0]?.canvas).toBe(canvas);
    expect(getWebGPUFallback()).toEqual({ reason: 'chunk load failed', remounts: 0 });
  });

  it('asks for a new canvas when WebGPU fails after taking the canvas', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { run, detached, webglCalls } = setup(async () => {
      throw new Error('device creation failed');
    });
    await run();
    // A canvas keeps its first context type, so WebGL waits for the remount.
    expect(webglCalls[0]?.canvas).toBe(detached);
    expect(getWebGPUFallback()).toEqual({ reason: 'device creation failed', remounts: 1 });
  });

  it('switches to WebGL with a new canvas when the device is lost later', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let fail: (reason: string) => void = () => {};
    const { run } = setup(async (_canvas, _power, onFailure) => {
      fail = onFailure;
      return WEBGPU as never;
    });
    await run();
    expect(getWebGPUFallback().reason).toBeNull();
    fail('The WebGPU device was lost (unknown): gone');
    expect(getWebGPUFallback()).toEqual({
      reason: 'The WebGPU device was lost (unknown): gone',
      remounts: 1,
    });
  });
});
