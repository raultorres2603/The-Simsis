import { WORK_CHECK_INTERVAL_MS } from '@the-simsis/game-config';
import { PROTOCOL_VERSION, type ServerMessage } from '@the-simsis/game-types';
import { parseServerMessage } from '@the-simsis/validation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Payslip, WorkStore } from '../work/workStore';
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
  payslips() {
    return this.sent.filter((message) => message.type === 'payslip');
  }
}

const UID = '00000000-0000-4000-8000-000000000a71';
const T0 = Date.UTC(2026, 11, 20, 12, 0, 0);
const PAYSLIP: Payslip = {
  careerId: 'retail',
  level: 1,
  netCoins: 145_000,
  rentCoins: 89_000,
  coinsAfter: 256_000,
};

function setup(authUid: string | undefined = UID) {
  const sender = new FakeSocket(createSocketAttachment('plaza:001', 'sender', authUid));
  const other = new FakeSocket(createSocketAttachment('plaza:001', 'other', 'someone-else'));
  const room = new PlazaRoom({ getWebSockets: () => [sender, other] } as never, {} as never);
  const settle = vi.fn<WorkStore['settle']>(async () => null);
  Object.assign(room, { workStoreCache: { settle }, needsStoreCache: null });
  const send = (socket: FakeSocket, message: object) =>
    room.webSocketMessage(socket as unknown as WebSocket, JSON.stringify(message));
  const join = (socket = sender) =>
    send(socket, {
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
  const ping = () => send(sender, { type: 'ping', timestamp: Date.now() });
  return { room, sender, other, settle, join, ping };
}

describe('PlazaRoom work (TASK-071)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  it('settles the verified account on join and sends the payslip to that socket only', async () => {
    const { sender, other, settle, join } = setup();
    await join(other);
    settle.mockClear();
    settle.mockResolvedValueOnce(PAYSLIP);
    await join();
    expect(settle.mock.calls).toEqual([[UID]]);
    expect(sender.payslips()).toEqual([{ type: 'payslip', ...PAYSLIP }]);
    expect(parseServerMessage(sender.payslips()[0])).toEqual({ type: 'payslip', ...PAYSLIP });
    expect(other.payslips()).toEqual([]);
  });

  it('sends nothing when there is nothing to pay', async () => {
    const { sender, join } = setup();
    await join();
    expect(sender.payslips()).toEqual([]);
  });

  it('keeps counting work while connected, once per interval', async () => {
    const { settle, join, ping } = setup();
    await join();
    vi.setSystemTime(T0 + WORK_CHECK_INTERVAL_MS - 1);
    await ping();
    expect(settle).toHaveBeenCalledTimes(1);
    vi.setSystemTime(T0 + WORK_CHECK_INTERVAL_MS);
    await ping();
    await ping();
    expect(settle).toHaveBeenCalledTimes(2);
  });

  it('does not report the close, which can come long after the player left', async () => {
    const { room, sender, settle, join } = setup();
    await join();
    await room.webSocketClose(sender as unknown as WebSocket, 1000, '', true);
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it('never settles a socket without a verified account', async () => {
    const { sender, settle, join, ping } = setup('');
    await join();
    vi.setSystemTime(T0 + WORK_CHECK_INTERVAL_MS * 2);
    await ping();
    expect(settle).not.toHaveBeenCalled();
    expect(sender.payslips()).toEqual([]);
  });
});
