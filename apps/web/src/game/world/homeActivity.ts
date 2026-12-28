import {
  dishSpot,
  getEdible,
  getRecipe,
  pieceCentre,
  getFurniture,
  planRoute,
  plateSpot,
  standBefore,
  standsBeside,
  translate,
  type HomePieces,
  type HomeUse,
  type MessageKey,
} from '@the-simsis/game-config';
import type {
  HomeItem,
  HomeKitchenRejectedServerMessage,
  HomeKitchenServerMessage,
  HomePlate,
  HomeServingServerMessage,
  PlateWash,
  RecipeId,
  Vec2,
} from '@the-simsis/game-types';
import {
  cookOrderRejected,
  dishOnWorktop,
  hasGoneOff,
  recipeName,
  setKitchen,
  stationNames,
  usablePieces,
  usablePiecesFor,
  type KitchenDish,
  type KitchenView,
} from '../../home/homeKitchen';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { requestStandUp } from '../interactions/actionExecutor';
import { cancelPendingSit } from '../interactions/localActions';
import { planBeats, usedPieces } from '../scene/home/activity/activityPlan';
import { localPlayerRuntime } from '../systems/localPlayer';
import { getActiveHouse, getActiveNavGrid } from './activeWorld';
import { stopAssembly } from './assembleFurniture';
import { holdItem } from './heldItem';
import { cancelPendingPlace, placeRuntime } from './placeState';

/**
 * What the character is asked to do with the furniture of the home (TASK-087): the walk there, the beginning
 * and what comes of it. The scene in `scene/home/activity/` shows the work and says when it is done.
 */

/** What can be done, with what it is done to. */
export type ActivityRequest =
  | { readonly kind: 'dress'; readonly itemId: string }
  | { readonly kind: 'cook'; readonly recipeId: RecipeId; readonly servings: number }
  | { readonly kind: 'serve'; readonly dish: KitchenDish }
  | { readonly kind: 'store'; readonly dish: KitchenDish }
  | { readonly kind: 'wash'; readonly plate: HomePlate; readonly how: PlateWash };

export interface HomeActivity {
  /** Another one each time, also for the same thing. */
  readonly id: number;
  readonly request: ActivityRequest;
  readonly startedAt: number;
  /** The piece for each thing, as they were when it began; and the ones that are used, by id. */
  readonly pieces: HomePieces;
  readonly usedIds: ReadonlySet<string>;
  /** Seconds of the recipe that were done before: where the cook goes on from. */
  readonly fromSeconds: number;
  /** The wardrobe is closed when the editor of the character is. */
  readonly closingAt: number | null;
}

let lastId = 0;

/** The room answers in much less, or it will not. */
const ANSWER_MS = 8000;
/** A left click only walks: this says so once, on something that a right click would use. */
let reminded = false;

function toast(key: MessageKey, params?: Record<string, string | number>): void {
  const { locale, showToast } = useGameStore.getState();
  showToast(translate(locale, key, params));
}

export function remindRightClick(isOnSomething: () => boolean): void {
  if (reminded || !isOnSomething()) return;
  reminded = true;
  toast('controls.rightClick');
}

// ---------------------------------------------------------------------------
// Going there
// ---------------------------------------------------------------------------

/** Distance from the front of a piece to who opens it: room for its doors. */
const STAND_AWAY: Readonly<Record<HomeUse, number>> = {
  fridge: 0.62,
  cupboard: 0.56,
  worktop: 0.33,
  hob: 0.33,
  oven: 0.7,
  sink: 0.33,
  dishwasher: 0.78,
  wardrobe: 0.6,
};

/**
 * The camera looks over the right shoulder of who faces the north wall: a step to the left, what the hands
 * do is seen. Facing any other wall it already is.
 */
const STAND_ASIDE: Partial<Readonly<Record<HomeUse, number>>> = {
  worktop: -0.19,
  hob: -0.1,
  sink: -0.12,
};

export function standAt(use: HomeUse, item: HomeItem): Vec2 | null {
  const aside = item.at?.rotation === 0 ? STAND_ASIDE[use] : 0;
  return standBefore(item, STAND_AWAY[use], getActiveHouse().world.geometry, aside);
}

/** The place from where a point can be reached, on the shortest way. */
export function standNear(point: Vec2, from: Vec2): Vec2 | null {
  const stands = standsBeside(point, getActiveHouse().world.geometry);
  return planRoute(getActiveNavGrid(), from, stands)?.goal ?? null;
}

/** Where the work begins, or null when nobody can get there. */
function firstStand(request: ActivityRequest): Vec2 | null {
  const pieces = usablePieces();
  const at = (use: HomeUse): Vec2 | null => {
    const item = pieces[use];
    return item ? standAt(use, item) : null;
  };
  switch (request.kind) {
    case 'dress': {
      const item = usablePiecesFor('wardrobe').find((entry) => entry.id === request.itemId);
      return item ? standAt('wardrobe', item) : null;
    }
    case 'cook':
      return at('fridge');
    case 'store':
      return at('worktop');
    case 'serve':
      if (getRecipe(request.dish.recipeId)!.servedOn === 'plate') return at('cupboard');
      return at(request.dish.place);
    case 'wash': {
      const { items } = useGameStore.getState().home!;
      const spot = plateSpot(items, getActiveHouse(), request.plate);
      return standNear(spot, localPlayerRuntime.position);
    }
  }
}

function canAct(): boolean {
  const { mapId, busy, homeEditor } = useWorldStore.getState();
  return mapId === 'house' && !busy && !homeEditor && Boolean(useGameStore.getState().home);
}

/** Whether the home has every piece the work goes through, and not only the first; says what it lacks. */
function hasPieces(request: ActivityRequest): boolean {
  const pieces = piecesOf(request);
  const places = new Set(planBeats(request).beats.map(({ place }) => place));
  const missing = [...places].filter(
    (place): place is HomeUse => place !== 'plate' && !pieces[place],
  );
  if (missing.length === 0) return true;
  toast('kitchen.missing', { things: stationNames(missing) });
  return false;
}

/** Takes the character to where the work begins, from a seat too; `beginActivity` runs on arrival. */
function goAndDo(request: ActivityRequest): void {
  if (!canAct() || !hasPieces(request)) return;
  const approach = firstStand(request);
  const from = localPlayerRuntime.position;
  if (!approach || !planRoute(getActiveNavGrid(), from, [approach])?.exact) {
    toast('action.unreachable');
    return;
  }
  stopActivity();
  stopAssembly();
  cancelPendingSit();
  placeRuntime.pending = { target: { kind: 'activity', request }, approach };
  if (localPlayerRuntime.seated || localPlayerRuntime.transition) {
    requestStandUp(approach);
    return;
  }
  localPlayerRuntime.clickTarget = { ...approach };
  localPlayerRuntime.running = false;
  localPlayerRuntime.activePath = null;
}

/** Hands with a coffee in them cannot do anything else. */
function handsAreFree(): boolean {
  if (!useWorldStore.getState().heldItem) return true;
  toast('kitchen.handsFull');
  return false;
}

// ---------------------------------------------------------------------------
// What the player asks for
// ---------------------------------------------------------------------------

/** The only way to the editor of the character: a wardrobe of the player's own home. */
export function requestWardrobe(itemId?: string): void {
  if (useWorldStore.getState().mapId !== 'house') {
    toast('wardrobe.goHome');
    return;
  }
  const wardrobes = usablePiecesFor('wardrobe');
  const item = itemId ? wardrobes.find((entry) => entry.id === itemId) : usablePieces().wardrobe;
  if (!item) {
    toast('wardrobe.missing');
    return;
  }
  if (handsAreFree()) goAndDo({ kind: 'dress', itemId: item.id });
}

/** Begins the dish that is paid, or goes on with it. */
export function requestCooking(): void {
  const cooking = useWorldStore.getState().kitchen?.cooking;
  if (!cooking || cooking.by === 'me') return;
  const { recipeId, servings } = cooking;
  if (handsAreFree()) goAndDo({ kind: 'cook', recipeId, servings });
}

export function requestServing(dish: KitchenDish): void {
  if (hasGoneOff(dish)) toast('kitchen.error.gone-off');
  else if (handsAreFree()) goAndDo({ kind: 'serve', dish });
}

export function requestStoring(dish: KitchenDish): void {
  if (hasGoneOff(dish)) toast('kitchen.error.gone-off');
  else if (handsAreFree()) goAndDo({ kind: 'store', dish });
}

export function requestWashing(plate: HomePlate, how: PlateWash): void {
  if (handsAreFree()) goAndDo({ kind: 'wash', plate, how });
}

/** The dish that is being thrown away, until the room answers. */
let discarding: KitchenDish | null = null;

export function discardDish(dish: KitchenDish): void {
  if (roomClient.sendFood('discard', dish.id)) discarding = dish;
  else toast('kitchen.offline');
}

export function discardCooking(): void {
  stopActivity();
  if (!roomClient.sendCook('discard')) toast('kitchen.offline');
}

// ---------------------------------------------------------------------------
// The work
// ---------------------------------------------------------------------------

/** The pieces for a request: any wardrobe will do, but it is one that was asked for. */
function piecesOf(request: ActivityRequest): HomePieces {
  const pieces = usablePieces();
  if (request.kind !== 'dress') return pieces;
  const wardrobe = usablePiecesFor('wardrobe').find((item) => item.id === request.itemId);
  return wardrobe ? { ...pieces, wardrobe } : pieces;
}

function start(request: ActivityRequest, fromSeconds = 0): void {
  lastId += 1;
  const pieces = piecesOf(request);
  const used = [...usedPieces(request, pieces).values()];
  useWorldStore.getState().setActivity({
    pieces,
    usedIds: new Set(used.map((item) => item.id)),
    id: lastId,
    request,
    startedAt: Date.now(),
    fromSeconds,
    closingAt: null,
  });
}

/** The room counts from now: the cook begins, or goes on from the seconds that are done. */
export function startCooking(recipeId: RecipeId, servings: number, fromSeconds: number): void {
  start({ kind: 'cook', recipeId, servings }, fromSeconds);
}

/** The character has arrived. */
export function beginActivity(request: ActivityRequest): void {
  // Another window may have changed the furniture during the walk.
  if (!hasPieces(request)) return;
  // The room keeps the last position it was told, and it may still be a step behind.
  roomClient.sendPosition(localPlayerRuntime.position, localPlayerRuntime.rotation, false);
  if (request.kind !== 'cook') {
    start(request);
    return;
  }
  // The room says when the clock of the kitchen begins.
  if (!roomClient.sendCook('resume')) toast('kitchen.offline');
}

/** Stops what the character is doing, if it is anything. The finished steps of a recipe stay. */
export function stopActivity(): void {
  const { activity, setActivity } = useWorldStore.getState();
  if (!activity) return;
  setActivity(null);
  if (activity.request.kind === 'cook') roomClient.sendCook('stop');
}

/** The doors of the wardrobe are open. */
export function wardrobeIsOpen(): void {
  if (useGameStore.getState().panel === null) useGameStore.getState().openPanel('avatar');
}

/** The end of the work, as the scene has shown it. The room has the last word. */
export function activityDone({ request }: HomeActivity): void {
  const { setActivity } = useWorldStore.getState();
  const isSent = (() => {
    switch (request.kind) {
      case 'dress':
        return true;
      case 'cook':
        // The room ends the dish, which takes the activity away.
        return roomClient.sendCook('stop');
      case 'serve':
      case 'store':
        return roomClient.sendFood(request.kind, request.dish.id);
      case 'wash':
        return roomClient.sendPlate(request.plate.id, request.how);
    }
  })();
  if (!isSent) toast('kitchen.offline');
  if (!isSent || request.kind === 'dress') {
    setActivity(null);
    return;
  }
  awaitAnswer();
}

let answer: ReturnType<typeof setTimeout> | null = null;

/** Nobody stands for ever with a plate in the hands. */
function awaitAnswer(): void {
  if (answer) clearTimeout(answer);
  const { activity } = useWorldStore.getState();
  answer = setTimeout(() => {
    answer = null;
    const { activity: now, setActivity } = useWorldStore.getState();
    if (now && now.id === activity?.id) setActivity(null);
  }, ANSWER_MS);
}

// ---------------------------------------------------------------------------
// What the room says
// ---------------------------------------------------------------------------

const NEWS: Readonly<Record<'store' | PlateWash, MessageKey>> = {
  store: 'kitchen.stored',
  sink: 'kitchen.washed',
  dishwasher: 'kitchen.loaded',
};

/** Whether what the character was doing has been done, going by what there is now. */
function isSettled({ request }: HomeActivity): boolean {
  const { kitchen } = useWorldStore.getState();
  switch (request.kind) {
    case 'dress':
    case 'serve':
      return false;
    case 'cook':
      return kitchen?.cooking?.by !== 'me';
    case 'store':
      return dishOnWorktop(kitchen)?.id !== request.dish.id;
    case 'wash':
      return !kitchen?.plates.some((plate) => plate.id === request.plate.id);
  }
}

/** Says that a dish has been thrown away, once it is not there. */
function tellDiscarded({ dishes }: KitchenView): void {
  if (!discarding || dishes.some(({ id }) => id === discarding?.id)) return;
  toast('kitchen.discarded', { name: recipeName(discarding.recipeId) });
  discarding = null;
}

export function kitchenNews(message: HomeKitchenServerMessage): void {
  const before = useWorldStore.getState().kitchen;
  const isPaid = setKitchen(message);
  const { kitchen, activity, setActivity } = useWorldStore.getState();
  const wasMine = before?.cooking?.by === 'me';
  const cooking = kitchen!.cooking;

  if (cooking?.by === 'me' && !wasMine) {
    const { recipeId, servings, doneSeconds } = cooking;
    startCooking(recipeId, servings, doneSeconds);
  } else if (activity && isSettled(activity)) {
    setActivity(null);
    const { request } = activity;
    if (request.kind === 'store') {
      toast(NEWS.store, { name: recipeName(request.dish.recipeId) });
    }
    if (request.kind === 'wash') toast(NEWS[request.how]);
  }
  tellDiscarded(kitchen!);
  const dish = dishOnWorktop(kitchen);
  if (before?.cooking && !cooking && dish && !dishOnWorktop(before)) {
    toast('kitchen.done', { name: recipeName(dish.recipeId) });
  }
  if (isPaid) {
    if (useGameStore.getState().panel === 'kitchen') useGameStore.getState().closePanel();
    requestCooking();
  }
}

/** A serving is in the hands: it is eaten as anything from a café. */
export function servingArrived({ orderId, recipeId }: HomeServingServerMessage): void {
  const { activity, setActivity } = useWorldStore.getState();
  if (activity?.request.kind === 'serve') setActivity(null);
  if (getEdible(recipeId)) holdItem('food', recipeId, orderId);
}

export function kitchenRefused(message: HomeKitchenRejectedServerMessage): void {
  if (cookOrderRejected(message)) return;
  discarding = null;
  useWorldStore.getState().setActivity(null);
  toast(`kitchen.error.${message.code}`);
}

// ---------------------------------------------------------------------------
// For the scene
// ---------------------------------------------------------------------------

/** Where a dish that is out stands now. Null without a worktop for it. */
export const worktopSpot = () => dishSpot(usablePieces());

/** The way somebody looks when they use a piece: at its front. */
export function headingTo(item: HomeItem): number {
  return pieceCentre(getFurniture(item.sku)!, item.at!).rotation + Math.PI;
}

// The wardrobe closes when the editor of the character does.
useGameStore.subscribe((state, before) => {
  if (before.panel !== 'avatar' || state.panel === 'avatar') return;
  const { activity, setActivity } = useWorldStore.getState();
  if (activity?.request.kind === 'dress') setActivity({ ...activity, closingAt: Date.now() });
});

// Without a connection nobody counts the time: the player goes on when it is back.
useRoomStore.subscribe((state, before) => {
  if (state.status === before.status || state.status === 'online') return;
  const { activity, setActivity, setKitchen: keep, kitchen } = useWorldStore.getState();
  if (activity && activity.request.kind !== 'dress') setActivity(null);
  if (kitchen?.cooking?.by) keep({ ...kitchen, cooking: { ...kitchen.cooking, by: null } });
});

// Furnishing ends whatever was going on.
useWorldStore.subscribe((state, before) => {
  if (state.homeEditor && !before.homeEditor && state.activity) {
    stopActivity();
    cancelPendingPlace();
  }
});
