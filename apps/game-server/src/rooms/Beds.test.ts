import {
  STARTER_HOME_ITEMS,
  STARTER_HOUSE,
  STARTER_STRUCTURE,
  getSeatPose,
  type NeedsValues,
} from '@the-simsis/game-config';
import type { HomeItem, ServerMessage, Vec2 } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { parseServerMessage } from '@the-simsis/validation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeStore } from '../home/homeStore';
import type { NeedsStore } from '../needs/needsStore';
import { createSocketAttachment, type SocketAttachment } from './attachment';

vi.mock('cloudflare:workers', () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

const { PlazaRoom } = await import('./PlazaRoom');

const UID = '00000000-0000-4000-8000-000000000a01';
const NEEDS: NeedsValues = { hunger: 50, thirst: 50, energy: 40, bladder: 50, hygiene: 50 };
const BED = 'house-bed';
const beside = getSeatPose(
  STARTER_HOUSE.objects.find(({ id }) => id === BED)!,
  0,
  'sleep',
)!.approach;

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
  get energy(): number {
    return this.attachment.needs!.values.energy;
  }
}

function setup() {
  const socket = () =>
    new FakeSocket(createSocketAttachment(`house:${UID}`, crypto.randomUUID(), UID));
  const [tab, other] = [socket(), socket()];
  const room = new PlazaRoom({ getWebSockets: () => [tab, other] } as never, {} as never);
  const saves: NeedsValues[] = [];
  const items = STARTER_HOME_ITEMS as readonly HomeItem[];
  Object.assign(room, {
    homeStoreCache: {
      load: async () => ({ revision: 1, items, structure: STARTER_STRUCTURE, delivery: null }),
    } as Partial<HomeStore>,
    needsStoreCache: {
      load: async () => ({ ok: true, found: true, values: NEEDS }),
      save: async (_uid, values) => {
        saves.push(values);
        return true;
      },
    } as Partial<NeedsStore>,
  });
  const send = (from: FakeSocket, message: object) =>
    room.webSocketMessage(from as unknown as WebSocket, JSON.stringify(message));
  const join = (from: FakeSocket) =>
    send(from, {
      type: 'join',
      protocolVersion: PROTOCOL_VERSION,
      name: 'Ana',
      appearance: {
        characterModel: 'kate',
        skinTone: 2,
        hairStyle: 1,
        hairColor: 1,
        topColor: 1,
        bottomColor: 0,
        shoeColor: 0,
      },
    });
  const sleep = async (from: FakeSocket, position: Vec2 = beside) => {
    from.attachment.player = { ...from.attachment.player!, position };
    await send(from, { type: 'action', actionId: 'sleep', objectId: BED, seatIndex: 0 });
  };
  const getUp = (from: FakeSocket) => send(from, { type: 'action', actionId: 'stand' });
  const ping = (from: FakeSocket) => send(from, { type: 'ping', timestamp: 1 });
  const leave = (from: FakeSocket) =>
    room.webSocketClose(from as unknown as WebSocket, 1006, '', false);
  return { tab, other, saves, send, join, sleep, getUp, ping, leave };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2027, 0, 2, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the bed (TASK-098)', () => {
  it('gives no energy back while they change, and does from the moment they lie down', async () => {
    const { tab, join, sleep, ping } = setup();
    await join(tab);
    await sleep(tab);
    const { startedAt, sleepsAt } = tab.attachment.resting!;
    let before = tab.energy;
    for (let now = startedAt + 2000; now < sleepsAt!; now += 2000) {
      vi.setSystemTime(now);
      await ping(tab);
      expect(tab.energy).toBeLessThanOrEqual(before);
      before = tab.energy;
    }
    vi.setSystemTime(sleepsAt! + 30_000);
    await ping(tab);
    expect(tab.energy - before).toBeCloseTo(12, 0);
  });

  it('keeps the bed from the first moment and until they are dressed', async () => {
    const { tab, other, join, sleep, getUp, ping } = setup();
    await join(tab);
    await join(other);
    await sleep(tab);
    await sleep(other);
    expect(other.last('error')!.code).toBe('seat-occupied');

    vi.advanceTimersByTime(7000);
    await getUp(tab);
    const { leaving, sleepsAt } = tab.attachment.resting!;
    expect(sleepsAt).toBeNull();
    expect(leaving!.endsAt).toBeGreaterThan(Date.now() + 2000);
    await sleep(other);
    expect(other.last('error')!.code).toBe('seat-occupied');
    // Asking again does not skip the clothes.
    await getUp(tab);
    expect(tab.attachment.resting).not.toBeNull();

    vi.setSystemTime(leaving!.endsAt);
    await ping(other);
    expect(tab.attachment.seat).toBeNull();
    expect(tab.attachment.player!.position).toEqual(leaving!.end.position);
    expect(other.last('bed')!.visit).toBeNull();
    await sleep(other);
    expect(other.attachment.resting).not.toBeNull();
  });

  it('is told, in a message of the protocol, to who arrives while they sleep', async () => {
    const { tab, other, join, sleep } = setup();
    await join(tab);
    await sleep(tab);
    vi.advanceTimersByTime(90_000);
    await join(other);
    const message = other.last('bed')!;
    expect(message.visit).toMatchObject({ objectId: BED, elapsedMs: 90_000, leavesAtMs: null });
    expect(message.visit!.clothes.isOnlyShoes).toBe(false);
    expect(parseServerMessage(message)).toEqual(message);
  });

  it('holds everything else off, also the furniture', async () => {
    const { tab, other, join, sleep, send } = setup();
    await join(tab);
    await join(other);
    await sleep(tab);
    await send(tab, { type: 'emote', emote: 'wave' });
    expect(tab.last('error')!.code).toBe('action-busy');
    const { position } = tab.attachment.player!;
    await send(tab, { type: 'move', position: { x: 0, z: 0 }, rotation: 0, moving: true });
    expect(tab.attachment.player!.position).toEqual(position);
    await send(other, {
      type: 'home-save',
      requestId: '00000000-0000-4000-9000-000000000001',
      revision: 1,
      expectedTotal: 0,
      changes: { moves: [], sells: [], buys: [{ sku: 'plant', at: null }] },
    });
    expect(other.last('home-save-rejected')!.code).toBe('seated');
  });

  it('lets others walk along the bed, as their browser does', async () => {
    const { tab, other, join, sleep, send } = setup();
    await join(tab);
    await join(other);
    await sleep(tab);
    const { x, z } = beside;
    const at = { x: x - 0.8, z: z + 0.05 };
    other.attachment.player = { ...other.attachment.player!, position: at };
    for (let step = 1; step <= 16; step += 1) {
      vi.advanceTimersByTime(100);
      const position = { x: at.x + step * 0.1, z: at.z };
      await send(other, { type: 'move', position, rotation: 0, moving: true });
      expect(other.attachment.player!.position.x, `step ${step}`).toBeCloseTo(position.x, 2);
    }
  });

  it('frees the bed and saves the rest when the connection ends', async () => {
    const { tab, other, saves, join, sleep, leave } = setup();
    await join(tab);
    await join(other);
    await sleep(tab);
    const start = tab.energy;
    vi.advanceTimersByTime(120_000);
    await leave(tab);
    expect(saves.at(-1)!.energy).toBeGreaterThan(start + 20);
    expect(other.last('bed')!.visit).toBeNull();
    await sleep(other);
    expect(other.attachment.resting).not.toBeNull();
  });

  it('leaves the stored equipment alone', async () => {
    const { tab, join, sleep } = setup();
    await join(tab);
    const { equipment, appearance } = tab.attachment.player!;
    await sleep(tab);
    vi.advanceTimersByTime(60_000);
    expect(tab.attachment.player).toMatchObject({ appearance });
    expect(tab.attachment.player!.equipment).toEqual(equipment);
    expect(tab.sent.some(({ type }) => type === 'player-equipment')).toBe(false);
  });
});
