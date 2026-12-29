import {
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  WORKTOP_KEEPS_SECONDS,
  cookSeconds,
  getRecipe,
} from '@the-simsis/game-config';
import type { HomeDish, HomeItem, HomeKitchen, ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeLayout, HomeStore } from '../home/homeStore';
import type { CookOrder, KitchenResult, KitchenStore } from '../kitchen/kitchenStore';
import type { NeedsStore } from '../needs/needsStore';
import { createSocketAttachment, type SocketAttachment } from './attachment';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    ctx: unknown;
    env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));

const { PlazaRoom } = await import('./PlazaRoom');

/** The needs of TASK-091, for the cases that are about the others. */
const CLEAN = { bladder: 100, hygiene: 100 };
const UID = '00000000-0000-4000-8000-000000000a01';
const uuid = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, '0')}`;
const REQUEST = uuid(500);

const ITEMS: readonly HomeItem[] = STARTER_HOME_ITEMS.map((item, index) => ({
  ...item,
  id: uuid(index),
}));
const idOf = (name: string) => ITEMS[STARTER_HOME_ITEMS.findIndex((item) => item.id === name)]!.id;
const DISHWASHER: HomeItem = {
  id: uuid(90),
  sku: 'dishwasher',
  at: { x: 30, z: 10, rotation: 0 },
  paidCoins: 42_900,
};

class FakeSocket {
  readonly sent: ServerMessage[] = [];
  constructor(public attachment: SocketAttachment) {}
  serializeAttachment(value: SocketAttachment): void {
    this.attachment = structuredClone(value);
  }
  deserializeAttachment(): SocketAttachment {
    return structuredClone(this.attachment);
  }
  send(raw: string): void {
    this.sent.push(JSON.parse(raw) as ServerMessage);
  }
  close(): void {}
  last<T extends ServerMessage['type']>(type: T) {
    return this.sent.filter((message) => message.type === type).at(-1) as
      Extract<ServerMessage, { type: T }> | undefined;
  }
  get kitchen(): HomeKitchen {
    return this.last('home-kitchen')!.kitchen;
  }
  get refusal() {
    return this.sent.at(-1)?.type === 'home-kitchen-rejected'
      ? this.last('home-kitchen-rejected')!.code
      : null;
  }
}

/** Behaves as the functions of the migration, without the money and the clock of the database. */
class FakeKitchenStore implements KitchenStore {
  kitchen: HomeKitchen = { cooking: null, dishes: [], plates: [] };
  readonly orders: CookOrder[] = [];
  readonly saves: { doneMs: number; isWorking: boolean }[] = [];
  readonly ticks: boolean[] = [];
  private next = 700;
  private patch(change: Partial<HomeKitchen>): KitchenResult & { ok: true } {
    this.kitchen = { ...this.kitchen, ...change };
    return { ok: true, kitchen: this.kitchen };
  }
  load = async () => this.kitchen;
  start = async (_uid: string, order: CookOrder) => {
    this.orders.push(order);
    const { recipeId, servings } = order;
    const cooking = { recipeId, servings, doneMs: 0, playerId: null };
    return { ...this.patch({ cooking }), coinsAfter: 1_000 };
  };
  resume = async (): Promise<KitchenResult> =>
    this.kitchen.cooking ? this.patch({}) : { ok: false, code: 'gone' };
  save = async (_uid: string, doneMs: number, isWorking: boolean) => {
    this.saves.push({ doneMs, isWorking });
    const cooking = this.kitchen.cooking!;
    const { recipeId, servings } = cooking;
    if (doneMs < cookSeconds(getRecipe(recipeId)!) * 1000) {
      return this.patch({ cooking: { ...cooking, doneMs } });
    }
    const keepsMs = WORKTOP_KEEPS_SECONDS * 1000;
    const dish: HomeDish = {
      id: uuid(this.next++),
      recipeId,
      servings,
      cookedServings: servings,
      place: 'worktop',
      keepsMs,
    };
    return this.patch({ cooking: null, dishes: [...this.kitchen.dishes, dish] });
  };
  discardCooking = async () => this.patch({ cooking: null });
  storeDish = async (_uid: string, id: string) =>
    this.patch({
      dishes: this.kitchen.dishes.map((dish) =>
        dish.id === id ? { ...dish, place: 'fridge' as const } : dish,
      ),
    });
  discardDish = async (_uid: string, id: string) =>
    this.patch({ dishes: this.kitchen.dishes.filter((dish) => dish.id !== id) });
  serveDish = async (_uid: string, id: string) => {
    const dishes = this.kitchen.dishes
      .map((dish) => (dish.id === id ? { ...dish, servings: dish.servings - 1 } : dish))
      .filter((dish) => dish.servings > 0);
    return { ...this.patch({ dishes }), orderId: uuid(this.next++) };
  };
  leavePlate = async (_uid: string, id: string, { x, z }: { x: number; z: number }) =>
    this.patch({
      plates: [...this.kitchen.plates, { id, recipeId: 'roast-chicken' as const, x, z }],
    });
  washPlate = async (_uid: string, id: string): Promise<KitchenResult> =>
    this.kitchen.plates.some((plate) => plate.id === id)
      ? this.patch({ plates: this.kitchen.plates.filter((plate) => plate.id !== id) })
      : { ok: false, code: 'gone' };
  tickClock = async (_uid: string, isLeaving: boolean) => {
    this.ticks.push(isLeaving);
  };
}

function setup(items: readonly HomeItem[] = ITEMS) {
  const socket = () =>
    new FakeSocket(createSocketAttachment(`house:${UID}`, crypto.randomUUID(), UID));
  const [tab, other] = [socket(), socket()];
  const room = new PlazaRoom({ getWebSockets: () => [tab, other] } as never, {} as never);
  const store = new FakeKitchenStore();
  const layout: HomeLayout = { revision: 1, items, structure: STARTER_STRUCTURE, delivery: null };
  const needs: Partial<NeedsStore> = {
    load: async () => ({
      ok: true,
      found: true,
      values: { hunger: 20, thirst: 50, energy: 50, ...CLEAN },
    }),
    save: async () => true,
    consume: async () => ({ ok: true, kind: 'food', itemId: 'roast-chicken' }),
  };
  Object.assign(room, {
    kitchenStoreCache: store,
    homeStoreCache: { load: async () => layout } as Partial<HomeStore>,
    needsStoreCache: needs,
  });
  const send = (from: FakeSocket, message: object) =>
    room.webSocketMessage(from as unknown as WebSocket, JSON.stringify(message));
  const join = (from: FakeSocket) =>
    send(from, {
      type: 'join',
      protocolVersion: PROTOCOL_VERSION,
      name: 'Ana',
      appearance: {
        characterModel: 'remy',
        skinTone: 2,
        hairStyle: 1,
        hairColor: 1,
        topColor: 1,
        bottomColor: 0,
        shoeColor: 0,
      },
    });
  const order = (recipeId = 'roast-chicken', servings = 2) =>
    send(tab, {
      type: 'home-cook-start',
      requestId: REQUEST,
      recipeId,
      servings,
      expectedCoins: getRecipe(recipeId)!.priceCoins * servings,
    });
  const cook = (action: 'resume' | 'stop' | 'discard', from = tab) =>
    send(from, { type: 'home-cook', action });
  /** From nothing to a dish on the worktop. */
  const cookAll = async (recipeId = 'roast-chicken', servings = 2) => {
    await order(recipeId, servings);
    await cook('resume');
    vi.advanceTimersByTime(cookSeconds(getRecipe(recipeId)!) * 1000);
    await cook('stop');
    return tab.kitchen.dishes[0]!;
  };
  const food = (action: 'serve' | 'store' | 'discard', dishId: string) =>
    send(tab, { type: 'home-food', action, dishId });
  const leave = (from: FakeSocket) =>
    room.webSocketClose(from as unknown as WebSocket, 1006, '', false);
  return { tab, other, store, send, join, order, cook, cookAll, food, leave };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 28, 12));
});
afterEach(() => vi.useRealTimers());

describe('cooking (TASK-087)', () => {
  it('tells who enters what there is, and pays before the work begins', async () => {
    const { tab, other, store, join, order } = setup();
    await join(tab);
    await join(other);
    expect(tab.kitchen).toEqual({ cooking: null, dishes: [], plates: [] });
    await order('roast-chicken', 4);
    expect(store.orders).toEqual([
      { requestId: REQUEST, recipeId: 'roast-chicken', servings: 4, expectedCoins: 1_120 },
    ]);
    const cooking = { recipeId: 'roast-chicken', servings: 4, doneMs: 0, playerId: null };
    expect(tab.last('home-kitchen')).toMatchObject({
      kitchen: { cooking },
      paid: { requestId: REQUEST, coinsAfter: 1_000 },
    });
    // The other window sees the dish and not the balance.
    expect(other.last('home-kitchen')).toEqual({
      type: 'home-kitchen',
      kitchen: { cooking, dishes: [], plates: [] },
    });
  });

  it('refuses a recipe without its furniture and asks the database nothing', async () => {
    const { tab, store, join, order } = setup(ITEMS.filter((item) => item.sku !== 'oven-hob'));
    await join(tab);
    await order('roast-chicken');
    expect(tab.last('home-kitchen-rejected')).toEqual({
      type: 'home-kitchen-rejected',
      code: 'missing-furniture',
      requestId: REQUEST,
    });
    expect(store.orders).toEqual([]);
    await order('garden-salad');
    expect(store.orders).toHaveLength(1);
  });

  it('counts the time itself, and leaves the dish on the worktop at the end', async () => {
    const { tab, store, join, order, cook } = setup();
    await join(tab);
    await order();
    await cook('resume');
    expect(tab.kitchen.cooking).toMatchObject({ doneMs: 0, playerId: tab.attachment.playerId });
    // The browser says that it is over long before it can be.
    vi.advanceTimersByTime(12_000);
    await cook('stop');
    expect(store.saves).toEqual([{ doneMs: 9_500, isWorking: false }]);
    expect(tab.kitchen).toMatchObject({ cooking: { doneMs: 9_500, playerId: null }, dishes: [] });
    await cook('resume');
    vi.advanceTimersByTime(45_000);
    await cook('stop');
    expect(tab.kitchen.cooking).toBeNull();
    expect(tab.kitchen.dishes).toMatchObject([{ place: 'worktop', servings: 2 }]);
  });

  it('keeps the finished steps while it goes on, and ends the dish by itself', async () => {
    const { tab, store, send, join, order, cook } = setup();
    await join(tab);
    await order();
    await cook('resume');
    for (let ping = 0; ping < 11; ping += 1) {
      vi.advanceTimersByTime(5_000);
      await send(tab, { type: 'ping', timestamp: 1 });
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(store.saves.map((save) => save.doneMs)).toEqual(
      [9.5, 17, 27, 35, 45, 53].map((s) => s * 1000),
    );
    expect(tab.kitchen.dishes).toHaveLength(1);
    expect(tab.attachment.cooking).toBeNull();
  });

  it('stops when the player sits down or leaves', async () => {
    const { tab, other, store, send, join, order, cook, leave } = setup();
    await join(tab);
    await join(other);
    await order();
    await cook('resume');
    vi.advanceTimersByTime(17_000);
    tab.attachment.player!.position = { x: 1.3, z: 2 };
    await send(tab, {
      type: 'action',
      actionId: 'sit',
      objectId: idOf('house-sofa'),
      seatIndex: 1,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(tab.last('player-action')?.actionId).toBe('sit');
    expect(store.saves).toEqual([{ doneMs: 17_000, isWorking: false }]);
    // Seated, nobody cooks.
    await cook('resume');
    expect(tab.attachment.cooking).toBeNull();

    await cook('resume', other);
    expect(tab.kitchen.cooking?.playerId).toBe(other.attachment.playerId);
    vi.advanceTimersByTime(300_000);
    await leave(other);
    // The connection was lost 15 s after its last sign: the step of 11 s is finished and no more.
    expect(store.saves.at(-1)).toEqual({ doneMs: 27_000, isWorking: false });
    expect(tab.kitchen.cooking?.playerId).toBeNull();
  });

  it('is of one window at a time, and can be thrown away', async () => {
    const { tab, other, store, join, order, cook } = setup();
    await join(tab);
    await join(other);
    await order();
    await cook('resume');
    await cook('resume', other);
    expect(tab.attachment.cooking).toBeNull();
    expect(other.attachment.cooking).not.toBeNull();
    await cook('discard');
    expect(other.attachment.cooking).toBeNull();
    expect(store.kitchen.cooking).toBeNull();
    await cook('resume');
    expect(tab.refusal).toBe('gone');
  });
});

describe('food (TASK-087)', () => {
  it('is served one serving at a time, with a receipt for who asked', async () => {
    const { tab, other, join, cookAll, food } = setup();
    await join(tab);
    await join(other);
    const dish = await cookAll();
    await food('serve', dish.id);
    expect(tab.last('home-serving')).toMatchObject({ recipeId: 'roast-chicken' });
    expect(other.last('home-serving')).toBeUndefined();
    expect(other.kitchen.dishes).toMatchObject([{ servings: 1 }]);
    await food('store', dish.id);
    expect(tab.kitchen.dishes).toMatchObject([{ servings: 1, place: 'fridge' }]);
    await food('serve', dish.id);
    expect(tab.kitchen.dishes).toEqual([]);
    await food('serve', dish.id);
    expect(tab.refusal).toBe('gone');
  });

  it('needs the furniture it uses', async () => {
    const noFridge = ITEMS.map((item) =>
      item.sku === 'fridge-white' ? { ...item, at: null } : item,
    );
    const { tab, store, join, food } = setup(noFridge);
    const dish = {
      recipeId: 'garden-salad',
      servings: 2,
      cookedServings: 2,
      keepsMs: 1_000,
    } as const;
    store.kitchen = {
      ...store.kitchen,
      dishes: [
        { ...dish, id: uuid(1), place: 'worktop' },
        { ...dish, id: uuid(2), place: 'fridge' },
      ],
    };
    await join(tab);
    await food('store', uuid(1));
    expect(tab.refusal).toBe('missing-furniture');
    await food('serve', uuid(2));
    expect(tab.refusal).toBe('missing-furniture');
    await food('serve', uuid(1));
    expect(tab.last('home-serving')).toBeDefined();
  });

  it('gives back the hunger of its recipe and leaves the plate on the table', async () => {
    const { tab, send, join } = setup();
    await join(tab);
    tab.attachment.player!.position = { x: 0.5, z: -1.6 };
    const chair = idOf('house-chair-n');
    await send(tab, { type: 'action', actionId: 'dine', objectId: chair, seatIndex: 0 });
    vi.advanceTimersByTime(1_000);
    await send(tab, { type: 'action', actionId: 'eat', orderId: uuid(600) });
    expect(tab.last('needs')?.needs?.hunger).toBeCloseTo(85, 0);
    const [plate] = tab.kitchen.plates;
    const table = STARTER_HOME_ITEMS.find((item) => item.id === 'house-table')!.at!;
    expect(plate!.id).toBe(uuid(600));
    expect(plate!.x).toBeGreaterThan(-5 + table.x / 4);
    expect(plate!.x).toBeLessThan(-5 + table.x / 4 + 1);
  });

  it('leaves the plate beside who eats standing', async () => {
    const { tab, send, join } = setup();
    await join(tab);
    tab.attachment.player!.position = { x: 3, z: 0.5 };
    tab.attachment.player!.rotation = 0;
    await send(tab, { type: 'action', actionId: 'eat', orderId: uuid(600) });
    expect(tab.kitchen.plates).toMatchObject([{ x: 3, z: 1 }]);
  });
});

describe('plates (TASK-087)', () => {
  const dirty = { id: uuid(600), recipeId: 'roast-chicken', x: 0.5, z: -0.6 } as const;

  it('are washed in the sink, and in a dishwasher only when there is one', async () => {
    const flat = setup();
    flat.store.kitchen = { ...flat.store.kitchen, plates: [dirty] };
    await flat.join(flat.tab);
    const wash = (how: string) =>
      flat.send(flat.tab, { type: 'home-plate', plateId: dirty.id, how });
    await wash('dishwasher');
    expect(flat.tab.refusal).toBe('missing-furniture');
    await wash('sink');
    expect(flat.tab.kitchen.plates).toEqual([]);
    await wash('sink');
    expect(flat.tab.refusal).toBe('gone');

    const equipped = setup([...ITEMS, DISHWASHER]);
    equipped.store.kitchen = { ...equipped.store.kitchen, plates: [dirty] };
    await equipped.join(equipped.tab);
    await equipped.send(equipped.tab, {
      type: 'home-plate',
      plateId: dirty.id,
      how: 'dishwasher',
    });
    expect(equipped.tab.kitchen.plates).toEqual([]);
  });

  it('belong to a home: anywhere else the kitchen is closed', async () => {
    const { tab, store, send, join } = setup();
    tab.attachment.roomId = 'plaza:001';
    await join(tab);
    expect(tab.last('home-kitchen')).toBeUndefined();
    await send(tab, { type: 'home-plate', plateId: dirty.id, how: 'sink' });
    expect(tab.refusal).toBe('unavailable');
    expect(store.kitchen.plates).toEqual([]);
  });
});

describe('limits (TASK-087)', () => {
  it('drops a flood of requests', async () => {
    const { tab, store, join, food } = setup();
    store.kitchen = {
      ...store.kitchen,
      dishes: [
        {
          id: uuid(1),
          recipeId: 'garden-salad',
          servings: 8,
          cookedServings: 8,
          place: 'worktop',
          keepsMs: 1_000,
        },
      ],
    };
    await join(tab);
    for (let request = 0; request < 12; request += 1) await food('serve', uuid(1));
    expect(tab.refusal).toBe('rate-limited');
    expect(store.kitchen.dishes[0]!.servings).toBe(2);
  });

  it('counts the time of the player on every map, once a minute and when they go', async () => {
    const { tab, other, store, send, join, leave } = setup();
    for (const socket of [tab, other]) socket.attachment.roomId = 'plaza:001';
    await join(tab);
    await join(other);
    expect(store.ticks).toEqual([false, false]);
    for (let ping = 0; ping < 13; ping += 1) {
      vi.advanceTimersByTime(5_000);
      await send(tab, { type: 'ping', timestamp: 1 });
    }
    expect(store.ticks).toEqual([false, false, false]);
    await leave(other);
    expect(store.ticks).toHaveLength(3);
    await leave(tab);
    expect(store.ticks.at(-1)).toBe(true);
  });
});
