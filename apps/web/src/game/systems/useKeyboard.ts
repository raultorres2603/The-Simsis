import { useEffect, useRef } from 'react';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { stopAssembly } from '../world/assembleFurniture';
import { ownBed } from '../world/bed';
import { stopActivity } from '../world/homeActivity';
import { cancelPendingPlace, placeRuntime } from '../world/placeState';
import { requestStandUp } from '../interactions/actionExecutor';
import { cancelPendingSit } from '../interactions/localActions';
import { localPlayerRuntime } from './localPlayer';

export interface KeyboardState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  /** Shift is held. */
  jog: boolean;
}

const MOVEMENT_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/** Whether what is typed goes into a field, so that no shortcut may take it. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT' ||
    target.isContentEditable
  );
}

function resetKeys(keys: KeyboardState): void {
  keys.forward = false;
  keys.backward = false;
  keys.left = false;
  keys.right = false;
  keys.jog = false;
}

/**
 * Exposed so that mode switches can zero out any held WASD state that arrived
 * before the switch. Mutates the ref in place.
 */
export function resetKeyboardState(keys: KeyboardState): void {
  resetKeys(keys);
}

export function useKeyboard(): React.MutableRefObject<KeyboardState> {
  const keys = useRef<KeyboardState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    jog: false,
  });
  const panelOpen = useGameStore((state) => state.panel !== null);
  const actionMenuOpen = useGameStore((state) => state.actionMenu !== null);
  const shopOpen = useWorldStore(
    (state) => state.shopId !== null || state.busy || state.homeEditor !== null,
  );

  useEffect(() => {
    if (panelOpen || actionMenuOpen || shopOpen) resetKeys(keys.current);
  }, [panelOpen, actionMenuOpen, shopOpen]);

  useEffect(() => {
    const update = (code: string, pressed: boolean) => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          keys.current.forward = pressed;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keys.current.backward = pressed;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          keys.current.left = pressed;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keys.current.right = pressed;
          break;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const state = useGameStore.getState();
      if (state.panel !== null || state.actionMenu !== null) return;
      const world = useWorldStore.getState();
      if (world.shopId !== null || world.busy || world.homeEditor !== null) return;
      keys.current.jog = event.shiftKey;
      if (!MOVEMENT_KEYS.has(event.code)) return;
      event.preventDefault();

      // A seated character stands before any movement input is accepted.
      if (localPlayerRuntime.seated || ownBed()) {
        requestStandUp();
        return;
      }

      // A walk-to-counter or walk-to-portal request is cancelled the same way.
      if (placeRuntime.pending) {
        cancelPendingPlace();
        localPlayerRuntime.clickTarget = null;
        localPlayerRuntime.activePath = null;
      }

      // A walk-to-seat request is cancelled by direct movement input.
      if (localPlayerRuntime.pendingSit) {
        cancelPendingSit();
        localPlayerRuntime.clickTarget = null;
        localPlayerRuntime.activePath = null;
      }

      stopAssembly();
      stopActivity();

      // In click-to-move mode, WASD/arrows do not drive the avatar but cancel
      // the current click target so the player can stop a walk immediately.
      if (useGameStore.getState().controlMode === 'click') {
        localPlayerRuntime.clickTarget = null;
        return;
      }

      update(event.code, true);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      keys.current.jog = event.shiftKey;
      if (!MOVEMENT_KEYS.has(event.code)) return;
      // In click mode we never stored key state, so there is nothing to clear.
      if (useGameStore.getState().controlMode === 'click') return;
      update(event.code, false);
    };

    const onBlur = () => {
      resetKeys(keys.current);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  return keys;
}
