import {
  ACTIONS,
  findSeatAtPosition,
  getAnchoredExecution,
  translate,
  type MapId,
  type MessageKey,
} from '@the-simsis/game-config';
import type {
  ActionId,
  HomeAssemblyCallClientMessage,
  HomeCookStartClientMessage,
  HomeSaveClientMessage,
  PlayerState,
  ServerMessage,
} from '@the-simsis/game-types';
import { handleActionError } from '../game/interactions/actionErrors';
import { receiveChatMessage } from '../game/interactions/chatReactions';
import { findInteractable, getActiveInteractables } from '../game/world/activeWorld';
import { bathroomNews, bathroomRefused, playerLeftBathroom } from '../game/world/bathroom';
import { bedNews, playerLeftBed } from '../game/world/bed';
import { confirmConsumed, finishMeal, handleConsumeError } from '../game/world/heldItem';
import { kitchenNews, kitchenRefused, servingArrived } from '../game/world/homeActivity';
import { placeLocalPlayer } from '../game/world/placeLocalPlayer';
import { assemblyNews, assemblyRefused } from '../game/world/assembleFurniture';
import { deliveryRefused, deliveryStarted } from '../game/world/receiveDelivery';
import { emitWorldEvent } from '../game/world/worldEvents';
import { refreshChangedHome } from '../home/homeApi';
import {
  assemblyCallAnswered,
  assemblyCallRejected,
  resumeAssemblyCall,
} from '../home/homeAssembly';
import { resumeCookOrder } from '../home/homeKitchen';
import { homeSaveRejected, homeSaved, isSavingHome, resumeSave } from '../home/homeSave';
import { receivePayslip } from '../jobs/jobsApi';
import { useGameStore } from '../state/useGameStore';
import { useRoomStore, type ActionSeatInput } from '../state/useRoomStore';
import { useWorldStore } from '../state/useWorldStore';
import { sitDownRemote, standUpRemote } from './remoteActions';
import {
  clearRemoteRuntime,
  removeRemoteRuntime,
  setRemoteRuntime,
  updateRemoteRuntime,
} from './runtime';

/** What each message of the server does to the game. The connection itself is in `roomClient.ts`. */

/** What a message may need from the connection it came through. */
export interface RoomConnection {
  /** Named arrival point this connection asked for; null keeps the default of the map. */
  readonly entry: string | null;
  /** The room has let the player in. */
  joined(): void;
  sendStand(): void;
  sendHomeSave(request: Omit<HomeSaveClientMessage, 'type'>): boolean;
  sendAssemblyCall(request: Omit<HomeAssemblyCallClientMessage, 'type'>): boolean;
  sendCookStart(order: Omit<HomeCookStartClientMessage, 'type'>): boolean;
}

type MessageOf<T extends ServerMessage['type']> = Extract<ServerMessage, { type: T }>;
type Handlers = {
  readonly [T in ServerMessage['type']]: (
    message: MessageOf<T>,
    connection: RoomConnection,
  ) => void;
};

const JOINED_NOTICE: Readonly<Record<MapId, MessageKey>> = {
  plaza: 'chat.notice.joined',
  mall: 'chat.notice.joinedMall',
  mall1: 'chat.notice.joinedMall',
  street: 'chat.notice.joinedStreet',
  house: 'chat.notice.joinedStreet',
};

function t(key: MessageKey, params?: Record<string, string | number>): string {
  return translate(useGameStore.getState().locale, key, params);
}

const toast = (key: MessageKey): void => useGameStore.getState().showToast(t(key));

const isInRoom = (playerId: string): boolean => {
  const { selfId, players } = useRoomStore.getState();
  return playerId === selfId || players.some((player) => player.id === playerId);
};

/** Somebody who was here before: the welcome only says where they are, and a seat may be there. */
function showPlayer({ id, position, rotation, moving }: PlayerState): void {
  const seat = findSeatAtPosition(position, undefined, getActiveInteractables());
  if (!seat) {
    setRemoteRuntime(id, { position, rotation, moving });
    return;
  }
  const object = findInteractable(seat.objectId);
  const actionId = object?.actions.find((action) => getAnchoredExecution(action) !== null) ?? 'sit';
  const now = Date.now();
  useRoomStore.getState().setPlayerAction(id, actionId, now, { ...seat, actionId }, now);
  setRemoteRuntime(id, { position, rotation, moving, seated: true, actionId });
}

function onWelcome(message: MessageOf<'welcome'>, connection: RoomConnection): void {
  const { selfId, roomId, players } = message;
  connection.joined();
  useRoomStore.getState().setWelcome(selfId, roomId, players);
  resumeSave((request) => connection.sendHomeSave(request));
  resumeAssemblyCall((request) => connection.sendAssemblyCall(request));
  resumeCookOrder((order) => connection.sendCookStart(order));
  // A new room does not know the meal that was going on; the need was already restored.
  finishMeal();
  clearRemoteRuntime();
  if (connection.entry) {
    // The server picked our spot from the named entry; adopt it.
    const self = players.find((player) => player.id === selfId);
    if (self) placeLocalPlayer(self.position, self.rotation);
  }
  for (const player of players) if (player.id !== selfId) showPlayer(player);
}

function onPlayerJoined({ player }: MessageOf<'player-joined'>): void {
  const { id, name, position, rotation, moving } = player;
  useRoomStore.getState().addPlayer(player);
  setRemoteRuntime(id, { position, rotation, moving });
  const notice = JOINED_NOTICE[useWorldStore.getState().mapId];
  useGameStore.getState().appendSystemChat(t(notice, { name }));
}

function onPlayerLeft({ playerId }: MessageOf<'player-left'>): void {
  const roomStore = useRoomStore.getState();
  const name = roomStore.players.find((player) => player.id === playerId)?.name;
  roomStore.removePlayer(playerId);
  removeRemoteRuntime(playerId);
  playerLeftBathroom(playerId);
  playerLeftBed(playerId);
  if (name) useGameStore.getState().appendSystemChat(t('chat.notice.left', { name }));
}

function onPlayerMoved(message: MessageOf<'player-moved'>): void {
  const { playerId, position, rotation, moving } = message;
  if (playerId !== useRoomStore.getState().selfId) {
    updateRemoteRuntime(playerId, position, rotation, moving);
    return;
  }
  // Only a teleport of the server is addressed to ourselves.
  placeLocalPlayer(position, rotation);
  emitWorldEvent({ type: 'self-teleport' });
}

/** TASK-070: the room consumed a receipt; everyone sees that item being eaten. */
function showMeal(playerId: string, actionId: ActionId, itemId: string): void {
  const roomStore = useRoomStore.getState();
  const place = roomStore.startMeal(playerId, itemId);
  if (playerId === roomStore.selfId) confirmConsumed(actionId, place);
}

function moveRemoteBody(playerId: string, actionId: ActionId, seat: ActionSeatInput | null): void {
  const execution = ACTIONS[actionId]?.execution;
  if (execution?.mode === 'anchored' && seat) sitDownRemote(playerId, actionId, seat, execution);
  if (execution?.mode === 'release') standUpRemote(playerId, seat);
}

function onPlayerAction(message: MessageOf<'player-action'>): void {
  const { playerId, actionId, objectId, seatIndex, itemId, at } = message;
  if (!isInRoom(playerId)) return;
  const { selfId, setPlayerAction, latestMeals } = useRoomStore.getState();
  const isSelf = playerId === selfId;
  const seat = objectId !== undefined && seatIndex !== undefined ? { objectId, seatIndex } : null;
  const execution = ACTIONS[actionId]?.execution;
  const releases = execution?.mode === 'release';
  const consumes = execution?.mode === 'overlay' && execution.consumes !== undefined;

  if (!isSelf) moveRemoteBody(playerId, actionId, seat);
  // An eat or drink names a seat only when the diner sits at a table.
  const seated = seat ? { ...seat, actionId: consumes ? ('dine' as const) : actionId } : null;
  setPlayerAction(playerId, actionId, at, seated, Date.now());

  if (consumes && itemId) showMeal(playerId, actionId, itemId);
  if (isSelf && releases && latestMeals[playerId]?.place === 'table') finishMeal();
}

const SEAT_ERRORS: ReadonlySet<string> = new Set([
  'invalid-action',
  'invalid-object',
  'seat-occupied',
  'already-seated',
  'not-seated',
  'too-far',
]);

function onError({ code }: MessageOf<'error'>, connection: RoomConnection): void {
  switch (code) {
    case 'room-full':
      useRoomStore.getState().setStatus('error');
      useRoomStore.getState().setError(code);
      useGameStore.getState().appendSystemChat(t('chat.notice.full'));
      return;
    case 'shop-too-far':
    case 'invalid-shop':
      emitWorldEvent({ type: 'shop-exit-error', code });
      return;
    case 'delivery-refused':
      deliveryRefused();
      return;
    case 'assembly-refused':
      assemblyRefused();
      return;
    case 'rate-limited':
      toast('chat.rateLimited');
      return;
    case 'emote-rate-limited':
      toast('emote.wave.cooldown');
      return;
    case 'action-rate-limited':
      handleConsumeError(code);
      // Also tells a waiting shop exit that the server refused it (shared cooldown).
      emitWorldEvent({ type: 'shop-exit-error', code });
      toast('action.rateLimited');
      return;
  }
  if (bathroomRefused(code) || handleConsumeError(code)) return;
  if (SEAT_ERRORS.has(code)) handleActionError(code, () => connection.sendStand());
}

const HANDLERS: Handlers = {
  welcome: onWelcome,
  'player-joined': onPlayerJoined,
  'player-left': onPlayerLeft,
  'player-moved': onPlayerMoved,
  'player-action': onPlayerAction,
  'player-equipment': ({ playerId, equipment }) =>
    useRoomStore.getState().updatePlayerEquipment(playerId, equipment),
  'player-profile': ({ playerId, name, appearance }) =>
    useRoomStore.getState().updatePlayerProfile(playerId, name, appearance),
  'player-emote': ({ playerId, emote, at }) => {
    if (isInRoom(playerId)) useRoomStore.getState().setPlayerEmote(playerId, emote, at, Date.now());
  },
  chat: ({ message: { playerId, author, text } }) => {
    const self = playerId === useRoomStore.getState().selfId;
    useGameStore.getState().appendChat({ author, text, self, system: false });
    receiveChatMessage(playerId, text);
  },
  // Owner-only snapshot; the server is the single source of truth for the values.
  needs: ({ needs, activity, at }) =>
    useRoomStore.getState().setNeeds(needs, activity, at, Date.now()),
  payslip: (message) => void receivePayslip(message),
  // The room walks by another layout than the one shown: another window saved it.
  'home-layout': ({ revision }) => {
    if (isSavingHome() || useGameStore.getState().home?.layoutRevision === revision) return;
    void refreshChangedHome();
  },
  'home-saved': (message) => {
    homeSaved(message);
    if (assemblyCallAnswered(message.requestId)) toast('assembly.called');
  },
  'home-assembly': assemblyNews,
  bathroom: bathroomNews,
  bed: bedNews,
  'home-kitchen': kitchenNews,
  'home-serving': servingArrived,
  'home-kitchen-rejected': kitchenRefused,
  'home-delivery': ({ delivery }) => deliveryStarted(delivery),
  'home-save-rejected': (message) => {
    homeSaveRejected(message);
    assemblyCallRejected(message);
    if (message.code === 'stale-layout') void refreshChangedHome();
  },
  pong: ({ timestamp }) =>
    useRoomStore.getState().setLatency(Math.max(0, Math.min(Date.now() - timestamp, 9999))),
  error: onError,
};

export function handleServerMessage(message: ServerMessage, connection: RoomConnection): void {
  // The key and the message have the same type, which TypeScript cannot follow through a lookup.
  const handler = HANDLERS[message.type] as (
    message: ServerMessage,
    connection: RoomConnection,
  ) => void;
  handler(message, connection);
}
