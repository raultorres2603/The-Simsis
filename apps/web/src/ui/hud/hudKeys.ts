import { useEffect } from 'react';
import { isTypingTarget } from '../../game/systems/useKeyboard';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

/** One press of a zoom button or key. */
export const ZOOM_STEP = 0.12;

export const CHAT_BUTTON_ID = 'hud-chat-button';
export const CHAT_INPUT_ID = 'hud-chat-input';
export const NEEDS_ID = 'hud-needs';

const ZOOM_KEYS: Readonly<Record<string, number>> = {
  '+': ZOOM_STEP,
  // The key of the plus without Shift, in the keyboards that need it.
  '=': ZOOM_STEP,
  '-': -ZOOM_STEP,
};

/** After React has drawn what the store has just asked for. */
function focusSoon(selector: string): void {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());
}

export function openChatToWrite(): void {
  const { chatOpen, toggleChat } = useGameStore.getState();
  if (!chatOpen) toggleChat();
  focusSoon(`#${CHAT_INPUT_ID}`);
}

/** Closes the chat or the needs and leaves the focus on what opens them. */
export function closeHudCard(): boolean {
  const { chatOpen, needsOpen, toggleChat, toggleNeeds } = useGameStore.getState();
  if (chatOpen) {
    toggleChat();
    focusSoon(`#${CHAT_BUTTON_ID}`);
  } else if (needsOpen) {
    toggleNeeds();
    focusSoon(`#${NEEDS_ID} button`);
  }
  return chatOpen || needsOpen;
}

/** Something is over the HUD and has the keys for itself. */
function isCovered(): boolean {
  const { panel, actionMenu } = useGameStore.getState();
  const { busy, homeEditor } = useWorldStore.getState();
  return (
    panel !== null ||
    actionMenu !== null ||
    busy ||
    homeEditor !== null ||
    document.querySelector('dialog[open]') !== null
  );
}

/** Enter on a button or a link is theirs. */
const takesEnter = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('button, a, [role="menuitem"]') !== null;

export function onHudKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  // Escape or Enter while an accent or a character is composed are for the keyboard of the system.
  if (event.isComposing || isCovered()) return;
  if (event.key === 'Escape') {
    if (closeHudCard()) event.preventDefault();
    return;
  }
  if (isTypingTarget(event.target)) return;
  const zoom = ZOOM_KEYS[event.key];
  if (zoom !== undefined) {
    event.preventDefault();
    useGameStore.getState().nudgeZoom(zoom);
  } else if (event.key === 'Enter' && !takesEnter(event.target)) {
    event.preventDefault();
    openChatToWrite();
  }
}

/**
 * Enter opens the chat, Escape closes what is open, and plus and minus move the camera (TASK-106).
 */
export function useHudKeys(): void {
  useEffect(() => {
    window.addEventListener('keydown', onHudKey);
    return () => window.removeEventListener('keydown', onHudKey);
  }, []);
}
