import {
  PLAYER_STEP_SECONDS,
  getFurniture,
  translate,
  wayToPiece,
  type MessageKey,
} from '@the-simsis/game-config';
import type { HomeAssemblyServerMessage } from '@the-simsis/game-types';
import {
  applyAssembly,
  openBoxes,
  ownAssembling,
  setBoxDone,
  stepsOf,
} from '../../home/homeAssembly';
import { refreshHome } from '../../home/homeApi';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { requestStandUp } from '../interactions/actionExecutor';
import { cancelPendingSit } from '../interactions/localActions';
import { performer } from '../scene/home/assembly/performer';
import { localPlayerRuntime } from '../systems/localPlayer';
import { placeRuntime } from './placeState';

/** The character of the player puts furniture together (TASK-084): the walk, the beginning and the end. */

const STEP_MS = PLAYER_STEP_SECONDS * 1000;
/** After the last step, so that the room has seen it end too. */
const GRACE_MS = 250;

function toast(key: MessageKey, itemId?: string): void {
  const { locale, home, showToast } = useGameStore.getState();
  const sku = home?.items.find((item) => item.id === itemId)?.sku;
  const piece = sku === undefined ? undefined : getFurniture(sku);
  showToast(translate(locale, key, piece && { name: translate(locale, piece.nameKey) }));
}

/** Takes the character to a box, from a seat too; `beginAssembly` runs on arrival. */
export function requestAssembly(itemId: string): void {
  const { mapId, busy, homeEditor, delivery } = useWorldStore.getState();
  const { home } = useGameStore.getState();
  if (mapId !== 'house' || busy || homeEditor || !home) return;
  if (!openBoxes(home.items, delivery?.missing).some((item) => item.id === itemId)) return;
  stopAssembly();
  const way = wayToPiece(home, itemId, localPlayerRuntime.position);
  if (!way?.exact) {
    toast('action.unreachable');
    return;
  }
  cancelPendingSit();
  const approach = { ...way.goal };
  placeRuntime.pending = { target: { kind: 'assembly', itemId }, approach };
  if (localPlayerRuntime.seated || localPlayerRuntime.transition) {
    requestStandUp(approach);
    return;
  }
  localPlayerRuntime.clickTarget = approach;
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}

export function beginAssembly(itemId: string): void {
  // The room keeps the last position it was told, and it may still be a step behind.
  roomClient.sendPosition(localPlayerRuntime.position, localPlayerRuntime.rotation, false);
  if (!roomClient.sendAssembly('start', itemId)) toast('editor.offline');
}

/** Back to where they began, which is where the room has them, and on to where the player wants to go. */
function leaveWork(): void {
  if (!performer.from) return;
  localPlayerRuntime.recovery = {
    approach: performer.from,
    destination: localPlayerRuntime.clickTarget,
    running: localPlayerRuntime.running,
  };
  localPlayerRuntime.clickTarget = null;
}

/** Stops this player, if they are at work. The steps that are finished stay. */
export function stopAssembly(): void {
  const work = ownAssembling();
  if (!work) return;
  leaveWork();
  roomClient.sendAssembly('stop', work.itemId);
  endHere();
}

/** The work stops on screen; the room says next how many steps there are. */
function endHere(): void {
  const work = ownAssembling();
  if (!work) return;
  const item = useGameStore.getState().home?.items.find((entry) => entry.id === work.itemId);
  const finished = work.done + Math.floor((Date.now() - work.startedAt) / STEP_MS);
  if (item) setBoxDone(work.itemId, Math.min(stepsOf(item) - 1, finished));
  useWorldStore.getState().setAssembling(null);
}

let ending: ReturnType<typeof setTimeout> | null = null;

/** Asks the room to end the piece when there has been time for all of it. */
function planEnd(): void {
  if (ending) clearTimeout(ending);
  ending = null;
  const work = ownAssembling();
  const item = useGameStore.getState().home?.items.find((entry) => entry.id === work?.itemId);
  if (!work || !item) return;
  const endsAt = work.startedAt + (stepsOf(item) - work.done) * STEP_MS + GRACE_MS;
  ending = setTimeout(
    () => roomClient.sendAssembly('stop', work.itemId),
    Math.max(0, endsAt - Date.now()),
  );
}

/** The room says how far a box is, and who is at it. */
export function assemblyNews(message: HomeAssemblyServerMessage): void {
  const wasOwn = ownAssembling()?.itemId === message.itemId;
  if (wasOwn && !message.playerId) leaveWork();
  const isBuilt = applyAssembly(message);
  planEnd();
  if (isBuilt) toast('assembly.built', message.itemId);
}

export function assemblyRefused(): void {
  toast('assembly.refused');
  void refreshHome();
}

// Without a connection nobody counts the steps: the player goes on when it is back.
useRoomStore.subscribe((state, before) => {
  if (state.status === before.status || state.status === 'online') return;
  if (ending) clearTimeout(ending);
  ending = null;
  if (ownAssembling()) {
    leaveWork();
    endHere();
  } else if (useWorldStore.getState().assembling) useWorldStore.getState().setAssembling(null);
});
