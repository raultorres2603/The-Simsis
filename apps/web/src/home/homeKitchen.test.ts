import {
  STARTER_HOME,
  getMealSpot,
  getRecipe,
  translate,
  type HomeUse,
} from '@the-simsis/game-config';
import type { HomeDish, HomeItem, HomeKitchen, HomePlate } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./homeApi', () => ({ refreshChangedHome: vi.fn(), refreshHome: vi.fn() }));
vi.mock('../auth/client', () => ({ getSupabaseClient: () => null, isAuthConfigured: () => false }));
const room = {
  sendCookStart: vi.fn((_order: object) => true),
  sendCook: vi.fn((_action: string) => true),
  sendFood: vi.fn((_action: string, _id: string) => true),
  sendPlate: vi.fn((_id: string, _how: string) => true),
  sendAssembly: vi.fn(() => true),
  sendPosition: vi.fn(),
  sendAction: vi.fn(),
};
vi.mock('../net/roomClient', () => ({ roomClient: room }));

const { useGameStore } = await import('../state/useGameStore');
const { useRoomStore } = await import('../state/useRoomStore');
const { useWorldStore } = await import('../state/useWorldStore');
const { getActiveHouse } = await import('../game/world/activeWorld');
const { localPlayerRuntime } = await import('../game/systems/localPlayer');
const { placeRuntime } = await import('../game/world/placeState');
const { completePendingPlace } = await import('../game/world/placeActions');
const { requestObjectAction } = await import('../game/interactions/actionExecutor');
const { menuOptions } = await import('../ui/hud/menuOptions');
const {
  activityDone,
  discardDish,
  kitchenNews,
  kitchenRefused,
  requestCooking,
  requestServing,
  requestStoring,
  requestWardrobe,
  requestWashing,
  servingArrived,
  stopActivity,
  wardrobeIsOpen,
} = await import('../game/world/homeActivity');
const { COOK_ORDER_TIMEOUT_MS, cookedSeconds, dishOnWorktop, payRecipe, resumeCookOrder } =
  await import('./homeKitchen');

const world = () => useWorldStore.getState();
const game = () => useGameStore.getState();
const text = (key: Parameters<typeof translate>[1], params?: Record<string, string>) =>
  translate(game().locale, key, params);

const missing = (use: HomeUse) =>
  text('kitchen.missing', { things: text(`kitchen.station.${use}`) });

const DISH: HomeDish = {
  id: 'dish',
  recipeId: 'roast-chicken',
  servings: 2,
  cookedServings: 4,
  place: 'worktop',
  keepsMs: 60_000,
};
const tableSpot = () => {
  const chair = getActiveHouse().objects.find((object) => object.id === 'house-chair-n')!;
  return getMealSpot(chair, 0)!;
};
const plate = (): HomePlate => {
  const { x, z } = tableSpot();
  return { id: 'plate', recipeId: 'roast-chicken', x, z };
};
const news = (change: Partial<HomeKitchen>, paid?: { requestId: string; coinsAfter: number }) =>
  kitchenNews({
    type: 'home-kitchen',
    kitchen: { cooking: null, dishes: [], plates: [], ...change },
    ...(paid ? { paid } : {}),
  });
const cooking = (doneMs: number, playerId: string | null): Partial<HomeKitchen> => ({
  cooking: { recipeId: 'roast-chicken', servings: 2, doneMs, playerId },
});
/** The walk is over. */
const arrive = () => {
  const { approach } = placeRuntime.pending!;
  localPlayerRuntime.position = { ...approach };
  localPlayerRuntime.clickTarget = null;
  completePendingPlace();
};
const setItems = (items: readonly HomeItem[]) =>
  game().setHome({ ...game().home!, items, structure: STARTER_HOME.structure });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 28, 12));
  vi.stubGlobal('window', globalThis);
  for (const mock of Object.values(room)) mock.mockClear();
  world().setMap('house', null);
  world().setBusy(false);
  world().setHeldItem(null);
  game().closePanel();
  game().dismissToast();
  game().setHome({ ...STARTER_HOME, layoutRevision: 1, delivery: null } as never);
  useRoomStore.setState({ status: 'online', selfId: 'me' });
  Object.assign(localPlayerRuntime, {
    position: { x: 3.5, z: -1.75 },
    clickTarget: null,
    seated: null,
    transition: null,
    recovery: null,
  });
  placeRuntime.pending = null;
  news({});
});
afterEach(() => {
  world().setActivity(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the wardrobe (TASK-087)', () => {
  it('is the only way to the editor of the character, and only at home', () => {
    world().setMap('plaza', null);
    requestWardrobe();
    expect(game().toast).toBe(text('wardrobe.goHome'));
    expect(placeRuntime.pending).toBeNull();
    world().setMap('house', null);
    requestWardrobe();
    expect(localPlayerRuntime.clickTarget).not.toBeNull();
    expect(game().panel).toBeNull();
    arrive();
    expect(world().activity?.request).toEqual({ kind: 'dress', itemId: 'house-wardrobe' });
    expect(world().activity?.usedIds).toEqual(new Set(['house-wardrobe']));
    expect(game().panel).toBeNull();
    wardrobeIsOpen();
    expect(game().panel).toBe('avatar');
    // Its doors close after the editor, and then it is over.
    game().closePanel();
    expect(world().activity?.closingAt).toBe(Date.now());
    activityDone(world().activity!);
    expect(world().activity).toBeNull();
  });

  it('has to be in its place and put together', () => {
    const { items } = STARTER_HOME;
    setItems(items.map((item) => (item.sku === 'wardrobe' ? { ...item, at: null } : item)));
    requestWardrobe();
    expect(game().toast).toBe(text('wardrobe.missing'));
    const assembly = { by: 'player', done: 3 } as const;
    setItems(items.map((item) => (item.sku === 'wardrobe' ? { ...item, assembly } : item)));
    requestWardrobe('house-wardrobe');
    expect(placeRuntime.pending).toBeNull();
  });
});

describe('paying for a recipe', () => {
  const salad = getRecipe('garden-salad')!;
  const order = () => world().cookOrder!;

  it('charges what the servings cost, keeps the id of a lost try, and walks to the fridge', () => {
    payRecipe(salad, 4, room.sendCookStart);
    expect(room.sendCookStart).toHaveBeenCalledWith({
      requestId: order().requestId,
      recipeId: 'garden-salad',
      servings: 4,
      expectedCoins: 760,
    });
    payRecipe(salad, 4, room.sendCookStart);
    expect(room.sendCookStart).toHaveBeenCalledTimes(1);
    const { requestId } = order();
    resumeCookOrder(room.sendCookStart);
    expect(room.sendCookStart).toHaveBeenLastCalledWith(expect.objectContaining({ requestId }));
    vi.advanceTimersByTime(COOK_ORDER_TIMEOUT_MS);
    expect(order()).toMatchObject({ isWaiting: false, error: 'kitchen.error.unavailable' });
    payRecipe(salad, 4, room.sendCookStart);
    expect(order().requestId).toBe(requestId);

    game().openPanel('kitchen');
    news(cooking(0, null), { requestId, coinsAfter: 500 });
    expect(game().coins).toBe(500);
    expect(world().cookOrder).toBeNull();
    expect(game().panel).toBeNull();
    arrive();
    expect(room.sendCook).toHaveBeenCalledWith('resume');
  });

  it('says why it was refused, and asks again with the same id: it may have been paid', () => {
    payRecipe(salad, 1, room.sendCookStart);
    const { requestId } = order();
    kitchenRefused({ type: 'home-kitchen-rejected', requestId, code: 'insufficient-funds' });
    expect(order()).toMatchObject({ isWaiting: false, error: 'kitchen.error.insufficient-funds' });
    kitchenRefused({ type: 'home-kitchen-rejected', requestId, code: 'unavailable' });
    payRecipe(salad, 1, room.sendCookStart);
    expect(room.sendCookStart).toHaveBeenLastCalledWith(expect.objectContaining({ requestId }));
    kitchenRefused({ type: 'home-kitchen-rejected', requestId, code: 'unavailable' });
    payRecipe(salad, 1, () => false);
    expect(order().error).toBe('kitchen.offline');
  });
});

describe('cooking', () => {
  it('begins when the room says so, goes on from what is done, and ends with the dish', () => {
    news(cooking(16_000, null));
    requestCooking();
    arrive();
    expect(world().activity).toBeNull();
    news(cooking(16_000, 'me'));
    expect(world().activity).toMatchObject({
      fromSeconds: 16,
      request: { kind: 'cook', recipeId: 'roast-chicken', servings: 2 },
    });
    vi.advanceTimersByTime(3_000);
    expect(cookedSeconds(world().kitchen!.cooking!)).toBeCloseTo(19);
    const { id } = world().activity!;
    // News of something else do not begin it again.
    news(cooking(19_000, 'me'));
    expect(world().activity!.id).toBe(id);
    activityDone(world().activity!);
    expect(room.sendCook).toHaveBeenLastCalledWith('stop');
    news({ dishes: [DISH] });
    expect(world().activity).toBeNull();
    expect(dishOnWorktop(world().kitchen)?.id).toBe('dish');
    expect(game().toast).toBe(text('kitchen.done', { name: text('recipe.roast-chicken') }));
  });

  it('stops when the player wants something else, or the connection is lost', () => {
    news(cooking(0, 'me'));
    stopActivity();
    expect(world().activity).toBeNull();
    expect(room.sendCook).toHaveBeenLastCalledWith('stop');
    stopActivity();
    expect(room.sendCook).toHaveBeenCalledTimes(1);

    news(cooking(8_000, null));
    news(cooking(8_000, 'me'));
    useRoomStore.getState().setStatus('reconnecting');
    expect(world().activity).toBeNull();
    expect(world().kitchen!.cooking!.by).toBeNull();
  });
});

describe('food', () => {
  it('is served from the cabinet of the plates and comes to the hands', () => {
    news({ dishes: [DISH] });
    requestServing(world().kitchen!.dishes[0]!);
    arrive();
    expect(world().activity?.request.kind).toBe('serve');
    // The cabinet and the worktop, and nothing else.
    expect(world().activity?.usedIds.size).toBe(2);
    activityDone(world().activity!);
    expect(room.sendFood).toHaveBeenCalledWith('serve', 'dish');
    servingArrived({
      type: 'home-serving',
      orderId: '00000000-0000-4000-8000-000000000001',
      recipeId: 'roast-chicken',
    });
    expect(world().activity).toBeNull();
    expect(world().heldItem).toMatchObject({ kind: 'food', itemId: 'roast-chicken' });
    // With the plate in the hands there is nothing else to do.
    requestStoring(world().kitchen!.dishes[0]!);
    expect(placeRuntime.pending).toBeNull();
    expect(game().toast).toBe(text('kitchen.handsFull'));
  });

  it('needs every piece on the way, and not only the first one', () => {
    news({ dishes: [DISH], plates: [plate()] });
    // Something stands on each of the two worktops, and the plates are still in the cabinet.
    const bases = STARTER_HOME.items.filter(({ sku }) => sku === 'kitchen-base');
    const onTop = bases.map(({ id, at }) => ({
      id: `on-${id}`,
      sku: 'microwave',
      at,
      paidCoins: 1,
    }));
    setItems([...STARTER_HOME.items, ...onTop]);
    requestServing(world().kitchen!.dishes[0]!);
    expect(placeRuntime.pending).toBeNull();
    expect(game().toast).toBe(missing('worktop'));

    setItems(STARTER_HOME.items.filter(({ sku }) => !/^kitchen-(base|wall-unit)$/.test(sku)));
    requestWashing(plate(), 'sink');
    expect(placeRuntime.pending).toBeNull();
    expect(game().toast).toBe(missing('cupboard'));
  });

  it('is left alone when a piece has gone during the walk', () => {
    news({ dishes: [DISH] });
    requestStoring(world().kitchen!.dishes[0]!);
    setItems(STARTER_HOME.items.filter(({ sku }) => !sku.startsWith('fridge')));
    arrive();
    expect(world().activity).toBeNull();
    expect(game().toast).toBe(missing('fridge'));
  });

  it('is thrown away when the room says so, and not before', () => {
    news({ dishes: [DISH] });
    const discard = () => discardDish(world().kitchen!.dishes[0]!);
    const thrown = text('kitchen.discarded', { name: text('recipe.roast-chicken') });
    discard();
    expect(game().toast).toBeNull();
    kitchenRefused({ type: 'home-kitchen-rejected', code: 'rate-limited' });
    expect(game().toast).toBe(text('kitchen.error.rate-limited'));
    news({});
    expect(game().toast).not.toBe(thrown);

    news({ dishes: [DISH] });
    discard();
    news({});
    expect(game().toast).toBe(thrown);
  });

  it('that has gone off can only be thrown away', () => {
    news({ dishes: [DISH] });
    vi.advanceTimersByTime(60_000);
    const options = menuOptions({ kind: 'dish', id: 'dish' });
    expect(options.map(({ id, blocked }) => [id, blocked])).toEqual([
      ['serve', 'kitchen.goneOff'],
      ['store', 'kitchen.goneOff'],
      ['discard', null],
    ]);
    requestServing(world().kitchen!.dishes[0]!);
    expect(placeRuntime.pending).toBeNull();
    options[2]!.run();
    expect(room.sendFood).toHaveBeenCalledWith('discard', 'dish');
  });

  it('is let go when the room refuses it', () => {
    news({ dishes: [DISH] });
    requestStoring(world().kitchen!.dishes[0]!);
    arrive();
    kitchenRefused({ type: 'home-kitchen-rejected', code: 'fridge-full' });
    expect(world().activity).toBeNull();
    expect(game().toast).toBe(text('kitchen.error.fridge-full'));
  });
});

describe('dirty plates', () => {
  it('are washed by hand, and in a dishwasher only when there is one', () => {
    news({ plates: [plate()] });
    const blocked = () =>
      menuOptions({ kind: 'plate', id: 'plate' }).map((option) => [option.id, option.blocked]);
    expect(blocked()).toEqual([
      ['sink', null],
      ['dishwasher', 'kitchen.dishwasher.missing'],
    ]);
    const dishwasher = {
      id: 'dw',
      sku: 'dishwasher',
      at: { x: 30, z: 8, rotation: 0 },
      paidCoins: 1,
    };
    setItems([...STARTER_HOME.items, dishwasher]);
    expect(blocked()[1]).toEqual(['dishwasher', null]);
    requestWashing(plate(), 'sink');
    arrive();
    activityDone(world().activity!);
    expect(room.sendPlate).toHaveBeenCalledWith('plate', 'sink');
    news({});
    expect(world().activity).toBeNull();
    expect(game().toast).toBe(text('kitchen.washed'));
  });

  it('keep others from being put on them', () => {
    news({ plates: [plate()] });
    world().setHeldItem({
      kind: 'food',
      itemId: 'roast-chicken',
      orderId: 'x',
      expiresAt: Date.now() + 9_999,
      status: 'held',
    });
    requestObjectAction('house-chair-n', 'dine');
    expect(localPlayerRuntime.pendingSit).toBeNull();
    expect(game().toast).toBe(text('kitchen.plateInTheWay'));
    requestObjectAction('house-chair-s', 'dine');
    expect(localPlayerRuntime.pendingSit).toMatchObject({ objectId: 'house-chair-s' });
  });
});
