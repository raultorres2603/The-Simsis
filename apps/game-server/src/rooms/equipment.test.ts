import { EMPTY_EQUIPMENT, type Equipment } from '@the-simsis/game-config';
import type { PlayerState, ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EquipmentStore } from '../equipment/equipmentStore';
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

const UID = '00000000-0000-4000-8000-000000000a01';
const appearance = {
  characterModel: 'remy' as const,
  skinTone: 2,
  hairStyle: 1,
  hairColor: 1,
  topColor: 1,
  bottomColor: 0,
  shoeColor: 0,
};

const wearing = (patch: Partial<Equipment>): Equipment => ({ ...EMPTY_EQUIPMENT, ...patch });

function updates(socket: FakeSocket) {
  return socket.sent.filter((message) => message.type === 'player-equipment');
}

function setup(options: { authUid?: string | null; hasStore?: boolean } = {}) {
  const uid = options.authUid === null ? undefined : UID;
  const sender = new FakeSocket(createSocketAttachment('plaza:001', 'sender', uid));
  const other = new FakeSocket(createSocketAttachment('plaza:001', 'other'));
  const player: PlayerState = {
    id: 'other',
    name: 'Ola',
    appearance,
    position: { x: 3, z: 3 },
    rotation: 0,
    moving: false,
  };
  other.attachment.player = player;
  const sockets = [sender, other];
  const room = new PlazaRoom({ getWebSockets: () => sockets } as never, {} as never);
  const stored = { value: wearing({ top: 'top.ateliernorte.linen-shirt' }) as Equipment | null };
  const load = vi.fn<EquipmentStore['load']>(async () => stored.value);
  (room as unknown as { equipmentStoreCache: EquipmentStore | null }).equipmentStoreCache =
    options.hasStore === false ? null : { load };
  const send = (socket: FakeSocket, message: object) =>
    room.webSocketMessage(socket as unknown as WebSocket, JSON.stringify(message));
  const join = () =>
    send(sender, { type: 'join', protocolVersion: PROTOCOL_VERSION, name: 'Ana', appearance });
  const changed = (extra: object = {}) => send(sender, { type: 'equipment-changed', ...extra });
  return { room, sender, other, sockets, stored, load, send, join, changed };
}

const T0 = Date.UTC(2026, 11, 17, 12, 0, 0);

describe('PlazaRoom equipment (TASK-060)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the stored outfit to the room on join and keeps it for later joiners', async () => {
    const { sender, other, join, load } = setup();
    await join();
    expect(load).toHaveBeenCalledWith(UID);
    expect(updates(other)).toEqual([
      {
        type: 'player-equipment',
        playerId: 'sender',
        equipment: wearing({ top: 'top.ateliernorte.linen-shirt' }),
      },
    ]);
    expect(sender.attachment.player?.equipment).toEqual(
      wearing({ top: 'top.ateliernorte.linen-shirt' }),
    );
  });

  it('re-reads the database on equipment-changed and broadcasts only real changes', async () => {
    const { other, stored, join, changed, load } = setup();
    await join();
    await changed();
    expect(load).toHaveBeenCalledTimes(2);
    expect(updates(other)).toHaveLength(1);
    const updatedEquipment = wearing({
      neck: 'neck.stridelab.white-snood',
      ears: 'ears.olastreet.small-hoops',
      hands: 'hands.kinetik.wristbands',
    });
    stored.value = updatedEquipment;
    await changed();
    expect(updates(other)).toHaveLength(2);
    expect(updates(other)[1]).toMatchObject({
      equipment: updatedEquipment,
    });
  });

  it('never takes item ids from the browser', async () => {
    const { other, sender, join, changed, load } = setup();
    await join();
    await changed({ equipment: wearing({ head: 'head.olastreet.bucket-hat' }) });
    expect(load).toHaveBeenCalledTimes(1);
    expect(updates(other)).toHaveLength(1);
    expect(sender.attachment.player?.equipment).toEqual(
      wearing({ top: 'top.ateliernorte.linen-shirt' }),
    );
  });

  it('rate limits refreshes to a burst of five, refilling one per second', async () => {
    const { join, changed, load } = setup();
    await join();
    for (let i = 0; i < 8; i += 1) await changed();
    expect(load).toHaveBeenCalledTimes(1 + 5);
    vi.setSystemTime(T0 + 1000);
    await changed();
    await changed();
    expect(load).toHaveBeenCalledTimes(1 + 6);
  });

  it('keeps the shown outfit when the read fails', async () => {
    const { other, sender, stored, join, changed } = setup();
    await join();
    stored.value = null;
    await changed();
    expect(updates(other)).toHaveLength(1);
    expect(sender.attachment.player?.equipment).toEqual(
      wearing({ top: 'top.ateliernorte.linen-shirt' }),
    );
  });

  it('drops a slow older read that a newer one superseded', async () => {
    const { other, sender, join, changed, load } = setup();
    await join();
    let release!: (value: Equipment) => void;
    load.mockImplementationOnce(() => new Promise<Equipment>((resolve) => (release = resolve)));
    const slow = changed();
    load.mockImplementationOnce(async () => wearing({ head: 'head.olastreet.bucket-hat' }));
    await changed();
    release(wearing({ head: 'head.kinetik.sport-cap' }));
    await slow;
    expect(sender.attachment.player?.equipment).toEqual(
      wearing({ head: 'head.olastreet.bucket-hat' }),
    );
    expect(updates(other)).toHaveLength(2);
  });

  it('keeps a slower older read when the newer one fails', async () => {
    const { sender, join, changed, load } = setup();
    await join();
    let release!: (value: Equipment) => void;
    load.mockImplementationOnce(() => new Promise<Equipment>((resolve) => (release = resolve)));
    const slow = changed();
    load.mockImplementationOnce(async () => null);
    await changed();
    release(wearing({ head: 'head.kinetik.sport-cap' }));
    await slow;
    expect(sender.attachment.player?.equipment).toEqual(
      wearing({ head: 'head.kinetik.sport-cap' }),
    );
  });

  it('updates every socket of the same account', async () => {
    const { sockets, stored, join, changed } = setup();
    const second = new FakeSocket(createSocketAttachment('plaza:001', 'second', UID));
    second.attachment.player = {
      id: 'second',
      name: 'Ana',
      appearance,
      position: { x: 5, z: 5 },
      rotation: 0,
      moving: false,
    };
    sockets.push(second);
    await join();
    stored.value = wearing({ shoes: 'shoes.stridelab.neon-kicks' });
    await changed();
    expect(second.attachment.player?.equipment).toEqual(
      wearing({ shoes: 'shoes.stridelab.neon-kicks' }),
    );
  });

  it('ignores guests and works without a service key', async () => {
    const guest = setup({ authUid: null });
    await guest.join();
    await guest.changed();
    expect(guest.load).not.toHaveBeenCalled();
    expect(updates(guest.other)).toEqual([]);

    const keyless = setup({ hasStore: false });
    await keyless.join();
    await keyless.changed();
    expect(updates(keyless.other)).toEqual([]);
    expect(keyless.sender.sent.some((message) => message.type === 'welcome')).toBe(true);
  });
});
