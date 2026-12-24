import { STARTER_HOME, translate } from '@the-simsis/game-config';
import type { PlayerState, ServerMessage } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));
const refreshChangedHome = vi.fn(async () => undefined);
vi.mock('../home/homeApi', async (original) => ({
  ...(await original<object>()),
  refreshChangedHome,
}));

const { roomClient } = await import('./roomClient');
const { remoteRuntime } = await import('./runtime');
const { useGameStore } = await import('../state/useGameStore');
const { useRoomStore } = await import('../state/useRoomStore');
const { useWorldStore } = await import('../state/useWorldStore');
const { localPlayerRuntime } = await import('../game/systems/localPlayer');
const { onWorldEvent } = await import('../game/world/worldEvents');

/** What the server says, through the handler that every validated message goes through. */
const receive = (message: ServerMessage): void =>
  (roomClient as unknown as { handleMessage(message: ServerMessage): void }).handleMessage(message);
const refuse = (code: string) => receive({ type: 'error', code, message: '' });

const player = (id: string, x = 0): PlayerState => ({
  id,
  name: `Name ${id}`,
  appearance: {} as never,
  position: { x, z: 0 },
  rotation: 0,
  moving: false,
});
const room = () => useRoomStore.getState();
const lastChat = () => useGameStore.getState().chatMessages.at(-1);
const toast = () => useGameStore.getState().toast;
const text = (key: Parameters<typeof translate>[1], params?: Record<string, string>) =>
  translate(useGameStore.getState().locale, key, params);

const sent: unknown[] = [];
const events: unknown[] = [];
let stopEvents = (): void => undefined;

beforeEach(() => {
  sent.length = 0;
  events.length = 0;
  stopEvents = onWorldEvent((event) => events.push(event));
  vi.stubGlobal('window', { setTimeout, clearTimeout });
  vi.stubGlobal('WebSocket', { OPEN: 1 });
  useWorldStore.setState({ mapId: 'mall', heldItem: null });
  useGameStore.setState({ toast: null, home: null });
  Object.assign(roomClient, {
    destination: { roomId: 'mall:001', entry: null },
    socket: { readyState: 1, send: (data: string) => sent.push(JSON.parse(data)) },
  });
  receive({
    type: 'welcome',
    selfId: 'me',
    roomId: 'mall:001',
    players: [player('me'), player('other', 3)],
  });
});

afterEach(() => {
  stopEvents();
  Object.assign(roomClient, { socket: null });
  vi.unstubAllGlobals();
});

describe('who is in the room', () => {
  it('adopts the place the server picks only when it was asked for one', () => {
    localPlayerRuntime.position = { x: 9, z: 9 };
    receive({ type: 'welcome', selfId: 'me', roomId: 'mall:001', players: [player('me', 5)] });
    expect(localPlayerRuntime.position).toEqual({ x: 9, z: 9 });
    Object.assign(roomClient, { destination: { roomId: 'mall:001', entry: 'door' } });
    receive({ type: 'welcome', selfId: 'me', roomId: 'mall:001', players: [player('me', 5)] });
    expect(localPlayerRuntime.position).toEqual({ x: 5, z: 0 });
  });

  it('says who comes and goes', () => {
    receive({ type: 'player-joined', player: player('new', 7) });
    expect(room().players.map(({ id }) => id)).toContain('new');
    expect(remoteRuntime.get('new')?.position).toEqual({ x: 7, z: 0 });
    expect(lastChat()).toMatchObject({
      system: true,
      text: text('chat.notice.joinedMall', { name: 'Name new' }),
    });
    receive({ type: 'player-left', playerId: 'new' });
    expect(room().players.map(({ id }) => id)).not.toContain('new');
    expect(remoteRuntime.has('new')).toBe(false);
    expect(lastChat()?.text).toBe(text('chat.notice.left', { name: 'Name new' }));
  });

  it('moves others, and the player only when the server teleports them', () => {
    const move = { type: 'player-moved', position: { x: 4, z: 1 }, rotation: 1, moving: true };
    receive({ ...move, playerId: 'other' } as ServerMessage);
    expect(remoteRuntime.get('other')).toMatchObject({ position: { x: 4, z: 1 }, moving: true });
    expect(events).toEqual([]);
    receive({ ...move, playerId: 'me' } as ServerMessage);
    expect(localPlayerRuntime.position).toEqual({ x: 4, z: 1 });
    expect(events).toEqual([{ type: 'self-teleport' }]);
  });

  it('ignores a wave or an action of somebody who is not there', () => {
    receive({ type: 'player-emote', playerId: 'ghost', emote: 'wave', at: 1 });
    receive({ type: 'player-action', playerId: 'ghost', actionId: 'cheer', at: 1 });
    expect(room().latestEmotes.ghost).toBeUndefined();
    expect(room().latestActions.ghost).toBeUndefined();
    receive({ type: 'player-emote', playerId: 'other', emote: 'wave', at: 1 });
    expect(room().latestEmotes.other).toBeDefined();
  });

  it('marks the own lines of the chat', () => {
    const line = { id: '1', author: 'A', text: 'hola', sentAt: 1 };
    receive({ type: 'chat', message: { ...line, playerId: 'me' } });
    expect(lastChat()).toMatchObject({ text: 'hola', self: true, system: false });
    receive({ type: 'chat', message: { ...line, playerId: 'other' } });
    expect(lastChat()).toMatchObject({ self: false });
  });
});

describe('what the server refuses', () => {
  it('stops at a full room', () => {
    refuse('room-full');
    expect(room()).toMatchObject({ status: 'error', lastError: 'room-full' });
    expect(lastChat()?.text).toBe(text('chat.notice.full'));
  });

  it('tells the shop, or says to wait', () => {
    refuse('shop-too-far');
    expect(events).toEqual([{ type: 'shop-exit-error', code: 'shop-too-far' }]);
    refuse('rate-limited');
    expect(toast()).toBe(text('chat.rateLimited'));
    refuse('emote-rate-limited');
    expect(toast()).toBe(text('emote.wave.cooldown'));
    refuse('action-rate-limited');
    expect(toast()).toBe(text('action.rateLimited'));
    expect(events.at(-1)).toEqual({ type: 'shop-exit-error', code: 'action-rate-limited' });
  });

  it('leaves a seat the server still holds', () => {
    localPlayerRuntime.transition = 'sitting-down';
    refuse('already-seated');
    expect(sent).toEqual([{ type: 'action', actionId: 'stand' }]);
    expect(toast()).toBe(text('action.failed'));
    localPlayerRuntime.transition = null;
  });

  it('says nothing about a code it does not know', () => {
    refuse('something-new');
    expect(toast()).toBeNull();
    expect(sent).toEqual([]);
  });
});

describe('the rest', () => {
  it('measures the latency within limits', () => {
    receive({ type: 'pong', timestamp: Date.now() - 50_000 });
    expect(room().latencyMs).toBe(9999);
    receive({ type: 'pong', timestamp: Date.now() + 1000 });
    expect(room().latencyMs).toBe(0);
  });

  it('reads the home again when another window has saved it', () => {
    useGameStore.setState({ home: { ...STARTER_HOME, layoutRevision: 3 } as never });
    receive({ type: 'home-layout', revision: 3 });
    expect(refreshChangedHome).not.toHaveBeenCalled();
    receive({ type: 'home-layout', revision: 4 });
    expect(refreshChangedHome).toHaveBeenCalledTimes(1);
  });
});
