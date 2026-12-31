import {
  getSeatExit,
  planBedtime,
  seatKey,
  type BedtimePlan,
  type InteractableObject,
} from '@the-simsis/game-config';
import type { BedServerMessage, BedVisit, Vec2 } from '@the-simsis/game-types';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { cancelPendingSit } from '../interactions/localActions';
import { localPlayerRuntime } from '../systems/localPlayer';
import { findInteractable } from './activeWorld';

/**
 * Who is in a bed, on the way there or getting up (TASK-098). The room says who and since when; the shared plan
 * says the rest, and the scene in `scene/home/bed/` shows it.
 */

/** Somebody in a bed, by the clock of this browser. */
export interface BedView extends Pick<BedVisit, 'objectId' | 'seatIndex' | 'from' | 'heading'> {
  /** Another one for each visit. */
  readonly id: number;
  readonly clothes: BedVisit['clothes'];
  readonly startedAt: number;
  /** When they were asked to get up, in seconds since it began. */
  readonly leavesAt: number | null;
  readonly bed: InteractableObject;
  readonly plan: BedtimePlan;
}

export type BedViews = Readonly<Record<string, BedView>>;

/** A message that comes later than this against the others corrects the clock; less would only be seen as a jump. */
const CLOCK_SLACK_MS = 600;
/** How long the room has to answer before it is asked again. */
const ASK_AGAIN_MS = 1500;

let lastId = 0;
let askedAt = -Infinity;
/** Visits to a bed that this browser has not heard of yet: the news can come before the furniture. */
const waiting = new Map<string, { readonly visit: BedVisit; readonly at: number }>();

const views = (): BedViews => useWorldStore.getState().beds;

/** The bed of the player of this window. */
export function ownBed(): BedView | null {
  const { selfId } = useRoomStore.getState();
  return (selfId && views()[selfId]) || null;
}

/** On a seat, in a bed, or between that and standing: whoever wants to walk gets up first. */
export const isSettled = (): boolean =>
  localPlayerRuntime.seated !== null || localPlayerRuntime.transition !== null || ownBed() !== null;

/** The seats that somebody else has a bed by. */
export function occupiedBeds(): string[] {
  const { selfId } = useRoomStore.getState();
  return Object.entries(views()).flatMap(([playerId, { objectId, seatIndex }]) =>
    playerId === selfId ? [] : [seatKey(objectId, seatIndex)],
  );
}

/** The character has got to the bed. The room answers with the visit, or with why not. */
export function goToBed(objectId: string, seatIndex: number): void {
  cancelPendingSit();
  askedAt = -Infinity;
  // The room keeps the last position it was told, and it may still be a step behind.
  roomClient.sendPosition(localPlayerRuntime.position, localPlayerRuntime.rotation, false);
  roomClient.sendAction({ actionId: 'sleep', objectId, seatIndex });
}

/**
 * Wakes up, or stops going to bed. Nobody is left half dressed: `movement` waits until they are up and in their
 * own clothes. False without a bed to leave.
 */
export function requestGetUp(movement?: { target: Vec2; running: boolean }): boolean {
  const own = ownBed();
  if (!own) return false;
  if (movement) localPlayerRuntime.pendingStandMovement = movement;
  if (own.leavesAt === null && Date.now() - askedAt > ASK_AGAIN_MS) {
    askedAt = Date.now();
    roomClient.sendAction({ actionId: 'stand' });
  }
  return true;
}

/** All of it has been shown. */
export const finishBed = (): boolean => roomClient.sendAction({ actionId: 'stand' });

function viewOf(visit: BedVisit, before: BedView | undefined): BedView | null {
  const { objectId, seatIndex, from, heading, clothes, elapsedMs, leavesAtMs } = visit;
  const isSame =
    before?.objectId === objectId && before.from.x === from.x && before.from.z === from.z;
  const bed = isSame ? before.bed : findInteractable(objectId);
  if (!bed) return null;
  const leavesAt = leavesAtMs === null ? null : leavesAtMs / 1000;
  const plan = planBedtime({ bed, seatIndex }, { from, heading, clothes, leavesAt });
  if (!plan) return null;
  const began = Date.now() - elapsedMs;
  const isOnTime = isSame && Math.abs(began - before.startedAt) < CLOCK_SLACK_MS;
  if (!isSame) lastId += 1;
  const [id, startedAt] = [isSame ? before.id : lastId, isOnTime ? before.startedAt : began];
  return { id, objectId, seatIndex, from, heading, clothes, startedAt, leavesAt, bed, plan };
}

function setView(playerId: string, view: BedView | null): void {
  const { [playerId]: _gone, ...others } = views();
  useWorldStore.getState().setBeds(view ? { ...others, [playerId]: view } : others);
}

export function bedNews({ playerId, visit }: BedServerMessage): void {
  const before = views()[playerId];
  const view = visit && viewOf(visit, before);
  if (visit && !view) waiting.set(playerId, { visit, at: Date.now() });
  else waiting.delete(playerId);
  setView(playerId, view);
  if (playerId !== useRoomStore.getState().selfId) return;
  if (view && !before) holdStill();
  else if (!view && before) stepOut(before);
}

/** Nothing that was asked for before goes on. */
function holdStill(): void {
  cancelPendingSit();
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
  localPlayerRuntime.pendingStandMovement = null;
}

/** The player is where the visit ends, which is where the room has them, and goes on from there. */
function stepOut({ plan, bed, seatIndex }: BedView): void {
  const { position, heading } = plan.end;
  localPlayerRuntime.position = { ...position };
  localPlayerRuntime.rotation = heading;
  // It is as near the bed as who sits down on it: the walk goes back the way it came.
  localPlayerRuntime.seatExit = getSeatExit(bed, seatIndex);
  const next = localPlayerRuntime.pendingStandMovement;
  localPlayerRuntime.pendingStandMovement = null;
  if (!next) return;
  localPlayerRuntime.clickTarget = { ...next.target };
  localPlayerRuntime.running = next.running;
}

export function playerLeftBed(playerId: string): void {
  waiting.delete(playerId);
  if (views()[playerId]) setView(playerId, null);
}

useGameStore.subscribe(({ home }, before) => {
  if (home === before.home) return;
  for (const [playerId, { visit, at }] of [...waiting]) {
    const elapsedMs = visit.elapsedMs + Date.now() - at;
    bedNews({ type: 'bed', playerId, visit: { ...visit, elapsedMs } });
  }
});

// Without a connection nobody counts the time.
useRoomStore.subscribe((state, before) => {
  if (state.status === before.status || state.status === 'online') return;
  waiting.clear();
  const own = ownBed();
  const { setBeds, setModesty } = useWorldStore.getState();
  if (Object.keys(views()).length === 0) return;
  localPlayerRuntime.pendingStandMovement = null;
  setBeds({});
  setModesty(null);
  if (own) stepOut(own);
});
