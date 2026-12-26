import {
  DELIVERY_DOOR_SPOT,
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  applyHomeChanges,
  buildWall,
  demolish,
  homeTicket,
  openDoor,
  structureChanges,
} from '@the-simsis/game-config';
import type { HomeChanges, HomeItem, ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  HomeCommit,
  HomeLayout,
  HomeSaveRequest,
  HomeStore,
  ReadyPiece,
} from '../home/homeStore';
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

const UID = '00000000-0000-4000-8000-000000000a01';
const KEY = '00000000-0000-4000-8000-0000000000f1';
const NONE: HomeChanges = { moves: [], sells: [], buys: [] };

const uuid = (index: number) => `00000000-0000-4000-9000-${String(index).padStart(12, '0')}`;
/** The landlord's furniture as the database stores it, and one plant the player bought. */
const ITEMS: readonly HomeItem[] = [
  ...STARTER_HOME_ITEMS.map((item, index) => ({ ...item, id: uuid(index) })),
  { id: uuid(90), sku: 'plant', at: { x: 30, z: 10, rotation: 0 }, paidCoins: 3_995 },
];
const HOME = { items: ITEMS, structure: STARTER_STRUCTURE };
const idOf = (name: string) => ITEMS[STARTER_HOME_ITEMS.findIndex((item) => item.id === name)]!.id;

class FakeSocket {
  attachment: SocketAttachment;
  readonly sent: ServerMessage[] = [];
  constructor(attachment: SocketAttachment) {
    this.attachment = attachment;
  }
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
}

/** Behaves as `home_commit`, without the money. */
class FakeHomeStore implements HomeStore {
  layout: HomeLayout | null = { revision: 4, ...HOME, delivery: null };
  refuse: HomeCommit | null = null;
  loads = 0;
  readonly commits: HomeSaveRequest[] = [];
  readonly started: (readonly ReadyPiece[])[] = [];
  /** Behaves as `home_delivery_start`. */
  startDelivery = async (_uid: string, ready: readonly ReadyPiece[]) => {
    this.started.push(ready);
    const items = ready.map(({ id, seconds }) => ({ id, readyInMs: seconds * 1000 }));
    this.layout = { ...this.layout!, delivery: { arrivesInMs: 0, elapsedMs: 0, items } };
    return this.layout;
  };
  load = async () => {
    this.loads += 1;
    return this.layout;
  };
  commit = async (_uid: string, request: HomeSaveRequest): Promise<HomeCommit> => {
    this.commits.push(request);
    if (this.refuse) return this.refuse;
    if (request.revision !== this.layout!.revision) return { ok: false, code: 'stale-layout' };
    const next = applyHomeChanges(this.layout!, request.changes)!;
    const items = next.items.map((item, index) =>
      item.id.startsWith('new-') ? { ...item, id: uuid(100 + index) } : item,
    );
    this.layout = {
      revision: request.revision + 1,
      items,
      structure: next.structure,
      delivery: null,
    };
    return { ok: true, layout: this.layout, coinsAfter: 1_000 };
  };
}

function setup(store: FakeHomeStore | null = new FakeHomeStore()) {
  const socket = () =>
    new FakeSocket(createSocketAttachment(`house:${UID}`, crypto.randomUUID(), UID));
  const [tab, other] = [socket(), socket()];
  const room = new PlazaRoom({ getWebSockets: () => [tab, other] } as never, {} as never);
  (room as unknown as { homeStoreCache: HomeStore | null }).homeStoreCache = store;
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
  const save = (changes: Partial<HomeChanges>, revision = 4, from = tab) =>
    send(from, {
      type: 'home-save',
      requestId: KEY,
      revision,
      expectedTotal: 0,
      changes: { ...NONE, ...changes },
    });
  /** What a new connection does to the room, up to where the runtime takes over. */
  const reconnect = () =>
    room
      .fetch(new Request(`http://room/rooms/house:${UID}`, { headers: { Upgrade: 'websocket' } }))
      .catch(() => undefined);
  return { tab, other, store, send, join, save, reconnect };
}

describe('PlazaRoom homes (TASK-076)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.UTC(2026, 11, 25, 12));
  });
  afterEach(() => vi.useRealTimers());

  it('reads the home once and tells who joins which layout it walks by', async () => {
    const { tab, other, store, join } = setup();
    await Promise.all([join(tab), join(other)]);
    expect(store!.loads).toBe(1);
    expect(tab.last('home-layout')).toEqual({ type: 'home-layout', revision: 4 });
    expect(tab.attachment.player!.position).toEqual({ x: 3.5, z: -1.75 });
  });

  it('uses the furniture of this home for seats, not the one of the catalog', async () => {
    const { tab, send, join } = setup();
    await join(tab);
    tab.attachment.player!.position = { x: 1.3, z: 2 };
    await send(tab, { type: 'action', actionId: 'sit', objectId: 'house-sofa', seatIndex: 1 });
    expect(tab.last('error')?.code).toBe('invalid-object');
    await send(tab, {
      type: 'action',
      actionId: 'sit',
      objectId: idOf('house-sofa'),
      seatIndex: 1,
    });
    expect(tab.last('player-action')?.objectId).toBe(idOf('house-sofa'));
  });

  it('saves a checked layout, answers the sender and tells the other tab', async () => {
    const { tab, other, store, join, save, send } = setup();
    await join(tab);
    await join(other);
    const { changes } = homeTicket(HOME, {
      ...HOME,
      items: [
        ...ITEMS.slice(0, -1),
        { id: 'x', sku: 'armchair-green', at: { x: 30, z: 10, rotation: 0 }, paidCoins: null },
      ],
    });
    await save(changes);
    const saved = tab.last('home-saved')!;
    expect(saved).toMatchObject({ requestId: KEY, revision: 5, coinsAfter: 1_000 });
    expect(saved.items.some((item) => item.sku === 'armchair-green')).toBe(true);
    expect(other.last('home-layout')?.revision).toBe(5);
    expect(other.last('home-saved')).toBeUndefined();
    // The new armchair can be used at once.
    const armchair = saved.items.find((item) => item.sku === 'armchair-green')!;
    tab.attachment.player!.position = { x: 3, z: 0.6 };
    await send(tab, { type: 'action', actionId: 'sit', objectId: armchair.id, seatIndex: 0 });
    expect(tab.last('player-action')?.objectId).toBe(armchair.id);
    expect(store!.commits).toHaveLength(1);
  });

  it('refuses a layout that cannot be walked without asking the database', async () => {
    const { tab, store, join, save } = setup();
    await join(tab);
    for (const changes of [
      { moves: [{ id: idOf('house-plant-hall'), at: { x: 34, z: 3, rotation: 0 } }] },
      { sells: [idOf('house-plant-hall')] },
      { sells: [uuid(999)] },
      { buys: [{ sku: 'plant', at: { x: 30, z: 11, rotation: 0 } }] },
    ]) {
      vi.advanceTimersByTime(2_000);
      await save(changes);
      expect(tab.sent.at(-1)).toMatchObject({ type: 'home-save-rejected', code: 'invalid-layout' });
    }
    expect(store!.commits).toHaveLength(0);
  });

  it('walks by the walls it saved, and refuses the ones that break a rule (TASK-077)', async () => {
    const { tab, store, join, save, send } = setup();
    await join(tab);
    const built = buildWall(STARTER_STRUCTURE, { axis: 'z', line: 24, from: 9, to: 26 })!;
    const structure = (after: typeof built) => structureChanges(STARTER_STRUCTURE, after)!;
    const bearing = demolish(STARTER_STRUCTURE, { axis: 'z', line: 9, from: 0, to: 5 })!;
    const closed = buildWall(built, { axis: 'x', line: 9, from: 24, to: 40 })!;
    for (const change of [
      { structure: structure(bearing) },
      { structure: structure(closed) },
      { structure: { floor: 'a3' } },
      { structure: { floor: '?1040' } },
      // Through the table.
      {
        structure: structure(buildWall(built, { axis: 'z', line: 22, from: 9, to: 26 })!),
      },
    ]) {
      vi.advanceTimersByTime(2_000);
      await save(change);
      expect(tab.sent.at(-1)).toMatchObject({ type: 'home-save-rejected', code: 'invalid-layout' });
    }
    expect(store!.commits).toHaveLength(0);

    vi.advanceTimersByTime(2_000);
    const good = openDoor(
      buildWall(STARTER_STRUCTURE, { axis: 'z', line: 32, from: 0, to: 8 })!,
      'z',
      32,
      2,
    )!;
    await save({ structure: structure(good) });
    expect(tab.last('home-saved')).toMatchObject({ revision: 5, structure: good });
    // From the hall to the kitchen, first through the wall and then through the door.
    const walkWest = async (z: number) => {
      tab.attachment.player!.position = { x: 3.4, z };
      for (let step = 0; step < 12; step += 1) {
        vi.advanceTimersByTime(200);
        const { x } = tab.attachment.player!.position;
        await send(tab, {
          type: 'move',
          position: { x: x - 0.3, z },
          rotation: -Math.PI / 2,
          moving: true,
        });
      }
      return tab.attachment.player!.position.x;
    };
    expect(await walkWest(-1.6)).toBeGreaterThan(3);
    expect(await walkWest(-2.25)).toBeLessThan(2.5);
  });

  it('moves whoever stands where there is a piece now', async () => {
    const { tab, join, save } = setup();
    await join(tab);
    tab.attachment.player!.position = { x: 3.1, z: 0.8 };
    // x 3 to 3.75, z 0.5 to 1.25.
    await save({ sells: [uuid(90)], buys: [{ sku: 'plant', at: { x: 32, z: 15, rotation: 0 } }] });
    const moved = tab.last('player-moved')!;
    expect(moved.playerId).toBe(tab.attachment.playerId);
    expect(tab.attachment.player!.position).toEqual(moved.position);
    expect(Math.hypot(moved.position.x - 3.1, moved.position.z - 0.8)).toBeLessThan(0.8);
  });

  it('passes on what the database refuses, and repeats an old request instead of checking it', async () => {
    const { tab, store, join, save } = setup();
    await join(tab);
    store!.refuse = { ok: false, code: 'insufficient-funds' };
    await save({ buys: [{ sku: 'plant', at: null }] });
    expect(tab.last('home-save-rejected')?.code).toBe('insufficient-funds');

    // A retry whose first try was saved: this room is already on the next revision.
    vi.advanceTimersByTime(2_000);
    store!.refuse = {
      ok: true,
      layout: { revision: 4, ...HOME, delivery: null },
      coinsAfter: 77,
    };
    await save({ sells: [uuid(999)] }, 3);
    expect(tab.last('home-saved')).toMatchObject({ revision: 4, coinsAfter: 77 });

    vi.advanceTimersByTime(2_000);
    store!.refuse = null;
    await save({}, 3);
    expect(tab.last('home-save-rejected')?.code).toBe('stale-layout');
  });

  it('saves one at a time, and never while someone is seated', async () => {
    const { tab, other, store, send, join, save } = setup();
    await join(tab);
    await join(other);
    await Promise.all([save({}), save({})]);
    expect(store!.commits).toHaveLength(1);
    expect(tab.last('home-save-rejected')?.code).toBe('rate-limited');

    vi.advanceTimersByTime(2_000);
    other.attachment.player!.position = { x: 1.3, z: 2 };
    await send(other, {
      type: 'action',
      actionId: 'sit',
      objectId: idOf('house-sofa'),
      seatIndex: 1,
    });
    await save({}, 5);
    expect(tab.last('home-save-rejected')?.code).toBe('seated');
  });

  it('never saves over a home it could not read, and has the starter flat without a database', async () => {
    const broken = new FakeHomeStore();
    broken.layout = null;
    const first = setup(broken);
    await first.join(first.tab);
    expect(first.tab.last('welcome')).toBeDefined();
    expect(first.tab.last('home-layout')).toBeUndefined();
    await first.save({});
    expect(first.tab.last('home-save-rejected')?.code).toBe('unavailable');
    expect(broken.commits).toHaveLength(0);

    // The next connection reads it again.
    broken.layout = { revision: 4, ...HOME, delivery: null };
    await first.reconnect();
    await first.join(first.other);
    expect(first.other.last('home-layout')?.revision).toBe(4);

    const local = setup(null);
    await local.join(local.tab);
    local.tab.attachment.player!.position = { x: 1.3, z: 2 };
    await local.send(local.tab, {
      type: 'action',
      actionId: 'sit',
      objectId: 'house-sofa',
      seatIndex: 1,
    });
    expect(local.tab.last('player-action')?.objectId).toBe('house-sofa');
    await local.save({});
    expect(local.tab.last('home-save-rejected')?.code).toBe('unavailable');
  });

  it('has no furniture to save in another room', async () => {
    const { tab, save, join } = setup();
    tab.attachment = createSocketAttachment('street:001', 'sender', UID);
    await join(tab);
    await save({});
    expect(tab.last('home-save-rejected')?.code).toBe('unavailable');
  });

  describe('the workers at the door (TASK-082)', () => {
    /** The sofa and the bed are on order. */
    function ordered() {
      const room = setup();
      const items = ['house-sofa', 'house-bed'].map((name) => ({
        id: idOf(name),
        readyInMs: null,
      }));
      room.store!.layout = {
        revision: 4,
        ...HOME,
        delivery: { arrivesInMs: 0, elapsedMs: null, items },
      };
      const open = (from = room.tab) => room.send(from, { type: 'home-delivery-open' });
      const sit = () => {
        room.tab.attachment.player!.position = { x: 1.3, z: 2 };
        return room.send(room.tab, {
          type: 'action',
          actionId: 'sit',
          objectId: idOf('house-sofa'),
          seatIndex: 1,
        });
      };
      return { ...room, open, sit };
    }

    it('keeps what is on order closed until it is installed', async () => {
      const { tab, store, join, open, sit } = ordered();
      await join(tab);
      await sit();
      expect(tab.last('error')?.code).toBe('invalid-object');

      tab.attachment.player!.position = { ...DELIVERY_DOOR_SPOT };
      await open();
      const { readyInMs } = tab
        .last('home-delivery')!
        .delivery.items.find((item) => item.id === idOf('house-sofa'))!;
      expect(readyInMs).toBe(
        store!.started[0]!.find((piece) => piece.id === idOf('house-sofa'))!.seconds * 1000,
      );
      vi.advanceTimersByTime(readyInMs! - 1_000);
      await sit();
      expect(tab.last('player-action')).toBeUndefined();
      vi.advanceTimersByTime(1_001);
      await sit();
      expect(tab.last('player-action')?.objectId).toBe(idOf('house-sofa'));
    });

    it('starts once, for every window, with a time for each piece', async () => {
      const { tab, other, store, join, open } = ordered();
      await join(tab);
      await join(other);
      tab.attachment.player!.position = { ...DELIVERY_DOOR_SPOT };
      other.attachment.player!.position = { ...DELIVERY_DOOR_SPOT };
      await Promise.all([open(), open(other)]);
      vi.advanceTimersByTime(300);
      await open(other);
      // Whoever comes second finds the door open: that is not a refusal.
      expect([tab, other].map((window) => window.last('error'))).toEqual([undefined, undefined]);
      vi.advanceTimersByTime(4_700);
      await open(other);
      expect(store!.started).toHaveLength(1);
      expect(store!.started[0]!.map((piece) => piece.id).sort()).toEqual(
        [idOf('house-sofa'), idOf('house-bed')].sort(),
      );
      expect(other.last('home-delivery')!.delivery.elapsedMs).toBe(5_000);
      expect(tab.last('home-delivery')!.delivery.elapsedMs).toBe(0);
    });

    it('opens to nobody from far away, without an order, or when the database refuses', async () => {
      const { tab, store, join, open } = ordered();
      await join(tab);
      tab.attachment.player!.position = { x: 0, z: 2 };
      await open();
      expect(tab.last('error')?.code).toBe('delivery-refused');
      expect(store!.started).toHaveLength(0);

      vi.advanceTimersByTime(2_000);
      tab.attachment.player!.position = { ...DELIVERY_DOOR_SPOT };
      store!.startDelivery = async () => null as never;
      await open();
      expect(tab.sent.at(-1)).toMatchObject({ type: 'error', code: 'delivery-refused' });

      // Both windows are told when the door they were opening together stays closed.
      vi.advanceTimersByTime(2_000);
      const before = tab.sent.length;
      await Promise.all([open(), open()]);
      expect(tab.sent.slice(before)).toHaveLength(2);
      expect(tab.sent.at(-1)).toMatchObject({ type: 'error', code: 'delivery-refused' });

      const empty = setup();
      await empty.join(empty.tab);
      empty.tab.attachment.player!.position = { ...DELIVERY_DOOR_SPOT };
      await empty.send(empty.tab, { type: 'home-delivery-open' });
      expect(empty.tab.last('error')?.code).toBe('delivery-refused');
    });
  });
});
