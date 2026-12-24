import type {
  HomeSaveClientMessage,
  HomeSaveRejectedServerMessage,
  HomeSavedServerMessage,
} from '@the-simsis/game-types';
import { useGameStore } from '../state/useGameStore';
import { refreshChangedHome } from './homeApi';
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

type SendSave = (request: Omit<HomeSaveClientMessage, 'type'>) => boolean;

/** True while the answer to a payment is on its way. It brings the home and the balance with it. */
export function isSavingHome(): boolean {
  return getHomeEditor()?.save?.saving === true;
}

/**
 * The connection came back while a payment was waiting: its answer may be lost, so the same request
 * goes again. If the first one was charged, this one only gets its answer.
 */
export function resumeSave(send: SendSave): void {
  const editor = getHomeEditor();
  if (!editor?.save?.saving) return;
  const { changes, total } = editorTicket(editor);
  send({
    requestId: editor.save.requestId,
    revision: editor.revision,
    expectedTotal: total,
    changes,
  });
}

/**
 * Pays the ticket (TASK-076). A failed or lost try keeps its id: if the first one did reach the
 * database, the second gets the same answer and is not charged.
 */
export function payTicket(send: SendSave): void {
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
    // It may have been charged: discarding now must not leave the old flat on screen.
    void refreshChangedHome();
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
