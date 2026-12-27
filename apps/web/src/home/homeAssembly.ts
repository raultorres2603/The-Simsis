import { assemblyCoins, assemblySteps, getFurniture, isBoxed } from '@the-simsis/game-config';
import type {
  HomeAssemblyCallClientMessage,
  HomeAssemblyServerMessage,
  HomeItem,
  HomeSaveRejectedServerMessage,
} from '@the-simsis/game-types';
import type { MessageKey } from '@the-simsis/game-config';
import { useGameStore } from '../state/useGameStore';
import { useRoomStore } from '../state/useRoomStore';
import { useWorldStore } from '../state/useWorldStore';
import { refreshChangedHome } from './homeApi';

/**
 * The boxes of the home and who puts them together (TASK-084). The room counts the steps; here the clock
 * of this browser shows them, and paying workers to finish one is kept until it is answered. The walk to
 * the box and the character are in `game/world/assembleFurniture.ts`.
 */

/** A player at work, on the clock of this browser. */
export interface Assembling {
  readonly itemId: string;
  readonly playerId: string;
  /** The player of this window, and not of another one of the same account. */
  readonly isMine: boolean;
  /** Steps finished when `startedAt` was. */
  readonly done: number;
  readonly startedAt: number;
}

/** One payment to the workers. A retry repeats the id, so the database charges once. */
export interface AssemblyCall {
  readonly requestId: string;
  readonly itemId: string;
  readonly expectedCoins: number;
  readonly isWaiting: boolean;
  readonly error: MessageKey | null;
}

/** How long a payment waits for the room before the player may try again. */
export const ASSEMBLY_CALL_TIMEOUT_MS = 15_000;

export const stepsOf = ({ sku }: HomeItem): number => {
  const piece = getFurniture(sku);
  return piece ? assemblySteps(piece) : 0;
};

/** The boxes the player can work on now: at home, in their place and not for the workers. */
export function openBoxes(
  items: readonly HomeItem[],
  missing: ReadonlySet<string> | undefined,
): HomeItem[] {
  return items.filter((item) => item.at && isBoxed(item) && !missing?.has(item.id));
}

/** The box a player of this window is working on. */
export function ownAssembling(): Assembling | null {
  const { assembling } = useWorldStore.getState();
  return assembling?.isMine ? assembling : null;
}

/** Keeps how far a box is. With every step done it is a piece like any other. */
export function setBoxDone(itemId: string, done: number): void {
  const { home, setHome } = useGameStore.getState();
  const item = home?.items.find((entry) => entry.id === itemId);
  if (!home || !item || !isBoxed(item) || item.assembly!.done === done) return;
  const assembly = done >= stepsOf(item) ? null : { by: 'player' as const, done };
  setHome({
    ...home,
    items: home.items.map((entry) => (entry.id === itemId ? { ...entry, assembly } : entry)),
  });
}

/** What the room says of a box. The result tells whether it can be used now. */
export function applyAssembly(message: HomeAssemblyServerMessage): boolean {
  const { itemId, done, playerId, elapsedMs } = message;
  const { assembling, setAssembling } = useWorldStore.getState();
  const item = useGameStore.getState().home?.items.find((entry) => entry.id === itemId);
  const wasBox = item !== undefined && isBoxed(item);
  setBoxDone(itemId, done);
  if (playerId) {
    const isMine = playerId === useRoomStore.getState().selfId;
    setAssembling({ itemId, playerId, isMine, done, startedAt: Date.now() - elapsedMs });
  } else if (assembling?.itemId === itemId) setAssembling(null);
  return wasBox && done >= stepsOf(item);
}

// ---------------------------------------------------------------------------
// Paying workers for a box that is at home
// ---------------------------------------------------------------------------

type SendCall = (request: Omit<HomeAssemblyCallClientMessage, 'type'>) => boolean;

let timer: ReturnType<typeof setTimeout> | null = null;

function stopTimer(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}

/** Pays for the rest of a box. A failed or lost try of the same box keeps its id. */
export function callWorkers(item: HomeItem, send: SendCall): void {
  const { assemblyCall: last, setAssemblyCall } = useWorldStore.getState();
  if (last?.isWaiting) return;
  const expectedCoins = assemblyCoins(getFurniture(item.sku)!);
  const requestId = last?.itemId === item.id ? last.requestId : globalThis.crypto.randomUUID();
  const call = { requestId, itemId: item.id, expectedCoins };
  if (!send(call)) {
    setAssemblyCall({ ...call, isWaiting: false, error: 'editor.offline' });
    return;
  }
  setAssemblyCall({ ...call, isWaiting: true, error: null });
  stopTimer();
  timer = setTimeout(() => {
    timer = null;
    const waiting = useWorldStore.getState().assemblyCall;
    if (waiting?.requestId !== requestId) return;
    setAssemblyCall({ ...waiting, isWaiting: false, error: 'editor.error.timeout' });
    // It may have been charged.
    void refreshChangedHome();
  }, ASSEMBLY_CALL_TIMEOUT_MS);
}

/** The connection came back while a payment was waiting: the same request gets its answer. */
export function resumeAssemblyCall(send: SendCall): void {
  const call = useWorldStore.getState().assemblyCall;
  if (!call?.isWaiting) return;
  const { requestId, itemId, expectedCoins } = call;
  send({ requestId, itemId, expectedCoins });
}

/** The workers are paid: `homeSaved` has set the new home and the balance. */
export function assemblyCallAnswered(requestId: string): boolean {
  const { assemblyCall, setAssemblyCall } = useWorldStore.getState();
  if (assemblyCall?.requestId !== requestId) return false;
  stopTimer();
  setAssemblyCall(null);
  const { home, panel, closePanel } = useGameStore.getState();
  // An empty list is of no use.
  if (panel === 'boxes' && home && openBoxes(home.items, undefined).length === 0) closePanel();
  return true;
}

export function assemblyCallRejected({ requestId, code }: HomeSaveRejectedServerMessage): void {
  const { assemblyCall, setAssemblyCall } = useWorldStore.getState();
  if (assemblyCall?.requestId !== requestId) return;
  stopTimer();
  setAssemblyCall({ ...assemblyCall, isWaiting: false, error: `editor.error.${code}` });
}
