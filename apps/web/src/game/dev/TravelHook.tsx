import { useFrame } from '@react-three/fiber';
import { getWorld } from '@the-simsis/game-config';
import { useEffect, useRef } from 'react';
import { useWorldStore } from '../../state/useWorldStore';
import { travelThroughPortal } from '../world/travel';
import { createTravelHook } from './travelHook';

declare global {
  interface Window {
    /**
     * Development-only scripted travel for the TASK-048 memory harness. Present
     * only while `?debugFps=1` is active in a development build; never shipped.
     * Resolves after the target map's first rendered frame.
     */
    __simsisTravel?: (mapId: string) => Promise<void>;
  }
}

/** Installs `window.__simsisTravel`; lives inside the Canvas for frame timing. */
export function TravelHook() {
  const frameWaiters = useRef<Array<() => void>>([]);

  useFrame(() => {
    if (frameWaiters.current.length === 0) return;
    const waiters = frameWaiters.current;
    frameWaiters.current = [];
    for (const resolve of waiters) resolve();
  });

  useEffect(() => {
    const travelTo = createTravelHook({
      currentMap: () => useWorldStore.getState().mapId,
      portals: () => getWorld(useWorldStore.getState().mapId).portals,
      travel: travelThroughPortal,
      arrived: () => {
        const state = useWorldStore.getState();
        return !state.revealPending && !state.busy;
      },
      subscribe: (listener) => useWorldStore.subscribe(listener),
      nextFrame: () =>
        new Promise<void>((resolve) => {
          frameWaiters.current.push(resolve);
        }),
      setTimer: (callback, ms) => window.setTimeout(callback, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
    });
    window.__simsisTravel = travelTo;
    return () => {
      if (window.__simsisTravel === travelTo) delete window.__simsisTravel;
    };
  }, []);

  return null;
}
