import { ROOM_LIMITS } from '@the-simsis/game-config';
import type { ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const ANA = '00000000-0000-4000-8000-000000000a01';
const BEA = '00000000-0000-4000-8000-000000000b01';
const appearance = {
  characterModel: 'remy',
  skinTone: 0,
  hairStyle: 0,
  hairColor: 0,
  topColor: 0,
  bottomColor: 0,
  shoeColor: 0,
};

class FakeSocket {
  readonly sent: ServerMessage[] = [];
  readonly closed: number[] = [];
  constructor(private attachment: SocketAttachment) {}
  serializeAttachment(value: SocketAttachment): void {
    this.attachment = structuredClone(value);
  }
  deserializeAttachment(): SocketAttachment {
    return structuredClone(this.attachment);
  }
  send(raw: string): void {
    this.sent.push(JSON.parse(raw) as ServerMessage);
  }
  close(code: number): void {
    this.closed.push(code);
  }
  count(type: ServerMessage['type']): number {
    return this.sent.filter((message) => message.type === type).length;
  }
}

/** `sockets` are the ones a room finds when it wakes up. */
function setup(sockets: FakeSocket[] = []) {
  const room = new PlazaRoom({ getWebSockets: () => sockets } as never, {} as never);
  const say = (from: FakeSocket, message: object) =>
    room.webSocketMessage(from as unknown as WebSocket, JSON.stringify(message));
  const enter = async (uid: string) => {
    const socket = new FakeSocket(createSocketAttachment('plaza:001', crypto.randomUUID(), uid));
    sockets.push(socket);
    await say(socket, {
      type: 'join',
      protocolVersion: PROTOCOL_VERSION,
      name: 'Ana',
      appearance,
    });
    return socket;
  };
  /** What a new connection of an account is answered; null when it is let in. */
  const refusal = async (uid: string) =>
    (
      await (
        room as unknown as { refuseConnection(uid: string): Promise<Response | null> }
      ).refuseConnection(uid)
    )?.status ?? null;
  return { say, enter, refusal };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a flood of messages', () => {
  it('gets the connection closed, and nothing else from it is answered', async () => {
    const { say, enter } = setup();
    const [noisy, other] = [await enter(ANA), await enter(BEA)];
    for (let index = 0; index < 1000; index += 1) await say(noisy, { type: 'ping', timestamp: 1 });
    expect(noisy.closed).toEqual([4008]);
    expect(noisy.count('pong')).toBeLessThan(ROOM_LIMITS.messageBurst);
    expect(other.count('player-left')).toBe(1);
    expect(other.closed).toEqual([]);
  });

  it('is not what somebody who walks and talks does', async () => {
    const { say, enter } = setup();
    const player = await enter(ANA);
    // Ten seconds at the pace of the game, and a bit more.
    for (let index = 0; index < 150; index += 1) {
      await vi.advanceTimersByTimeAsync(66);
      await say(player, { type: 'move', position: { x: 0, z: 9 }, rotation: 0, moving: true });
    }
    expect(player.closed).toEqual([]);
  });

  it('of new names is not repeated to the room, which keeps the last one', async () => {
    const { say, enter } = setup();
    const [noisy, other] = [await enter(ANA), await enter(BEA)];
    for (let index = 0; index < 50; index += 1) {
      await say(noisy, { type: 'profile', name: `Name ${index}`, appearance });
    }
    expect(other.count('player-profile')).toBe(ROOM_LIMITS.profileBurst);
    expect(noisy.deserializeAttachment().player?.name).toBe('Name 49');
  });
});

describe('the places of a room', () => {
  it('are not all for one account', async () => {
    const { enter, refusal } = setup();
    for (let index = 0; index < ROOM_LIMITS.maxSocketsPerAccount; index += 1) {
      expect(await refusal(ANA)).toBeNull();
      await enter(ANA);
    }
    expect(await refusal(ANA)).toBe(429);
    expect(await refusal(BEA)).toBeNull();
  });

  it('are given up by a connection that has long been silent', async () => {
    const { say, enter, refusal } = setup();
    const first = await enter(ANA);
    const second = await enter(ANA);
    await enter(ANA);
    await vi.advanceTimersByTimeAsync(ROOM_LIMITS.silentSocketMs - 1000);
    await say(second, { type: 'ping', timestamp: 1 });
    expect(await refusal(ANA)).toBe(429);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await refusal(ANA)).toBeNull();
    expect(first.closed).toEqual([4008]);
    expect(second.closed).toEqual([]);
    expect(second.count('player-left')).toBeGreaterThan(0);
  });

  it('are not taken from live windows because the room slept and forgot them', async () => {
    const before = setup();
    const tabs = [await before.enter(ANA), await before.enter(ANA), await before.enter(ANA)];
    await vi.advanceTimersByTimeAsync(30_000);
    const awake = setup(tabs);
    expect(await awake.refusal(ANA)).toBe(429);
    expect(tabs.flatMap((tab) => tab.closed)).toEqual([]);
    // One that says nothing since then does give up its place.
    await vi.advanceTimersByTimeAsync(ROOM_LIMITS.silentSocketMs + 1000);
    await awake.say(tabs[0]!, { type: 'ping', timestamp: 1 });
    expect(await awake.refusal(ANA)).toBeNull();
    expect(tabs.map((tab) => tab.closed)).toEqual([[], [4008], [4008]]);
  });
});
