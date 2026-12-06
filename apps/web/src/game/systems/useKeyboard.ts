import { useEffect, useRef } from 'react';
import { useGameStore } from '../../state/useGameStore';
import { localPlayerRuntime } from './localPlayer';

export interface KeyboardState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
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

function isTypingTarget(target: EventTarget | null): boolean {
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
  });
  const panelOpen = useGameStore((state) => state.panel !== null);

  useEffect(() => {
    if (panelOpen) resetKeys(keys.current);
  }, [panelOpen]);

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
      if (useGameStore.getState().panel !== null) return;
      if (!MOVEMENT_KEYS.has(event.code)) return;

      // In click-to-move mode, WASD/arrows do not drive the avatar but cancel
      // the current click target so the player can stop a walk immediately.
      if (useGameStore.getState().controlMode === 'click') {
        event.preventDefault();
        localPlayerRuntime.clickTarget = null;
        return;
      }

      event.preventDefault();
      update(event.code, true);
    };

    const onKeyUp = (event: KeyboardEvent) => {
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
