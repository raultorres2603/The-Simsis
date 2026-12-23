import type {
  HomeSaveClientMessage,
  HomeSaveRejectedServerMessage,
  HomeSavedServerMessage,
} from '@the-simsis/game-types';
import { useGameStore } from '../state/useGameStore';
import {
  closeHomeEditor,
  editorTicket,
  editorToast,
  getHomeEditor,
  patchHomeEditor,
} from './homeEditor';

/** How long a save waits for the room before the player may try again. */
export const HOME_SAVE_TIMEOUT_MS = 15_000;

let timer: ReturnType<typeof setTimeout> | null = null;

function stopTimer(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}

/**
 * Pays the ticket (TASK-076). A failed or lost try keeps its id: if the first one did reach the
 * database, the second gets the same answer and is not charged.
 */
export function payTicket(send: (request: Omit<HomeSaveClientMessage, 'type'>) => boolean): void {
  const editor = getHomeEditor();
  if (!editor || editor.save?.saving) return;
  const requestId = editor.save?.requestId ?? globalThis.crypto.randomUUID();
  const { changes, total } = editorTicket(editor);
  if (!send({ requestId, revision: editor.revision, expectedTotal: total, changes })) {
    patchHomeEditor({ save: { requestId, saving: false, error: 'editor.offline' } });
    return;
  }
  patchHomeEditor({ save: { requestId, saving: true, error: null } });
  stopTimer();
  timer = setTimeout(() => {
    timer = null;
    if (getHomeEditor()?.save?.requestId !== requestId) return;
    patchHomeEditor({ save: { requestId, saving: false, error: 'editor.error.timeout' } });
  }, HOME_SAVE_TIMEOUT_MS);
}

/** The room saved it. Also true when the answer arrives after the wait was given up. */
export function homeSaved(message: HomeSavedServerMessage): void {
  const { home, gems, setHome, setWallet } = useGameStore.getState();
  if (home) setHome({ ...home, layoutRevision: message.revision, items: message.items });
  setWallet({ coins: message.coinsAfter, gems });
  if (getHomeEditor()?.save?.requestId !== message.requestId) return;
  stopTimer();
  closeHomeEditor();
  editorToast('editor.saved');
}

export function homeSaveRejected({ requestId, code }: HomeSaveRejectedServerMessage): void {
  if (getHomeEditor()?.save?.requestId !== requestId) return;
  stopTimer();
  patchHomeEditor({ save: { requestId, saving: false, error: `editor.error.${code}` } });
}
