import type { MapId, WorldPortal } from '@the-simsis/game-config';
import { describe, expect, it, vi } from 'vitest';
import { createTravelHook, TRAVEL_HOOK_TIMEOUT_MS, type TravelHookDeps } from './travelHook';

const toMall = {
  id: 'mall-door',
  target: { map: 'mall', entry: 'plaza' },
} as unknown as WorldPortal;

function harness(overrides: Partial<TravelHookDeps> = {}) {
  const state = { map: 'plaza' as MapId, arrived: true };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  const frames: Array<() => void> = [];
  const timers: Array<() => void> = [];
  const deps: TravelHookDeps = {
    currentMap: () => state.map,
    portals: () => (state.map === 'plaza' ? [toMall] : []),
    travel: vi.fn(async () => {
      state.arrived = false;
      state.map = 'mall';
      emit();
    }),
    arrived: () => state.arrived,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    nextFrame: () => new Promise<void>((resolve) => frames.push(resolve)),
    setTimer: (callback) => timers.push(callback),
    clearTimer: vi.fn(),
    ...overrides,
  };
  return { state, emit, frames, timers, deps, listeners };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('createTravelHook', () => {
  it('walks through the portal and resolves only after the first frame of the playable map', async () => {
    const h = harness();
    let resolved = false;
    const trip = createTravelHook(h.deps)('mall').then(() => {
      resolved = true;
    });
    await flush();
    expect(h.deps.travel).toHaveBeenCalledWith(toMall);
    expect(h.frames).toHaveLength(0); // still loading behind the cover

    h.state.arrived = true;
    h.emit();
    await flush();
    expect(resolved).toBe(false); // playable, but no frame rendered yet

    h.frames.forEach((resolve) => resolve());
    await trip;
    expect(resolved).toBe(true);
    expect(h.listeners.size).toBe(0);
    expect(h.deps.clearTimer).toHaveBeenCalled();
  });

  it('resolves at once when the map is already loaded', async () => {
    const h = harness();
    await createTravelHook(h.deps)('plaza');
    expect(h.deps.travel).not.toHaveBeenCalled();
  });

  it('rejects when no door leads to the map or a transition is running', async () => {
    const h = harness();
    await expect(createTravelHook(h.deps)('mall1')).rejects.toThrow(
      'No portal from plaza to mall1',
    );
    h.state.arrived = false;
    await expect(createTravelHook(h.deps)('mall')).rejects.toThrow('in progress');
  });

  it('rejects on timeout', async () => {
    const h = harness();
    const trip = createTravelHook(h.deps)('mall');
    await flush();
    expect(TRAVEL_HOOK_TIMEOUT_MS).toBeGreaterThan(0);
    h.timers[0]?.();
    await expect(trip).rejects.toThrow('timed out');
    expect(h.listeners.size).toBe(0);
  });
});
