import type {
  HomeSaveClientMessage,
  HomeSaveRejectedServerMessage,
  HomeSavedServerMessage,
} from '@the-simsis/game-types';
import { ROOM_LIMITS, type MessageKey } from '@the-simsis/game-config';
import { coverScreen, uncoverScreen, wait } from '../game/world/screenCover';
import { useGameStore } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';
import { refreshChangedHome } from './homeApi';
import { onThisClock } from './homeDelivery';
import {
  closeHomeEditor,
  editorTicket,
  editorToast,
  getHomeEditor,
  patchHomeEditor,
} from './homeEditor';

/** How long a save waits for the room before the player may try again. */
export const HOME_SAVE_TIMEOUT_MS = 15_000;
/** Room for the type that the connection adds to the request. */
const ENVELOPE_BYTES = 64;
/** How long the screen stays black while the works are done. */
const WORKS_MS = 500;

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
  const request = { requestId, revision: editor.revision, expectedTotal: total, changes };
  const refuse = (error: 'editor.offline' | 'editor.error.too-big') =>
    patchHomeEditor({ save: { requestId, saving: false, error } });
  // The room would drop it without an answer.
  if (new Blob([JSON.stringify(request)]).size > ROOM_LIMITS.maxMessageBytes - ENVELOPE_BYTES) {
    refuse('editor.error.too-big');
    return;
  }
  if (!send(request)) {
    refuse('editor.offline');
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
  const { revision: layoutRevision, items, structure } = message;
  const editor = getHomeEditor();
  const delivery = onThisClock(message.delivery);
  if (home) setHome({ ...home, layoutRevision, items, structure, delivery });
  setWallet({ coins: message.coinsAfter, gems });
  if (editor?.save?.requestId !== message.requestId) return;
  const { works, bought } = editorTicket(editor);
  stopTimer();
  closeHomeEditor();
  const news = bought.length > 0 ? 'delivery.onTheWay' : null;
  if (works.length > 0) void finishWorks(news ?? 'editor.worksDone');
  else editorToast(news ?? 'editor.saved');
}

/** The home is already as it was paid: a moment in black stands for the days of works. */
async function finishWorks(news: MessageKey): Promise<void> {
  await coverScreen();
  await wait(WORKS_MS);
  // Leaving the flat meanwhile has its own cover, which goes when the other map is ready.
  if (!useWorldStore.getState().revealPending) uncoverScreen();
  editorToast(news);
}

export function homeSaveRejected({ requestId, code }: HomeSaveRejectedServerMessage): void {
  if (getHomeEditor()?.save?.requestId !== requestId) return;
  stopTimer();
  patchHomeEditor({ save: { requestId, saving: false, error: `editor.error.${code}` } });
}
