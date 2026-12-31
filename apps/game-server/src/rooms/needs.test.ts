import {
  CONSUMABLE_RESTORE,
  NEEDS_BALANCE,
  NEEDS_SYNC,
  getInteractableById,
  getInteractablesForMap,
  getSeatExit,
  getSeatPose,
  type NeedsValues,
} from '@the-simsis/game-config';
import type { PlayerState, ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConsumeResult, NeedsLoadResult, NeedsStore } from '../needs/needsStore';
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
}

class FakeStore implements NeedsStore {
  loadResult: NeedsLoadResult = { ok: true, found: false };
  consumeResult: ConsumeResult = { ok: true, kind: 'drink', itemId: 'latte' };
  readonly loads: string[] = [];
  readonly saves: { userId: string; values: NeedsValues; observedAt: number }[] = [];
  readonly consumes: { userId: string; kind: string; orderId: string }[] = [];
  load = async (userId: string) => {
    this.loads.push(userId);
    return this.loadResult;
  };
  save = async (userId: string, values: NeedsValues, observedAt: number) => {
    this.saves.push({ userId, values, observedAt });
    return true;
  };
  consume = async (userId: string, kind: 'drink' | 'food', orderId: string) => {
    this.consumes.push({ userId, kind, orderId });
    return this.consumeResult;
  };
}

/** The needs of TASK-091, for the cases that are about the others. */
const CLEAN = { bladder: 100, hygiene: 100 };
const UID = '00000000-0000-4000-8000-000000000a01';
const ORDER = '00000000-0000-4000-8000-0000000000f1';
const appearance = { skinTone: 0, hairStyle: 0, hairColor: 0, outfitColor: 0 } as never;

function joined(id: string, position = { x: 0, z: 0 }): PlayerState {
  return { id, name: id, appearance, position, rotation: 0, moving: false };
}

function needsOf(socket: FakeSocket) {
  return socket.sent.filter((message) => message.type === 'needs');
}

function lastNeeds(socket: FakeSocket) {
  const all = needsOf(socket);
  const last = all[all.length - 1];
  if (!last || last.type !== 'needs') throw new Error('no needs snapshot');
  return last;
}

function setup(options: { roomId?: string; authUid?: string | null; store?: FakeStore | null }) {
  const roomId = options.roomId ?? 'mall1:001';
  const sender = new FakeSocket(
    createSocketAttachment(roomId, 'sender', options.authUid === null ? undefined : UID),
  );
  const other = new FakeSocket(createSocketAttachment(roomId, 'other'));
  other.attachment.player = joined('other', { x: 30, z: 30 });
  const sockets = [sender, other];
  const room = new PlazaRoom({ getWebSockets: () => sockets } as never, {} as never);
  const store = options.store === undefined ? new FakeStore() : options.store;
  (room as unknown as { needsStoreCache: NeedsStore | null }).needsStoreCache = store;
  const send = (message: object) =>
    room.webSocketMessage(sender as unknown as WebSocket, JSON.stringify(message));
  const join = () =>
    send({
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
  return { room, sender, other, store, send, join };
}

const bed = getInteractableById('mall1-showroom-bed-0')!;
const bedPose = getSeatPose(bed, 0)!;

/** Puts an already-joined sender next to the bed without walking. */
function standAtBed(sender: FakeSocket) {
  sender.attachment.player = { ...sender.attachment.player!, position: bedPose.approach };
}

const T0 = Date.UTC(2026, 11, 16, 12, 0, 0);

describe('PlazaRoom needs (TASK-055)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tells a guest that needs are unavailable and never loads or saves', async () => {
    const { sender, other, store, join, room } = setup({ authUid: null });
    await join();
    expect(lastNeeds(sender)).toEqual({ type: 'needs', needs: null, activity: 'none', at: T0 });
    expect(store?.loads).toEqual([]);
    await room.webSocketClose(sender as unknown as WebSocket, 1000, '', true);
    expect(store?.saves).toEqual([]);
    expect(needsOf(other)).toEqual([]);
  });

  it('reports unavailable when the server has no service key', async () => {
    const { sender, join } = setup({ store: null });
    await join();
    expect(lastNeeds(sender).needs).toBeNull();
  });

  it('loads saved needs for the account and sends them only to the owner', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 40, thirst: 55.5, energy: 12, ...CLEAN },
    };
    const { sender, other, join } = setup({ store });
    await join();
    expect(store.loads).toEqual([UID]);
    expect(lastNeeds(sender)).toEqual({
      type: 'needs',
      needs: { hunger: 40, thirst: 55.5, energy: 12, ...CLEAN },
      activity: 'none',
      at: T0,
    });
    expect(needsOf(other)).toEqual([]);
  });

  it('starts a first-time player full and writes the row at the next checkpoint', async () => {
    const { sender, store, join, send } = setup({});
    await join();
    expect(lastNeeds(sender).needs).toEqual(NEEDS_BALANCE.initial);
    await send({ type: 'ping', timestamp: 1 });
    expect(store!.saves).toHaveLength(1);
  });

  it('never saves defaults over a row it failed to load', async () => {
    const store = new FakeStore();
    store.loadResult = { ok: false };
    const { sender, join, send, room } = setup({ store });
    await join();
    expect(lastNeeds(sender).needs).toBeNull();
    vi.setSystemTime(T0 + 10 * 60_000);
    await send({ type: 'ping', timestamp: 1 });
    await room.webSocketClose(sender as unknown as WebSocket, 1000, '', true);
    expect(store.saves).toEqual([]);
  });

  it('applies no offline decay: values resume exactly from the saved row', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 70, thirst: 70, energy: 70, ...CLEAN },
    };
    const { sender, join } = setup({ store });
    await join();
    expect(lastNeeds(sender).needs).toEqual({ hunger: 70, thirst: 70, energy: 70, ...CLEAN });
  });

  it('decays during active play and checkpoints on the ping cadence', async () => {
    const { sender, store, join, send } = setup({});
    await join();
    vi.setSystemTime(T0 + 30_000);
    await send({ type: 'ping', timestamp: 1 });
    // Saved once at the first ping (new row); nothing else is due yet.
    expect(store!.saves).toHaveLength(1);
    vi.setSystemTime(T0 + 6 * 60_000);
    await send({ type: 'ping', timestamp: 2 });
    const snapshot = lastNeeds(sender);
    expect(snapshot.at).toBe(T0 + 6 * 60_000);
    // 6 minutes: thirst 100 - 6 * 100/60 = 90, hunger 100 - 6 * 100/90, energy 100 - 6 * 100/120.
    expect(snapshot.needs?.thirst).toBeCloseTo(90, 2);
    expect(snapshot.needs?.hunger).toBeCloseTo(93.33, 2);
    expect(snapshot.needs?.energy).toBeCloseTo(95, 2);
    expect(store!.saves).toHaveLength(2);
    expect(store!.saves[1]?.observedAt).toBe(T0 + 6 * 60_000);
  });

  it('sleeps only in a bed, recovers energy while asleep, and saves on wake', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 80, thirst: 80, energy: 10, ...CLEAN },
    };
    const { sender, other, join, send } = setup({ store });
    await join();
    standAtBed(sender);

    await send({ type: 'action', actionId: 'sleep', objectId: bed.id, seatIndex: 0 });
    expect(sender.attachment.seat?.actionId).toBe('sleep');
    expect(other.sent.at(-1)).toMatchObject({ type: 'bed', visit: { objectId: bed.id } });
    // Undressing does not count as sleeping.
    const { startedAt, sleepsAt } = sender.attachment.resting!;
    expect(lastNeeds(sender).activity).toBe('none');
    vi.setSystemTime(sleepsAt! + 1000);
    await send({ type: 'ping', timestamp: 1 });
    expect(sender.attachment.needs?.activity).toBe('sleeping');
    expect(needsOf(other)).toEqual([]);

    // Movement is locked while asleep.
    const before = structuredClone(sender.attachment.player);
    await send({ type: 'move', position: { x: 0, z: 0 }, rotation: 0, moving: true });
    expect(sender.attachment.player).toEqual(before);

    vi.setSystemTime(T0 + 2 * 60_000);
    await send({ type: 'action', actionId: 'stand' });
    const woke = lastNeeds(sender);
    expect(woke.activity).toBe('none');
    const awake = (sleepsAt! - startedAt) / 60_000;
    const energy = 10 - (awake * 100) / 120 + (2 - awake) * NEEDS_BALANCE.sleepEnergyPerMinute;
    expect(woke.needs?.energy).toBeCloseTo(energy, 1);
    expect(store.saves.at(-1)?.values.energy).toBeCloseTo(energy, 1);
    // The bed stays theirs until they have got up.
    expect(sender.attachment.seat).not.toBeNull();
    vi.setSystemTime(sender.attachment.resting!.leaving!.endsAt);
    await send({ type: 'ping', timestamp: 2 });
    expect(sender.attachment.seat).toBeNull();
    expect(other.sent.at(-1)).toMatchObject({ type: 'bed', visit: null });
  });

  it('sits with slower recovery and stops recovering when standing', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 80, thirst: 80, energy: 10, ...CLEAN },
    };
    const { sender, join, send } = setup({ store });
    await join();
    const chair = getInteractablesForMap('mall1').find((object) => object.actions.includes('sit'))!;
    const pose = getSeatPose(chair, 0)!;
    sender.attachment.player = { ...sender.attachment.player!, position: pose.approach };
    await send({ type: 'action', actionId: 'sit', objectId: chair.id, seatIndex: 0 });
    expect(lastNeeds(sender).activity).toBe('sitting');
    vi.setSystemTime(T0 + 60_000);
    await send({ type: 'action', actionId: 'stand' });
    expect(lastNeeds(sender).needs?.energy).toBeCloseTo(16, 2);
    vi.setSystemTime(T0 + 2 * 60_000);
    await send({ type: 'ping', timestamp: 1 });
    expect(lastNeeds(sender).needs?.energy).toBeCloseTo(16 - 100 / 120, 2);
  });

  it('refuses sleep on a chair and sit on a bed', async () => {
    const { sender, join, send } = setup({});
    await join();
    standAtBed(sender);
    await send({ type: 'action', actionId: 'sit', objectId: bed.id, seatIndex: 0 });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'invalid-object' });
    const chair = getInteractablesForMap('mall1').find((object) => object.actions.includes('sit'))!;
    sender.attachment.player = {
      ...sender.attachment.player!,
      position: getSeatPose(chair, 0)!.approach,
    };
    vi.setSystemTime(T0 + 1000);
    await send({ type: 'action', actionId: 'sleep', objectId: chair.id, seatIndex: 0 });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'invalid-object' });
    expect(sender.attachment.seat).toBeNull();
  });

  it('keeps a bed single-occupancy', async () => {
    const { sender, other, join, send } = setup({});
    await join();
    standAtBed(sender);
    other.attachment.seat = {
      actionId: 'sleep',
      objectId: bed.id,
      seatIndex: 0,
      position: bedPose.position,
      rotation: bedPose.rotation,
    };
    await send({ type: 'action', actionId: 'sleep', objectId: bed.id, seatIndex: 0 });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'seat-occupied' });
  });

  it('drinks a held, owned order once: restores thirst and broadcasts no secrets', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 50, thirst: 20, energy: 50, ...CLEAN },
    };
    const { sender, other, join, send } = setup({ store });
    await join();
    await send({ type: 'action', actionId: 'drink', orderId: ORDER });

    expect(store.consumes).toEqual([{ userId: UID, kind: 'drink', orderId: ORDER }]);
    expect(lastNeeds(sender).needs?.thirst).toBeCloseTo(20 + CONSUMABLE_RESTORE.drink.amount, 2);
    const broadcast = {
      type: 'player-action',
      playerId: 'sender',
      actionId: 'drink',
      itemId: 'latte',
      at: T0,
    };
    expect(other.sent).toContainEqual(broadcast);
    expect(JSON.stringify(other.sent)).not.toContain(ORDER);
    expect(needsOf(other)).toEqual([]);
    expect(store.saves.at(-1)?.values.thirst).toBeCloseTo(60, 2);
  });

  it('eats food through the food kind and restores hunger, clamped to 100', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 90, thirst: 50, energy: 50, ...CLEAN },
    };
    store.consumeResult = { ok: true, kind: 'food', itemId: 'sandwich' };
    const { sender, join, send } = setup({ store });
    await join();
    await send({ type: 'action', actionId: 'eat', orderId: ORDER });
    expect(store.consumes[0]?.kind).toBe('food');
    expect(lastNeeds(sender).needs?.hunger).toBe(100);
  });

  it('seats a diner without consuming, then broadcasts the item of the receipt (TASK-070)', async () => {
    const store = new FakeStore();
    store.consumeResult = { ok: true, kind: 'food', itemId: 'salad' };
    const { sender, other, join, send } = setup({ store });
    await join();
    const chair = getInteractablesForMap('mall1').find((item) => item.actions.includes('dine'))!;
    const pose = getSeatPose(chair, 0, 'dine')!;
    sender.attachment.player = { ...sender.attachment.player!, position: pose.approach };

    await send({ type: 'action', actionId: 'dine', objectId: chair.id, seatIndex: 0 });
    expect(sender.attachment.seat).toMatchObject({ actionId: 'dine', objectId: chair.id });
    expect(sender.attachment.needs?.activity).toBe('sitting');
    expect(store.consumes).toEqual([]);

    vi.setSystemTime(Date.now() + 5000);
    await send({ type: 'action', actionId: 'eat', orderId: ORDER });
    expect(store.consumes).toHaveLength(1);
    const eaten = other.sent.filter(
      (message) => message.type === 'player-action' && message.actionId === 'eat',
    );
    expect(eaten).toEqual([
      expect.objectContaining({
        playerId: 'sender',
        itemId: 'salad',
        objectId: chair.id,
        seatIndex: 0,
      }),
    ]);
    // Still seated: leaving is a separate request.
    expect(sender.attachment.seat).not.toBeNull();
  });

  it('refuses to dine at a seat without a table (TASK-070)', async () => {
    const { sender, join, send } = setup({});
    await join();
    standAtBed(sender);
    await send({ type: 'action', actionId: 'dine', objectId: bed.id, seatIndex: 0 });
    expect(sender.attachment.seat).toBeNull();
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'invalid-object' });
  });

  it.each([
    ['order_not_found', 'order-not-found'],
    ['already_consumed', 'order-consumed'],
    ['order_expired', 'order-expired'],
    ['unavailable', 'needs-unavailable'],
  ] as const)('maps a %s refusal to %s and changes nothing', async (dbCode, wireCode) => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 50, thirst: 20, energy: 50, ...CLEAN },
    };
    store.consumeResult = { ok: false, code: dbCode };
    const { sender, other, join, send } = setup({ store });
    await join();
    const savesBefore = store.saves.length;
    const otherBefore = other.sent.length;
    await send({ type: 'action', actionId: 'drink', orderId: ORDER });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: wireCode });
    expect(lastNeeds(sender).needs?.thirst).toBe(20);
    expect(other.sent.length).toBe(otherBefore);
    expect(store.saves.length).toBe(savesBefore);
  });

  it('rejects consumption without an order, for guests, and while asleep', async () => {
    const store = new FakeStore();
    const { sender, join, send } = setup({ store });
    await join();
    await send({ type: 'action', actionId: 'drink' });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'order-not-found' });

    standAtBed(sender);
    vi.setSystemTime(T0 + 1000);
    await send({ type: 'action', actionId: 'sleep', objectId: bed.id, seatIndex: 0 });
    vi.setSystemTime(T0 + 2000);
    await send({ type: 'action', actionId: 'eat', orderId: ORDER });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'action-busy' });
    expect(store.consumes).toEqual([]);

    const guest = setup({ authUid: null });
    await guest.join();
    await guest.send({ type: 'action', actionId: 'drink', orderId: ORDER });
    expect(guest.sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'needs-unavailable' });
    expect(guest.store?.consumes).toEqual([]);
  });

  it('rate-limits a burst so a second consume never reaches the database', async () => {
    const store = new FakeStore();
    const { sender, join, send } = setup({ store });
    await join();
    await send({ type: 'action', actionId: 'drink', orderId: ORDER });
    await send({ type: 'action', actionId: 'drink', orderId: ORDER });
    expect(store.consumes).toHaveLength(1);
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'action-rate-limited' });
  });

  it('rejects client-supplied amounts or values outright', async () => {
    const store = new FakeStore();
    const { sender, join, send } = setup({ store });
    await join();
    await send({ type: 'action', actionId: 'drink', orderId: ORDER, amount: 100 });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'invalid-message' });
    await send({ type: 'action', actionId: 'drink', orderId: 'not-a-uuid' });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'invalid-message' });
    await send({ type: 'needs', needs: { hunger: 100, thirst: 100, energy: 100, ...CLEAN } });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'invalid-message' });
    expect(store.consumes).toEqual([]);
  });

  it('saves the final values once on disconnect and stops recovery', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 80, thirst: 80, energy: 10, ...CLEAN },
    };
    const { sender, join, send, room } = setup({ store });
    await join();
    standAtBed(sender);
    await send({ type: 'action', actionId: 'sleep', objectId: bed.id, seatIndex: 0 });
    const awake = (sender.attachment.resting!.sleepsAt! - T0) / 60_000;
    vi.setSystemTime(T0 + 60_000);
    await room.webSocketClose(sender as unknown as WebSocket, 1001, '', true);
    expect(store.saves.at(-1)?.values.energy).toBeCloseTo(
      10 - (awake * 100) / 120 + (1 - awake) * NEEDS_BALANCE.sleepEnergyPerMinute,
      1,
    );
    expect(sender.attachment.resting).toBeNull();
    expect(store.saves.at(-1)?.observedAt).toBe(T0 + 60_000);
    expect(sender.attachment.needs).toBeNull();
  });

  it('keeps the owner snapshot far below the 8 KiB wire cap', async () => {
    const { sender, join } = setup({});
    await join();
    expect(JSON.stringify(lastNeeds(sender)).length).toBeLessThan(256);
    expect(NEEDS_SYNC.snapshotIntervalMs).toBeGreaterThanOrEqual(5000);
  });

  it('refuses a wave while asleep but still lets the sleeper wake up', async () => {
    const { sender, other, join, send } = setup({});
    await join();
    standAtBed(sender);
    await send({ type: 'action', actionId: 'sleep', objectId: bed.id, seatIndex: 0 });
    const otherBefore = other.sent.length;
    vi.setSystemTime(T0 + 5000);
    await send({ type: 'emote', emote: 'wave' });
    expect(sender.sent.at(-1)).toMatchObject({ type: 'error', code: 'action-busy' });
    expect(other.sent.length).toBe(otherBefore);
    vi.setSystemTime(T0 + 10_000);
    await send({ type: 'action', actionId: 'stand' });
    expect(sender.attachment.resting?.leaving).not.toBeNull();
  });

  it('throttles release checkpoints so a sit/stand loop is not a write per release', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 80, thirst: 80, energy: 10, ...CLEAN },
    };
    const { sender, join, send } = setup({ store });
    await join();
    const chair = getInteractablesForMap('mall1').find((object) => object.actions.includes('sit'))!;
    sender.attachment.player = {
      ...sender.attachment.player!,
      position: getSeatPose(chair, 0)!.approach,
    };
    await send({ type: 'action', actionId: 'sit', objectId: chair.id, seatIndex: 0 });
    vi.setSystemTime(T0 + 3000);
    await send({ type: 'action', actionId: 'stand' });
    // A released player stands where the client steps back to, clear of the chair.
    expect(sender.attachment.player?.position).toEqual(getSeatExit(chair, 0));
    // Joined from a saved row at T0: the release three seconds later is not due.
    expect(store.saves).toHaveLength(0);
    vi.setSystemTime(T0 + 6000);
    await send({ type: 'action', actionId: 'sit', objectId: chair.id, seatIndex: 0 });
    vi.setSystemTime(T0 + NEEDS_SYNC.releaseCheckpointMinMs + 1000);
    await send({ type: 'action', actionId: 'stand' });
    expect(store.saves).toHaveLength(1);
  });

  it('applies a consume restore to another tab of the same account in the room', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 50, thirst: 20, energy: 50, ...CLEAN },
    };
    const { sender, other, join, send } = setup({ store });
    await join();
    // A second tab of the same account, already loaded, plus an unrelated player.
    other.attachment.authUid = UID;
    other.attachment.needs = structuredClone(sender.attachment.needs);
    await send({ type: 'action', actionId: 'drink', orderId: ORDER });
    expect(store.consumes).toHaveLength(1);
    expect(lastNeeds(other).needs?.thirst).toBeCloseTo(60, 2);
    expect(other.attachment.needs?.status).toBe('ready');
  });

  it('never leaks a restore to a different account in the room', async () => {
    const store = new FakeStore();
    store.loadResult = {
      ok: true,
      found: true,
      values: { hunger: 50, thirst: 20, energy: 50, ...CLEAN },
    };
    const { sender, other, join, send } = setup({ store });
    await join();
    other.attachment.authUid = '00000000-0000-4000-8000-000000000b02';
    other.attachment.needs = structuredClone(sender.attachment.needs);
    await send({ type: 'action', actionId: 'drink', orderId: ORDER });
    expect(needsOf(other)).toEqual([]);
  });

  it('ignores a load that finishes after the socket left', async () => {
    const store = new FakeStore();
    let release: (value: NeedsLoadResult) => void = () => {};
    store.load = () =>
      new Promise<NeedsLoadResult>((resolve) => {
        release = resolve;
      });
    const { sender, join, room } = setup({ store });
    const joining = join();
    await vi.waitFor(() => expect(sender.attachment.needs?.status).toBe('loading'));
    await room.webSocketClose(sender as unknown as WebSocket, 1000, '', true);
    release({ ok: true, found: true, values: { hunger: 1, thirst: 1, energy: 1, ...CLEAN } });
    await joining;
    expect(needsOf(sender)).toEqual([]);
    expect(store.saves).toEqual([]);
  });
});
