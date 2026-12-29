import {
  STARTER_HOME_ITEMS,
  STARTER_HOUSE,
  STARTER_STRUCTURE,
  bathroomStand,
  homeRoomAt,
  type NeedsValues,
} from '@the-simsis/game-config';
import type { BathroomVisit, HomeItem, ServerMessage, Vec2 } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeStore } from '../home/homeStore';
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

const UID = '00000000-0000-4000-8000-000000000a01';
const NEEDS: NeedsValues = { hunger: 50, thirst: 50, energy: 50, bladder: 20, hygiene: 30 };
const HALL: Vec2 = { x: 3.5, z: -1.75 };
/** On the free floor of the bathroom, away from the shower. */
const INSIDE: Vec2 = { x: -3.3, z: -1.5 };
const HOME = { items: STARTER_HOME_ITEMS as readonly HomeItem[], structure: STARTER_STRUCTURE };
const BATHROOM = homeRoomAt(STARTER_STRUCTURE, INSIDE);

const standAt = (id: string): Vec2 =>
  bathroomStand(
    HOME.items.find((item) => item.id === id)!,
    STARTER_HOUSE,
  )!;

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
  get visit(): BathroomVisit | null | undefined {
    return this.last('bathroom')?.visit;
  }
  get position(): Vec2 {
    return this.attachment.player!.position;
  }
  /** Skips the walk there: the room has its own tests for steps. */
  put(position: Vec2): void {
    this.attachment.player = { ...this.attachment.player!, position };
  }
}

function setup(characterModel: 'remy' | 'kate' = 'remy') {
  const socket = () =>
    new FakeSocket(createSocketAttachment(`house:${UID}`, crypto.randomUUID(), UID));
  const [tab, other] = [socket(), socket()];
  const room = new PlazaRoom({ getWebSockets: () => [tab, other] } as never, {} as never);
  const saves: NeedsValues[] = [];
  Object.assign(room, {
    homeStoreCache: {
      load: async () => ({ revision: 1, ...HOME, delivery: null }),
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
        characterModel,
        skinTone: 2,
        hairStyle: 1,
        hairColor: 1,
        topColor: 1,
        bottomColor: 0,
        shoeColor: 0,
      },
    });
  const start = async (from: FakeSocket, id: string) => {
    from.put(standAt(id));
    await send(from, { type: 'bathroom', action: 'start', itemId: id });
  };
  const move = (from: FakeSocket, position: Vec2, moving = true) =>
    send(from, { type: 'move', position, rotation: 0, moving });
  const ping = (from: FakeSocket) => send(from, { type: 'ping', timestamp: 1 });
  const leave = (from: FakeSocket) =>
    room.webSocketClose(from as unknown as WebSocket, 1006, '', false);
  return { tab, other, saves, send, join, start, move, ping, leave };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2027, 0, 2, 12));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the toilet (TASK-091)', () => {
  it('is for one thing or the other, and only a man stands', async () => {
    const actOf = async (model: 'remy' | 'kate', chance: number) => {
      vi.spyOn(Math, 'random').mockReturnValue(chance);
      const { tab, join, start } = setup(model);
      await join(tab);
      await start(tab, 'house-toilet');
      return tab.visit?.act;
    };
    expect(await actOf('remy', 0.9)).toBe('pee-standing');
    expect(await actOf('kate', 0.9)).toBe('pee-seated');
    expect(await actOf('remy', 0.1)).toBe('poo');
    expect(await actOf('kate', 0.1)).toBe('poo');
  });

  it('empties the bladder when it is seen to its end, and not before', async () => {
    const { tab, other, saves, join, start, send } = setup();
    await join(tab);
    await join(other);
    await start(tab, 'house-toilet');
    expect(other.visit).toMatchObject({ itemId: 'house-toilet', elapsedMs: 0 });
    await send(tab, { type: 'bathroom', action: 'finish' });
    expect(tab.visit).not.toBeNull();
    expect(tab.attachment.needs!.values.bladder).toBeLessThan(21);
    vi.advanceTimersByTime(tab.attachment.bathing!.seconds * 1000);
    await send(tab, { type: 'bathroom', action: 'finish' });
    expect(tab.visit).toBeNull();
    expect(other.visit).toBeNull();
    expect(tab.last('needs')!.needs!.bladder).toBe(100);
    // The other window of the account has the same needs.
    expect(other.last('needs')!.needs!.bladder).toBe(100);
    expect(saves.at(-1)!.bladder).toBe(100);
  });

  it('is refused from far away, for what is not one, and twice at once', async () => {
    const { tab, other, join, start, send } = setup();
    await join(tab);
    await join(other);
    tab.put(HALL);
    await send(tab, { type: 'bathroom', action: 'start', itemId: 'house-toilet' });
    expect(tab.last('error')!.code).toBe('bathroom-refused');
    vi.advanceTimersByTime(1000);
    await send(tab, { type: 'bathroom', action: 'start', itemId: 'house-fridge' });
    expect(tab.last('error')!.code).toBe('bathroom-refused');
    expect(tab.visit).toBeUndefined();
    vi.advanceTimersByTime(1000);
    await start(tab, 'house-toilet');
    await start(other, 'house-toilet');
    expect(other.last('error')!.code).toBe('bathroom-in-use');
    // Nor does anybody undress for the shower beside them.
    vi.advanceTimersByTime(1000);
    await start(other, 'house-shower');
    expect(other.last('error')!.code).toBe('bathroom-in-use');
  });

  it('does not close the room', async () => {
    const { tab, other, join, start, move } = setup();
    await join(tab);
    await join(other);
    await start(tab, 'house-toilet');
    other.put({ x: -2.7, z: -1.5 });
    vi.advanceTimersByTime(1000);
    await move(other, { x: -3, z: -1.5 });
    expect(homeRoomAt(STARTER_STRUCTURE, other.position)).toBe(BATHROOM);
  });
});

describe('the shower (TASK-091)', () => {
  it('begins at once when nobody else is there, and gives the hygiene back', async () => {
    const { tab, join, start, ping } = setup();
    await join(tab);
    await start(tab, 'house-shower');
    expect(tab.visit).toMatchObject({ act: 'shower', elapsedMs: 0 });
    const { seconds, main, end } = tab.attachment.bathing!;
    vi.advanceTimersByTime(main.to * 1000 + 50);
    await ping(tab);
    expect(tab.last('needs')!.needs!.hygiene).toBe(100);
    expect(tab.visit).not.toBeNull();
    vi.advanceTimersByTime((seconds - main.to) * 1000);
    await ping(tab);
    expect(tab.visit).toBeNull();
    expect(tab.position).toEqual(end.position);
  });

  it('waits until the others have walked out, and then lets nobody in until the end', async () => {
    const { tab, other, join, start, move, ping } = setup();
    await join(tab);
    await join(other);
    other.put(INSIDE);
    await start(tab, 'house-shower');
    expect(tab.visit!.elapsedMs).toBeNull();
    expect(other.visit!.elapsedMs).toBeNull();
    // They go by the door, a step at a time.
    for (const x of [-3, -2.7, -2.4]) {
      vi.advanceTimersByTime(400);
      await move(other, { x, z: -1.5 });
    }
    expect(homeRoomAt(STARTER_STRUCTURE, other.position)).not.toBe(BATHROOM);
    expect(tab.visit!.elapsedMs).toBe(0);

    const outside = other.position;
    vi.advanceTimersByTime(1000);
    await move(other, { x: -3.1, z: -1.5 });
    expect(other.position).toEqual(outside);

    vi.advanceTimersByTime(tab.attachment.bathing!.seconds * 1000);
    await ping(tab);
    expect(tab.visit).toBeNull();
    for (const x of [-2.7, -3.1]) {
      vi.advanceTimersByTime(400);
      await move(other, { x, z: -1.5 });
    }
    expect(homeRoomAt(STARTER_STRUCTURE, other.position)).toBe(BATHROOM);
  });

  it('takes out whoever does not leave', async () => {
    const { tab, other, join, start, ping } = setup();
    await join(tab);
    await join(other);
    other.put(INSIDE);
    await start(tab, 'house-shower');
    vi.advanceTimersByTime(9_000);
    await ping(tab);
    expect(tab.visit!.elapsedMs).toBeNull();
    vi.advanceTimersByTime(1_500);
    await ping(tab);
    expect(tab.visit!.elapsedMs).toBe(0);
    expect(homeRoomAt(STARTER_STRUCTURE, other.position)).not.toBe(BATHROOM);
    expect(other.last('player-moved')).toMatchObject({
      playerId: other.attachment.playerId,
      position: other.position,
    });
  });

  it('can be called off while waiting, by asking or by walking away, and not later', async () => {
    const { tab, other, join, start, send, move } = setup();
    await join(tab);
    await join(other);
    other.put(INSIDE);
    await start(tab, 'house-shower');
    await send(tab, { type: 'bathroom', action: 'cancel' });
    expect(tab.visit).toBeNull();
    vi.advanceTimersByTime(1000);
    await start(tab, 'house-shower');
    const { x, z } = tab.position;
    await move(tab, { x: x + 0.2, z });
    expect(other.visit).toBeNull();

    other.put(HALL);
    vi.advanceTimersByTime(1000);
    await start(tab, 'house-shower');
    const at = tab.position;
    vi.advanceTimersByTime(3000);
    await send(tab, { type: 'bathroom', action: 'cancel' });
    await move(tab, { x: at.x + 0.3, z: at.z });
    expect(tab.visit!.elapsedMs).toBe(0);
    expect(tab.position).toEqual(at);
  });

  it('gives back what was washed when it is cut short, and still leaves time to dress', async () => {
    const { tab, join, start, send } = setup();
    await join(tab);
    await start(tab, 'house-shower');
    const { main, seconds } = tab.attachment.bathing!;
    vi.advanceTimersByTime(((main.from + main.to) / 2) * 1000);
    await send(tab, { type: 'bathroom', action: 'finish' });
    expect(tab.visit!.elapsedMs).toBe(Math.round(main.to * 1000));
    // 30 and a half of 100, less what was lost meanwhile.
    expect(tab.last('needs')!.needs!.hygiene).toBeCloseTo(80, -0.5);
    vi.advanceTimersByTime((seconds - main.to) * 1000);
    await send(tab, { type: 'bathroom', action: 'finish' });
    expect(tab.visit).toBeNull();
    expect(tab.last('needs')!.needs!.hygiene).toBeLessThan(85);
  });

  it('opens the door again when the connection of who washes ends', async () => {
    const { tab, other, saves, join, start, move, leave } = setup();
    await join(tab);
    await join(other);
    await start(tab, 'house-shower');
    vi.advanceTimersByTime(tab.attachment.bathing!.main.to * 1000);
    await leave(tab);
    expect(saves.at(-1)!.hygiene).toBe(100);
    other.put({ x: -2.7, z: -1.5 });
    vi.advanceTimersByTime(1000);
    await move(other, { x: -3.1, z: -1.5 });
    expect(homeRoomAt(STARTER_STRUCTURE, other.position)).toBe(BATHROOM);
  });

  it('is told to who arrives in the middle of it, and holds everything else off', async () => {
    const { tab, other, join, start, send } = setup();
    await join(tab);
    await start(tab, 'house-shower');
    vi.advanceTimersByTime(4000);
    await join(other);
    expect(other.visit).toMatchObject({ act: 'shower', elapsedMs: 4000 });
    await send(tab, { type: 'emote', emote: 'wave' });
    expect(tab.last('error')!.code).toBe('action-busy');
  });

  it('keeps the furniture where it is meanwhile', async () => {
    const { tab, other, join, start, send } = setup();
    await join(tab);
    await join(other);
    await start(tab, 'house-shower');
    await send(other, {
      type: 'home-save',
      requestId: '00000000-0000-4000-9000-000000000001',
      revision: 1,
      expectedTotal: 0,
      changes: { moves: [], sells: [], buys: [{ sku: 'plant', at: null }] },
    });
    expect(other.last('home-save-rejected')!.code).toBe('seated');
  });

  it('lets nobody begin with the toilet of a room that is being emptied', async () => {
    const { tab, other, join, start, ping } = setup();
    await join(tab);
    await join(other);
    other.put(INSIDE);
    await start(tab, 'house-shower');
    expect(tab.visit!.elapsedMs).toBeNull();
    // Both asked at the same time: this one arrives while the first waits.
    await start(other, 'house-toilet');
    expect(other.last('error')?.code).toBe('bathroom-in-use');
    expect(other.attachment.bathing).toBeNull();
    vi.advanceTimersByTime(10_500);
    await ping(tab);
    expect(tab.visit!.elapsedMs).toBe(0);
    expect(homeRoomAt(STARTER_STRUCTURE, other.position)).not.toBe(BATHROOM);
  });
});
