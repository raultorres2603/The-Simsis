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

  beforeEach(() => {
    vi.stubGlobal('window', { location: { search: '' } });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    forget.mockClear();
  });
  afterEach(() => {
    useGameStore.setState(useGameStore.getInitialState());
    resetWebGPUFallback();
    vi.unstubAllGlobals();
  });

  it('starts with WebGL, because WebGPU did not pass its limits', () => {
    expect(useGameStore.getInitialState().rendererPreference).toBe('webgl');
  });

  it('keeps the choice, replaces the canvas and forgets earlier failures', () => {
    chooseRenderer('auto');
    expect(useGameStore.getState().rendererPreference).toBe('auto');
    expect(getWebGPUFallback()).toEqual({ reason: null, remounts: 1 });
    expect(forget).toHaveBeenCalledOnce();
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
