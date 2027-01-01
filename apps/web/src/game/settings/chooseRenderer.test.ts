import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../state/useGameStore';
import { chooseRenderer } from './chooseRenderer';
import {
  WebGPUFailure,
  getWebGPUFallback,
  recordWebGPUFallback,
  resetWebGPUFallback,
} from './rendererBackend';
import { rendererHealth } from './rendererHealth';

describe('choice of the engine in Settings', () => {
  const forget = vi.spyOn(rendererHealth, 'forget').mockImplementation(() => undefined);
  const close = vi.spyOn(rendererHealth, 'close').mockImplementation(() => undefined);

  beforeEach(() => {
    vi.stubGlobal('window', { location: { search: '' } });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    forget.mockClear();
    close.mockClear();
  });
  afterEach(() => {
    useGameStore.setState(useGameStore.getInitialState());
    resetWebGPUFallback();
    vi.unstubAllGlobals();
  });

  it('starts with WebGL 2, and saves only another choice', () => {
    const saved = () => useGameStore.persist.getOptions().partialize?.(useGameStore.getState());
    expect(useGameStore.getState().rendererPreference).toBe('webgl');
    expect(saved()).toMatchObject({ rendererPreference: undefined });
    useGameStore.setState({ rendererPreference: 'webgpu' });
    expect(saved()).toMatchObject({ rendererPreference: 'webgpu' });
  });

  it('keeps the choice, replaces the canvas and forgets earlier failures', () => {
    useGameStore.setState({ rendererPreference: 'auto' });
    chooseRenderer('webgl');
    expect(useGameStore.getState().rendererPreference).toBe('webgl');
    expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 1 });
    expect(forget).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });

  it('leaves the canvas alone between Automatic and WebGPU', () => {
    useGameStore.setState({ rendererPreference: 'auto' });
    chooseRenderer('webgpu');
    expect(getWebGPUFallback().remounts).toBe(0);
    expect(close).not.toHaveBeenCalled();
  });

  it('tries again after a failure that the browser remembered', () => {
    useGameStore.setState({ rendererPreference: 'auto' });
    recordWebGPUFallback(new WebGPUFailure('remembered', 'test'), { remount: false });
    chooseRenderer('webgpu');
    expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 1 });
  });

  it('does nothing when the same engine is chosen', () => {
    chooseRenderer('webgl');
    expect(forget).not.toHaveBeenCalled();
    expect(getWebGPUFallback().remounts).toBe(0);
  });
});
