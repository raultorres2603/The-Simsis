import {
  bathroomStand,
  bathroomUse,
  entersRoom,
  homePlan,
  homeRoomAt,
  isWashing,
  pieceCentre,
  getFurniture,
  planBathroom,
  planRoute,
  privateRoomOf,
  translate,
  wayOut,
  type BathroomPlan,
  type BathroomUse,
  type MessageKey,
} from '@the-simsis/game-config';
import type { BathroomServerMessage, BathroomVisit, HomeItem, Vec2 } from '@the-simsis/game-types';
import { isUsable } from '../../home/homeKitchen';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { requestStandUp } from '../interactions/actionExecutor';
import { cancelPendingSit } from '../interactions/localActions';
import { localPlayerRuntime } from '../systems/localPlayer';
import { getActiveHouse, getActiveNavGrid } from './activeWorld';
import { isSettled } from './bed';
import { goToPlace } from './goToPlace';
import { cancelPendingPlace } from './placeState';

/**
 * Toilets, showers and bathtubs of the home (TASK-091): what the player asks for, what everybody in the room does,
 * and the bathroom that closes. The room has the last word on all of it; the scene in `scene/home/bathroom/` shows
 * it.
 */

/** Somebody in the bathroom, by the clock of this browser. */
export interface BathroomView extends Omit<BathroomVisit, 'elapsedMs'> {
  /** Another one for each visit. */
  readonly id: number;
  /** Null while the others are leaving the room. */
  readonly startedAt: number | null;
  readonly plan: BathroomPlan;
  /** The room nobody else may go into, if it can be closed. */
  readonly closedRoom: number | null;
}

export type BathroomViews = Readonly<Record<string, BathroomView>>;

let lastId = 0;
/** Metres from the place outside at which who was led there is free again. */
const LED_THERE = 0.06;
/** Walks that ended somewhere else before it is left to the room, which takes who stays inside out. */
const LEAD_TRIES = 3;
/** How often the player hears that the bathroom is taken, at most. */
const TAKEN_NOTICE_MS = 4000;

function toast(key: MessageKey): void {
  const { locale, showToast } = useGameStore.getState();
  showToast(translate(locale, key));
}

const views = (): BathroomViews => useWorldStore.getState().bathrooms;
const structureNow = () => useGameStore.getState().home?.structure;

/** The visit of the player of this window. */
export function ownVisit(): BathroomView | null {
  const { selfId } = useRoomStore.getState();
  return (selfId && views()[selfId]) || null;
}

/** Whether the character does what it has to and not what the player asks: washing, or on the way out. */
export const isBodyHeld = (): boolean => lead !== null || (ownVisit()?.startedAt ?? null) !== null;

// ---------------------------------------------------------------------------
// What the player asks for
// ---------------------------------------------------------------------------

/** The toilets, showers and bathtubs that can be used, or those for one thing. */
export function bathroomPieces(...uses: readonly BathroomUse[]): HomeItem[] {
  const items = useGameStore.getState().home?.items ?? [];
  return items.filter((item) => {
    const use = item.at && isUsable(item) ? bathroomUse(item) : null;
    return use !== null && (uses.length === 0 || uses.includes(use));
  });
}

export const isInUse = (itemId: string): boolean =>
  Object.values(views()).some((view) => view.itemId === itemId);

/** Takes the character to a piece; `beginBathroom` runs on arrival. */
export function requestBathroom(itemId: string): void {
  const { mapId, busy, homeEditor, heldItem } = useWorldStore.getState();
  const item = bathroomPieces().find((entry) => entry.id === itemId);
  if (mapId !== 'house' || busy || homeEditor || !item || ownVisit() || isBodyHeld()) return;
  if (heldItem) return toast('kitchen.handsFull');
  if (isInUse(itemId)) return toast('bathroom.inUse');
  const approach = bathroomStand(item, getActiveHouse());
  const from = localPlayerRuntime.position;
  if (!approach || !planRoute(getActiveNavGrid(), from, [approach])?.exact) {
    return toast('action.unreachable');
  }
  goToPlace({ kind: 'bathroom', itemId }, approach);
}

function requestNearest(missing: MessageKey, ...uses: readonly BathroomUse[]): void {
  const { x, z } = localPlayerRuntime.position;
  const away = (item: HomeItem): number => {
    const centre = pieceCentre(getFurniture(item.sku)!, item.at!);
    return Math.hypot(centre.x - x, centre.z - z) + (isInUse(item.id) ? 100 : 0);
  };
  const [nearest] = bathroomPieces(...uses).sort((a, b) => away(a) - away(b));
  if (nearest) requestBathroom(nearest.id);
  else toast(missing);
}

export const requestToilet = (): void => requestNearest('bathroom.noToilet', 'toilet');
export const requestWash = (): void => requestNearest('bathroom.noWash', 'shower', 'bathtub');

/** The character has arrived. */
export function beginBathroom(itemId: string): void {
  // The room keeps the last position it was told, and it may still be a step behind.
  roomClient.sendPosition(localPlayerRuntime.position, localPlayerRuntime.rotation, false);
  if (!roomClient.sendBathroom({ type: 'bathroom', action: 'start', itemId }))
    toast('bathroom.offline');
}

/** Ends the washing before its time, or says that all of it has been shown. */
export const finishBathroom = (): boolean =>
  roomClient.sendBathroom({ type: 'bathroom', action: 'finish' });

/** Does not wait for the others any more. */
export function cancelBathroom(): void {
  const { selfId } = useRoomStore.getState();
  if (!selfId || ownVisit()?.startedAt !== null) return;
  // Gone here at once, so that it is asked for only one time. If the room had just begun, it says so.
  if (roomClient.sendBathroom({ type: 'bathroom', action: 'cancel' })) setView(selfId, null);
}

// ---------------------------------------------------------------------------
// What the room says
// ---------------------------------------------------------------------------

/** The visit as this browser works it out, or null when it does not know the piece. */
function viewOf(visit: BathroomVisit, before: BathroomView | undefined): BathroomView | null {
  const { itemId, act, from, heading, elapsedMs } = visit;
  const startedAt = elapsedMs === null ? null : Date.now() - elapsedMs;
  const isSame =
    before?.itemId === itemId &&
    before.act === act &&
    before.from.x === from.x &&
    before.from.z === from.z;
  if (isSame) return { ...before, startedAt };
  const { home } = useGameStore.getState();
  const item = home?.items.find((entry) => entry.id === itemId);
  if (!home || !item) return null;
  const { items, structure } = home;
  const house = getActiveHouse();
  const plan = planBathroom(act, { item, items, house, structure, isUsable }, from, heading);
  if (!plan) return null;
  lastId += 1;
  const closedRoom = isWashing(act) ? privateRoomOf(item, house, structure) : null;
  return { id: lastId, itemId, act, from, heading, startedAt, plan, closedRoom };
}

function setView(playerId: string, view: BathroomView | null): void {
  const { [playerId]: _gone, ...others } = views();
  useWorldStore.getState().setBathrooms(view ? { ...others, [playerId]: view } : others);
}

export function bathroomNews({ playerId, visit }: BathroomServerMessage): void {
  const before = views()[playerId];
  const isSelf = playerId === useRoomStore.getState().selfId;
  const view = visit && viewOf(visit, before);
  setView(playerId, view);
  if (isSelf) {
    if (!view && before) stepBack(before);
    else if (view) holdStill();
    return;
  }
  const isNew = view !== null && before?.id !== view.id;
  if (isNew) leadOutOf(view);
  // Whoever was still walking out may stop where they are.
  if (!view && before && lead?.visitId === before.id) lead = null;
}

/** The player is where the visit ends, which is where the room has them. */
function stepBack({ startedAt, plan }: BathroomView): void {
  if (startedAt === null) return;
  localPlayerRuntime.position = { ...plan.end.position };
  localPlayerRuntime.rotation = plan.end.heading;
}

/** Nothing that was asked for before goes on. */
function holdStill(): void {
  cancelPendingSit();
  cancelPendingPlace();
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  localPlayerRuntime.running = false;
}

export function playerLeftBathroom(playerId: string): void {
  const before = views()[playerId];
  if (!before) return;
  setView(playerId, null);
  if (lead?.visitId === before.id) lead = null;
}

/** False when the refusal is of something else. */
export function bathroomRefused(code: string): boolean {
  if (code !== 'bathroom-in-use' && code !== 'bathroom-refused') return false;
  toast(code === 'bathroom-in-use' ? 'bathroom.inUse' : 'bathroom.refused');
  return true;
}

// ---------------------------------------------------------------------------
// The closed bathroom
// ---------------------------------------------------------------------------

/** The player on the way out of a room that somebody needs for them alone. Nobody can stop it. */
let lead: { readonly visitId: number; readonly to: Vec2; tries: number } | null = null;

function leadOutOf({ id, closedRoom }: BathroomView): void {
  const structure = structureNow();
  const { position } = localPlayerRuntime;
  if (closedRoom === null || !structure || homeRoomAt(structure, position) !== closedRoom) return;
  lead = {
    visitId: id,
    to: wayOut(getActiveHouse(), structure, closedRoom, position),
    tries: 0,
  };
  toast('bathroom.leave');
}

/** Keeps the character on the way out, once a frame. Whether the player has to wait meanwhile. */
export function followLead(): boolean {
  if (!lead) return false;
  const { position, transition, clickTarget } = localPlayerRuntime;
  const { to } = lead;
  const isThere = Math.hypot(position.x - to.x, position.z - to.z) < LED_THERE;
  if (isThere || lead.tries > LEAD_TRIES) {
    lead = null;
    return false;
  }
  cancelPendingSit();
  cancelPendingPlace();
  if (isSettled()) {
    if (transition !== 'standing-up') requestStandUp(to);
    return true;
  }
  if (localPlayerRuntime.recovery) return true;
  if (clickTarget?.x !== to.x || clickTarget.z !== to.z) {
    // Something else that was asked for on the way does not count.
    if (!clickTarget) lead.tries += 1;
    localPlayerRuntime.clickTarget = { ...to };
    localPlayerRuntime.running = false;
    localPlayerRuntime.activePath = null;
  }
  return true;
}

let toldAt = 0;

/** Whether a step goes into a bathroom that is closed. Says so, not at every step. */
export function isStepIntoClosed(from: Vec2, to: Vec2): boolean {
  const all = views();
  if (Object.keys(all).length === 0) return false;
  const { selfId } = useRoomStore.getState();
  const structure = structureNow();
  if (!structure) return false;
  const isClosed = Object.entries(all).some(
    ([playerId, { closedRoom }]) =>
      playerId !== selfId && closedRoom !== null && entersRoom(structure, closedRoom, from, to),
  );
  if (isClosed && Date.now() - toldAt > TAKEN_NOTICE_MS) {
    toldAt = Date.now();
    toast('bathroom.occupied');
  }
  return isClosed;
}

/** The doors that stay closed: those of a room where somebody washes. */
export function closedDoors(all: BathroomViews): ReadonlySet<string> {
  const structure = structureNow();
  const rooms = Object.values(all).flatMap(({ closedRoom, startedAt }) =>
    closedRoom !== null && startedAt !== null ? [closedRoom] : [],
  );
  if (!structure || rooms.length === 0) return new Set();
  const sides = [0.3, -0.3] as const;
  const doors = homePlan(structure).doorways.filter(({ axis, across, min, max }) => {
    const along = (min + max) / 2;
    return sides.some((side) => {
      const beside = across + side;
      const point = axis === 'x' ? { x: along, z: beside } : { x: beside, z: along };
      const room = homeRoomAt(structure, point);
      return room !== null && rooms.includes(room);
    });
  });
  return new Set(doors.map(({ id }) => id));
}

// Without a connection nobody counts the time, and in another place there is no bathroom.
function forgetAll(): void {
  const own = ownVisit();
  if (own) stepBack(own);
  lead = null;
  const { setBathrooms, setModesty } = useWorldStore.getState();
  if (Object.keys(views()).length > 0) setBathrooms({});
  setModesty(null);
}
useRoomStore.subscribe((state, before) => {
  if (state.status !== before.status && state.status !== 'online') forgetAll();
});
useWorldStore.subscribe((state, before) => {
  if (state.generation !== before.generation) lead = null;
});
