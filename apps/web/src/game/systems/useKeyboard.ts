import { useEffect, useRef } from 'react';
import { useGameStore } from '../../state/useGameStore';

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
      event.preventDefault();
      update(event.code, true);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (!MOVEMENT_KEYS.has(event.code)) return;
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
