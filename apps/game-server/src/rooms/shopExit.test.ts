import { MALL_WORLD, SHOP_EXIT_COOLDOWN_MS, getWorldEntry } from '@the-simsis/game-config';
import type { PlayerState, ServerMessage } from '@the-simsis/game-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSocketAttachment, type SocketAttachment } from './attachment';

// `cloudflare:workers` only exists inside workerd; a bare base class is enough
// to drive the message handler in Node.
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

function player(id: string, position: { x: number; z: number }): PlayerState {
  return {
    id,
    name: id,
    appearance: { skinTone: 0, hairStyle: 0, hairColor: 0, outfitColor: 0 } as never,
    position,
    rotation: 1,
    moving: true,
  };
}

function setup(roomId: string, at: { x: number; z: number }, lastActionAt = 0) {
  const sender = new FakeSocket(createSocketAttachment(roomId, 'sender'));
  sender.attachment.player = player('sender', at);
  sender.attachment.lastActionAt = lastActionAt;
  const other = new FakeSocket(createSocketAttachment(roomId, 'other'));
  other.attachment.player = player('other', { x: 0, z: 0 });
  const sockets = [sender, other];
  const room = new PlazaRoom({ getWebSockets: () => sockets } as never, {} as never);
  const send = (message: object) =>
    room.webSocketMessage(sender as unknown as WebSocket, JSON.stringify(message));
  return { room, sender, other, send };
}

const kinetik = MALL_WORLD.shops.find((shop) => shop.id === 'kinetik')!;
const nearCounter = { x: kinetik.counter.x + 0.5, z: kinetik.counter.z + 1 };

describe('PlazaRoom shop-exit handler', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('teleports to the storefront and tells everyone, the sender included', async () => {
    const { sender, other, send } = setup('mall:001', nearCounter);
    await send({ type: 'shop-exit', shopId: 'kinetik' });

    const moved: ServerMessage = {
      type: 'player-moved',
      playerId: 'sender',
      position: kinetik.exit.position,
      rotation: kinetik.exit.rotation,
      moving: false,
    };
    // A player-moved addressed to your own id is the authoritative teleport.
    expect(sender.sent).toEqual([moved]);
    expect(other.sent).toEqual([moved]);
    expect(sender.attachment.player).toMatchObject({
      position: kinetik.exit.position,
      rotation: kinetik.exit.rotation,
      moving: false,
    });
    expect(sender.attachment.lastActionAt).toBeGreaterThan(0);
  });

  it('rejects a shop the room does not have with invalid-shop', async () => {
    // The plaza has no shops, so a well-formed shop id still resolves to nothing.
    const { sender, other, send } = setup(
      'plaza:001',
      getWorldEntry(MALL_WORLD, 'plaza-gate').position,
    );
    const before = structuredClone(sender.attachment.player);
    await send({ type: 'shop-exit', shopId: 'kinetik' });

    expect(sender.sent).toEqual([
      { type: 'error', code: 'invalid-shop', message: 'Shop not found' },
    ]);
    expect(other.sent).toEqual([]);
    expect(sender.attachment.player).toEqual(before);
  });

  it('rejects a player away from the counter with shop-too-far, not too-far', async () => {
    const { sender, other, send } = setup('mall:001', { x: kinetik.counter.x, z: 10 });
    const before = structuredClone(sender.attachment.player);
    await send({ type: 'shop-exit', shopId: 'kinetik' });

    expect(sender.sent).toEqual([
      { type: 'error', code: 'shop-too-far', message: 'Move closer to the shop counter' },
    ]);
    expect(other.sent).toEqual([]);
    expect(sender.attachment.player).toEqual(before);
  });

  it('rate-limits a second request inside the cooldown', async () => {
    const { sender, other, send } = setup('mall:001', nearCounter, Date.now());
    await send({ type: 'shop-exit', shopId: 'kinetik' });

    expect(SHOP_EXIT_COOLDOWN_MS).toBeGreaterThan(0);
    expect(sender.sent).toEqual([
      {
        type: 'error',
        code: 'action-rate-limited',
        message: 'Please wait before interacting again',
      },
    ]);
    expect(other.sent).toEqual([]);
    expect(sender.attachment.player?.position).toEqual(nearCounter);
  });

  it('accepts the request again once the cooldown has passed', async () => {
    const { sender, send } = setup(
      'mall:001',
      nearCounter,
      Date.now() - SHOP_EXIT_COOLDOWN_MS - 50,
    );
    await send({ type: 'shop-exit', shopId: 'kinetik' });
    expect(sender.sent[0]).toMatchObject({ type: 'player-moved', playerId: 'sender' });
  });

  it('ignores shop-exit before the socket joined', async () => {
    const { sender, send } = setup('mall:001', nearCounter);
    sender.attachment.player = null;
    await send({ type: 'shop-exit', shopId: 'kinetik' });
    expect(sender.sent).toEqual([
      {
        type: 'error',
        code: 'join-required',
        message: 'Join the room before sending other messages',
      },
    ]);
  });
});
