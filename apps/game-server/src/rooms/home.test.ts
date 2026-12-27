import {
  DELIVERY_DOOR_SPOT,
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  applyHomeChanges,
  assemblySteps,
  buildWall,
  demolish,
  getFurniture,
  homeTicket,
  openDoor,
  structureChanges,
} from '@the-simsis/game-config';
import type { HomeChanges, HomeItem, ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AssemblyCall,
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
  /** Behaves as `home_assembly_start` and `home_assembly_save`, without their clock. */
  readonly begun: string[] = [];
  readonly saved: { id: string; done: number; isWorking: boolean }[] = [];
  startAssembly = async (_uid: string, id: string) => {
    const box = this.layout!.items.find((item) => item.id === id);
    if (box?.assembly?.by !== 'player') return null;
    this.begun.push(id);
    return box.assembly.done;
  };
  saveAssembly = async (
    _uid: string,
    id: string,
    { done, isWorking }: { done: number; isWorking: boolean },
  ) => {
    this.saved.push({ id, done, isWorking });
    const steps = assemblySteps(getFurniture(this.layout!.items.find((i) => i.id === id)!.sku)!);
    this.patchItem(id, { assembly: done < steps ? { by: 'player', done } : null });
    return true;
  };
  /** Behaves as `home_assembly_call`, without the money. */
  readonly calls: AssemblyCall[] = [];
  callAssemblers = async (_uid: string, call: AssemblyCall): Promise<HomeCommit> => {
    this.calls.push(call);
    if (this.refuse) return this.refuse;
    const box = this.layout!.items.find((item) => item.id === call.itemId);
    if (box?.assembly?.by !== 'player') return { ok: false, code: 'stale-layout' };
    this.patchItem(call.itemId, { assembly: { by: 'called-workers', done: box.assembly.done } });
    const items = [{ id: call.itemId, readyInMs: null }];
    this.layout = {
      ...this.layout!,
      revision: this.layout!.revision + 1,
      delivery: { arrivesInMs: 10_000, elapsedMs: null, items },
    };
    return { ok: true, layout: this.layout, coinsAfter: 900 };
  };
  private patchItem(id: string, change: Partial<HomeItem>): void {
    const items = this.layout!.items.map((item) =>
      item.id === id ? { ...item, ...change } : item,
    );
    this.layout = { ...this.layout!, items };
  }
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
  const leave = (from: FakeSocket) =>
    room.webSocketClose(from as unknown as WebSocket, 1006, '', false);
  return { tab, other, store, send, join, save, reconnect, leave };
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
    // The new armchair comes in a box (TASK-084): nobody sits on it yet.
    const armchair = saved.items.find((item) => item.sku === 'armchair-green')!;
    tab.attachment.player!.position = { x: 3, z: 0.6 };
    await send(tab, { type: 'action', actionId: 'sit', objectId: armchair.id, seatIndex: 0 });
    expect(tab.last('error')?.code).toBe('invalid-object');
    expect(armchair.assembly).toEqual({ by: 'player', done: 0 });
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

  it('goes out to the terrace by its door, and keeps furniture there (TASK-086)', async () => {
    const { tab, join, save, send } = setup();
    await join(tab);
    const walkOut = async (z: number) => {
      tab.attachment.player!.position = { x: -4.4, z };
      for (let step = 0; step < 14; step += 1) {
        vi.advanceTimersByTime(200);
        const position = { x: tab.attachment.player!.position.x - 0.3, z };
        await send(tab, { type: 'move', position, rotation: -Math.PI / 2, moving: true });
      }
      return tab.attachment.player!.position.x;
    };
    expect(await walkOut(1.75)).toBeGreaterThan(-5);
    const railing = await walkOut(-0.5);
    expect(railing).toBeLessThan(-6);
    expect(railing).toBeGreaterThan(-7);

    const at = { x: -4, z: 14, rotation: 0 };
    // Across the wall, and then clear of it.
    await save({ buys: [{ sku: 'plant', at: { ...at, x: -2 } }] });
    expect(tab.sent.at(-1)).toMatchObject({ type: 'home-save-rejected', code: 'invalid-layout' });
    vi.advanceTimersByTime(2_000);
    await save({ sells: [uuid(90)], buys: [{ sku: 'plant', at }] });
    const saved = tab.last('home-saved')!;
    expect(saved.items.some((item) => item.sku === 'plant' && item.at?.x === at.x)).toBe(true);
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

  describe('putting a box together (TASK-084)', () => {
    const TABLE = uuid(95);
    const NEXT_TO_IT = { x: 3, z: 0.7 };
    /** A coffee table in its box, of 8 steps, with some of them done. */
    async function boxed(done = 0) {
      const room = setup();
      const table: HomeItem = {
        id: TABLE,
        sku: 'coffee-table',
        at: { x: 33, z: 17, rotation: 0 },
        paidCoins: 8_995,
        assembly: { by: 'player', done },
      };
      const items = [...ITEMS, table];
      room.store!.layout = { revision: 4, structure: STARTER_STRUCTURE, items, delivery: null };
      await room.join(room.tab);
      await room.join(room.other);
      for (const { attachment } of [room.tab, room.other]) {
        attachment.player!.position = { ...NEXT_TO_IT };
      }
      const act = (action: 'start' | 'stop', from = room.tab, itemId = TABLE) =>
        room.send(from, { type: 'home-assembly', action, itemId });
      const ping = () => room.send(room.tab, { type: 'ping', timestamp: 1 });
      const call = (requestId = KEY) =>
        room.send(room.tab, {
          type: 'home-assembly-call',
          requestId,
          itemId: TABLE,
          expectedCoins: 1_349,
        });
      /** What the runtime does when a window is closed. */
      const close = (socket: FakeSocket) => room.leave(socket);
      return { ...room, act, ping, call, close };
    }
    const progress = (socket: FakeSocket) => socket.last('home-assembly');

    it('counts the steps with the clock of the room and keeps them when the player stops', async () => {
      const { tab, other, store, act } = await boxed(2);
      await act('start');
      const { playerId } = tab.attachment;
      for (const window of [tab, other]) {
        expect(progress(window)).toMatchObject({ itemId: TABLE, done: 2, playerId, elapsedMs: 0 });
      }
      vi.advanceTimersByTime(7_400);
      await act('stop');
      // Not one more: the step was not finished.
      expect(store!.saved).toEqual([{ id: TABLE, done: 2, isWorking: false }]);

      await act('start');
      vi.advanceTimersByTime(3 * 7_500 + 10);
      await act('stop');
      expect(progress(other)).toMatchObject({ done: 5, playerId: null });
      expect(store!.saved.at(-1)).toEqual({ id: TABLE, done: 5, isWorking: false });
    });

    it('saves as it goes with the pings, and ends by itself', async () => {
      const { tab, store, act, ping } = await boxed();
      await act('start');
      for (let second = 0; second < 60; second += 5) {
        vi.advanceTimersByTime(5_000);
        await ping();
      }
      await vi.runAllTimersAsync();
      expect(store!.saved.map((entry) => entry.done)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(store!.saved.filter((entry) => !entry.isWorking)).toHaveLength(1);
      expect(progress(tab)).toMatchObject({ done: 8, playerId: null });
      // There is nothing left to do with it.
      vi.advanceTimersByTime(2_000);
      await act('start');
      expect(tab.last('error')?.code).toBe('assembly-refused');
    });

    it('goes on from another window without counting anything twice', async () => {
      const { tab, other, store, act, ping } = await boxed();
      await act('start');
      vi.advanceTimersByTime(7_600);
      await ping();
      vi.advanceTimersByTime(7_500);
      await act('start', other);
      expect(tab.attachment.assembling).toBeNull();
      expect(store!.saved.at(-1)).toEqual({ id: TABLE, done: 2, isWorking: false });
      expect(progress(tab)).toMatchObject({ done: 2, playerId: other.attachment.playerId });
    });

    it('stops when the game is closed, and does not count a connection that was lost', async () => {
      const { tab, store, act, ping, close } = await boxed();
      await act('start');
      vi.advanceTimersByTime(8_000);
      await ping();
      vi.advanceTimersByTime(3_600_000);
      await close(tab);
      // 8 seconds, and the 15 of grace.
      expect(store!.saved.at(-1)).toEqual({ id: TABLE, done: 3, isWorking: false });
    });

    it('stops when the player walks away, and tells whoever arrives what is going on', async () => {
      const { tab, other, store, send, join, act } = await boxed();
      await act('start');
      vi.advanceTimersByTime(8_000);
      other.attachment = createSocketAttachment(`house:${UID}`, 'late', UID);
      await join(other);
      expect(progress(other)).toMatchObject({ done: 0, elapsedMs: 8_000 });
      await send(tab, { type: 'move', position: NEXT_TO_IT, rotation: 0, moving: true });
      await vi.runAllTimersAsync();
      expect(store!.saved).toEqual([{ id: TABLE, done: 1, isWorking: false }]);
      expect(progress(other)).toMatchObject({ done: 1, playerId: null });
    });

    it('goes on when the last message of the walk arrives after the beginning', async () => {
      const { tab, store, send, act } = await boxed();
      await act('start');
      await send(tab, {
        type: 'move',
        position: { x: NEXT_TO_IT.x + 0.02, z: NEXT_TO_IT.z },
        rotation: 1,
        moving: false,
      });
      expect(tab.attachment.assembling).toMatchObject({ itemId: TABLE });
      expect(store!.saved).toEqual([]);
      await send(tab, {
        type: 'move',
        position: { x: NEXT_TO_IT.x + 0.4, z: NEXT_TO_IT.z },
        rotation: 1,
        moving: false,
      });
      expect(tab.attachment.assembling).toBeNull();
    });

    it('does not start if the player walks away while storage confirms the start', async () => {
      const { tab, other, store, send, act } = await boxed();
      vi.spyOn(store!, 'startAssembly').mockImplementation(async () => {
        vi.advanceTimersByTime(500);
        await send(tab, {
          type: 'move',
          position: { x: NEXT_TO_IT.x - 0.4, z: NEXT_TO_IT.z },
          rotation: 0,
          moving: true,
        });
        expect(tab.attachment.player?.moving).toBe(true);
        return 0;
      });

      await act('start');

      expect(tab.attachment.assembling).toBeNull();
      expect(store!.saved).toEqual([{ id: TABLE, done: 0, isWorking: false }]);
      expect(progress(other)).toMatchObject({ itemId: TABLE, done: 0, playerId: null });
    });

    it('refuses what is far away, built, unknown or too soon', async () => {
      const { tab, store, act } = await boxed();
      const refused = async (itemId?: string) => {
        vi.advanceTimersByTime(2_000);
        const before = tab.sent.length;
        await act('start', tab, itemId);
        expect(tab.sent[before]).toMatchObject({ type: 'error', code: 'assembly-refused' });
      };
      await refused(uuid(90));
      await refused(uuid(777));
      tab.attachment.player!.position = { x: -4, z: 0 };
      await refused();
      tab.attachment.player!.position = { ...NEXT_TO_IT };
      vi.advanceTimersByTime(2_000);
      await act('start');
      await act('stop');
      await act('start');
      expect(tab.last('error')?.code).toBe('assembly-refused');
      expect(store!.begun).toEqual([TABLE]);
    });

    it('sends the workers for the rest, after keeping the steps of the player', async () => {
      const { tab, other, store, act, call } = await boxed();
      await act('start');
      vi.advanceTimersByTime(15_100);
      await call();
      expect(store!.saved.at(-1)).toEqual({ id: TABLE, done: 2, isWorking: false });
      const { items, delivery, coinsAfter } = tab.last('home-saved')!;
      expect(coinsAfter).toBe(900);
      expect(items.find((item) => item.id === TABLE)!.assembly).toEqual({
        by: 'called-workers',
        done: 2,
      });
      expect(delivery!.items).toEqual([{ id: TABLE, readyInMs: null }]);
      expect(other.last('home-layout')?.revision).toBe(5);
      // It is no longer for the player.
      vi.advanceTimersByTime(2_000);
      await act('start');
      expect(tab.last('error')?.code).toBe('assembly-refused');
    });

    it('passes on why nobody can be paid, and takes one payment at a time', async () => {
      const { tab, store, call } = await boxed();
      store!.refuse = { ok: false, code: 'insufficient-funds' };
      await call();
      expect(tab.last('home-save-rejected')).toMatchObject({ code: 'insufficient-funds' });
      await call();
      expect(tab.last('home-save-rejected')).toMatchObject({ code: 'rate-limited' });
      expect(store!.calls).toHaveLength(1);
    });

    it('stops everybody before the furniture is changed', async () => {
      const { store, act, save } = await boxed();
      await act('start');
      vi.advanceTimersByTime(7_600);
      await save({ moves: [{ id: TABLE, at: null }] });
      expect(store!.saved).toEqual([{ id: TABLE, done: 1, isWorking: false }]);
      expect(store!.commits).toHaveLength(1);
    });

    it('is not a seat until it is built', async () => {
      const { tab, store, send } = await boxed();
      const sofa = idOf('house-sofa');
      const isBox = (item: HomeItem): HomeItem =>
        item.id === sofa ? { ...item, assembly: { by: 'player', done: 7 } } : item;
      store!.layout = { ...store!.layout!, items: store!.layout!.items.map(isBox) };
      const fresh = setup(store!);
      await fresh.join(fresh.tab);
      fresh.tab.attachment.player!.position = { x: 1.3, z: 2 };
      const sit = { type: 'action', actionId: 'sit', objectId: sofa, seatIndex: 1 };
      await fresh.send(fresh.tab, sit);
      expect(fresh.tab.last('error')?.code).toBe('invalid-object');
      tab.attachment.player!.position = { x: 1.3, z: 2 };
      await send(tab, sit);
      expect(tab.last('player-action')?.objectId).toBe(sofa);
    });
  });
});
