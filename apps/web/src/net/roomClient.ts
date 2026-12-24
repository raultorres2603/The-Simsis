import {
  ACTIONS,
  DEFAULT_PLAYER_NAME,
  ROOM_LIMITS,
  findSeatAtPosition,
  houseRoomId,
  roomIdForMap,
  streetOfBuilding,
  getActionAnchor,
  getAnchoredExecution,
  getSeatPose,
  translate,
  type MapId,
  type MessageKey,
  type ShopId,
} from '@the-simsis/game-config';
import { findInteractable, getActiveInteractables } from '../game/world/activeWorld';
import type {
  ActionClientMessage,
  AvatarAppearance,
  ClientMessage,
  EmoteKind,
  HomeSaveClientMessage,
  PlayerState,
  ServerMessage,
  Vec2,
} from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { parseServerMessage } from '@the-simsis/validation';
import { getSupabaseClient, isAuthConfigured } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { handleActionError } from '../game/interactions/actionErrors';
import { receiveChatMessage } from '../game/interactions/chatReactions';
import { resetLocalActionState } from '../game/interactions/localActions';
import { confirmConsumed, finishMeal, handleConsumeError } from '../game/world/heldItem';
import { placeLocalPlayer } from '../game/world/placeLocalPlayer';
import { emitWorldEvent } from '../game/world/worldEvents';
import { refreshChangedHome } from '../home/homeApi';
import { homeSaveRejected, homeSaved, isSavingHome, resumeSave } from '../home/homeSave';
import { receivePayslip } from '../jobs/jobsApi';
import { useGameStore } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';
import { useRoomStore, type ActionSeatInput } from '../state/useRoomStore';
import { authRecoveryDecision, tokenProtocols } from './authProtocol';
import {
  beginRemoteTransition,
  cancelRemoteTransition,
  clearRemoteRuntime,
  remoteRuntime,
  removeRemoteRuntime,
  setRemoteRuntime,
  updateRemoteRuntime,
} from './runtime';

const configuredUrl = import.meta.env.VITE_GAME_SERVER_URL?.trim() ?? '';
const fallbackUrl = import.meta.env.DEV ? 'ws://localhost:8788' : '';
const GAME_SERVER_URL = (configuredUrl || fallbackUrl).trim().replace(/\/+$/, '');
const MULTIPLAYER_ENABLED =
  import.meta.env.VITE_MULTIPLAYER !== 'off' && GAME_SERVER_URL.length > 0;

const PING_INTERVAL_MS = 5000;

const JOINED_NOTICE: Readonly<Record<MapId, MessageKey>> = {
  plaza: 'chat.notice.joined',
  mall: 'chat.notice.joinedMall',
  mall1: 'chat.notice.joinedMall',
  street: 'chat.notice.joinedStreet',
  house: 'chat.notice.joinedStreet',
};

interface Identity {
  name: string;
  appearance: AvatarAppearance;
}

/** Where this connection goes: the room of the map the player is in. */
interface Destination {
  roomId: string;
  /** Named arrival point sent on join; `null` keeps the map default. */
  entry: string | null;
}

function currentDestination(): Destination {
  const { mapId, entryId } = useWorldStore.getState();
  const userId = useAuthStore.getState().userId;
  // TASK-073: a home is its owner's private room, and each pair of buildings has its own street.
  if (mapId === 'house' && userId) return { roomId: houseRoomId(userId), entry: entryId };
  const home = useGameStore.getState().home;
  const street = mapId === 'street' && home ? streetOfBuilding(home.building) : 1;
  return { roomId: roomIdForMap(mapId, street), entry: entryId };
}

export function safeDisplayName(name: string): string {
  const cleaned = name
    .trim()
    .slice(0, ROOM_LIMITS.maxNameLength)
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.length >= ROOM_LIMITS.minNameLength ? cleaned : DEFAULT_PLAYER_NAME;
}

function t(key: Parameters<typeof translate>[1], params?: Record<string, string | number>): string {
  return translate(useGameStore.getState().locale, key, params);
}

class RoomClient {
  private socket: WebSocket | null = null;
  private identity: Identity | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempts = 0;
  private joined = false;
  private manualClose = false;
  private generation = 0;
  private hadToken = false;
  private opened = false;
  private authRecoveries = 0;
  private destination: Destination = currentDestination();

  get enabled(): boolean {
    return MULTIPLAYER_ENABLED;
  }

  connect(identity: Identity): void {
    this.identity = identity;
    this.manualClose = false;
    this.destination = currentDestination();

    if (!MULTIPLAYER_ENABLED) {
      useRoomStore.getState().setStatus('offline');
      return;
    }

    void this.openSocket();
  }

  disconnect(): void {
    this.manualClose = true;
    this.joined = false;
    this.generation += 1;
    this.clearTimers();

    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) {
      socket.close(1000, 'Client closing');
    }

    resetLocalActionState();
    useRoomStore.getState().setStatus('offline');
    useRoomStore.getState().clearRoster();
    finishMeal();
    clearRemoteRuntime();
  }

  /** TASK-060: ask the server to re-read what this account wears. Carries no item ids. */
  equipmentChanged(): void {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.send({ type: 'equipment-changed' });
  }

  updateProfile(identity: Identity): void {
    this.identity = identity;
    if (!this.joined) return;

    this.send({
      type: 'profile',
      name: safeDisplayName(identity.name),
      appearance: identity.appearance,
    });
  }

  sendPosition(position: Vec2, rotation: number, moving: boolean, running?: boolean): void {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    if (this.socket.bufferedAmount > 64 * 1024) return;

    const message: ClientMessage =
      running !== undefined
        ? { type: 'move', position, rotation, moving, running }
        : { type: 'move', position, rotation, moving };
    this.send(message);
  }

  sendChat(text: string): boolean {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    this.send({ type: 'chat', text });
    return true;
  }

  sendEmote(emote: EmoteKind): boolean {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    if (this.socket.bufferedAmount > 64 * 1024) return false;
    this.send({ type: 'emote', emote });
    return true;
  }

  sendAction(action: Omit<ActionClientMessage, 'type'>): boolean {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    if (this.socket.bufferedAmount > 64 * 1024) return false;
    this.send({ type: 'action', ...action });
    return true;
  }

  sendShopExit(shopId: ShopId): boolean {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    this.send({ type: 'shop-exit', shopId });
    return true;
  }

  /** TASK-076: pay for the changes of the home editor. The answer arrives as `home-saved` or not. */
  sendHomeSave(request: Omit<HomeSaveClientMessage, 'type'>): boolean {
    if (!this.joined || !this.socket || this.socket.readyState !== WebSocket.OPEN) return false;
    this.send({ type: 'home-save', ...request });
    return true;
  }

  private async openSocket(): Promise<void> {
    if (!MULTIPLAYER_ENABLED || !this.identity) return;

    this.clearTimers();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }

    const roomStore = useRoomStore.getState();
    roomStore.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    const generation = ++this.generation;
    const token = await this.readAccessToken();
    if (generation !== this.generation || !this.identity || this.manualClose) return;
    if (!token) {
      // Never upgrade a missing session into an anonymous connection.
      this.expireSession();
      return;
    }

    const socket = new WebSocket(
      `${GAME_SERVER_URL}/rooms/${this.destination.roomId}`,
      tokenProtocols(token),
    );
    this.socket = socket;
    this.hadToken = true;
    this.opened = false;

    socket.addEventListener('open', () => {
      if (socket !== this.socket || !this.identity) return;
      this.joined = false;
      this.opened = true;
      this.authRecoveries = 0;
      this.send({
        type: 'join',
        protocolVersion: PROTOCOL_VERSION,
        name: safeDisplayName(this.identity.name),
        appearance: this.identity.appearance,
        ...(this.destination.entry ? { entry: this.destination.entry } : {}),
      });
      this.startPing();
    });

    socket.addEventListener('message', (event) => {
      if (socket !== this.socket) return;
      if (typeof event.data !== 'string') return;

      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        return;
      }

      const message = parseServerMessage(raw);
      if (message) this.handleMessage(message);
    });

    socket.addEventListener('close', (event) => {
      if (socket !== this.socket) return;
      this.socket = null;
      this.joined = false;
      this.stopPing();

      resetLocalActionState();
      useRoomStore.getState().clearRoster();
      finishMeal();
      clearRemoteRuntime();

      if (this.manualClose) {
        useRoomStore.getState().setStatus('offline');
        return;
      }

      if (!this.opened) {
        const decision = authRecoveryDecision({
          opened: false,
          hadToken: this.hadToken,
          recoveries: this.authRecoveries,
        });
        if (decision === 'refresh') {
          this.authRecoveries = 1;
          void this.refreshSessionAndReconnect();
          return;
        }
        if (decision === 'expire') {
          this.expireSession();
          return;
        }
      }

      if (event.code === 4004 || event.code === 4001) {
        useRoomStore.getState().setStatus('error');
        useRoomStore.getState().setError(event.code === 4004 ? 'room-full' : 'protocol-mismatch');
        return;
      }

      this.scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      // The close event that follows is the single source of reconnect logic.
    });
  }

  private handleMessage(message: ServerMessage): void {
    const roomStore = useRoomStore.getState();

    switch (message.type) {
      case 'welcome': {
        this.joined = true;
        this.reconnectAttempts = 0;
        roomStore.setWelcome(message.selfId, message.roomId, message.players);
        resumeSave((request) => this.sendHomeSave(request));
        // A new room does not know the meal that was going on; the need was already restored.
        finishMeal();
        clearRemoteRuntime();
        if (this.destination.entry) {
          // The server picked our spot from the named entry; adopt it.
          const self = message.players.find((player) => player.id === message.selfId);
          if (self) placeLocalPlayer(self.position, self.rotation);
        }
        for (const player of message.players) {
          if (player.id === message.selfId) continue;
          const seat = findSeatAtPosition(player.position, undefined, getActiveInteractables());
          if (seat) {
            const object = findInteractable(seat.objectId);
            const actionId =
              object?.actions.find((id) => getAnchoredExecution(id) !== null) ?? 'sit';
            roomStore.setPlayerAction(
              player.id,
              actionId,
              Date.now(),
              { ...seat, actionId },
              Date.now(),
            );
            setRemoteRuntime(player.id, {
              position: player.position,
              rotation: player.rotation,
              moving: player.moving,
              seated: true,
              actionId,
            });
          } else {
            setRemoteRuntime(player.id, {
              position: player.position,
              rotation: player.rotation,
              moving: player.moving,
            });
          }
        }
        return;
      }

      case 'player-joined': {
        roomStore.addPlayer(message.player);
        setRemoteRuntime(message.player.id, {
          position: message.player.position,
          rotation: message.player.rotation,
          moving: message.player.moving,
        });
        useGameStore
          .getState()
          .appendSystemChat(
            t(JOINED_NOTICE[useWorldStore.getState().mapId], { name: message.player.name }),
          );
        return;
      }

      case 'player-left': {
        const name = roomStore.players.find((player) => player.id === message.playerId)?.name;
        roomStore.removePlayer(message.playerId);
        removeRemoteRuntime(message.playerId);
        if (name) {
          useGameStore.getState().appendSystemChat(t('chat.notice.left', { name }));
        }
        return;
      }

      case 'player-moved': {
        if (message.playerId === roomStore.selfId) {
          // Only the server's shop-exit teleport is addressed to ourselves.
          placeLocalPlayer(message.position, message.rotation);
          emitWorldEvent({ type: 'self-teleport' });
          return;
        }
        updateRemoteRuntime(message.playerId, message.position, message.rotation, message.moving);
        return;
      }

      case 'player-equipment':
        roomStore.updatePlayerEquipment(message.playerId, message.equipment);
        return;
      case 'player-profile': {
        roomStore.updatePlayerProfile(message.playerId, message.name, message.appearance);
        return;
      }

      case 'player-emote': {
        const authorId = message.playerId;
        if (authorId !== roomStore.selfId && !roomStore.players.some((p) => p.id === authorId)) {
          return;
        }
        roomStore.setPlayerEmote(authorId, message.emote, message.at, Date.now());
        return;
      }

      case 'player-action': {
        const playerId = message.playerId;
        if (
          playerId !== roomStore.selfId &&
          !roomStore.players.some((player) => player.id === playerId)
        ) {
          return;
        }

        const seat: ActionSeatInput | null =
          message.objectId !== undefined && message.seatIndex !== undefined
            ? { objectId: message.objectId, seatIndex: message.seatIndex }
            : null;
        const execution = ACTIONS[message.actionId]?.execution;

        // Remote positional transitions derive their phase profile and anchor
        // from the shared catalog. The server sends ids only; no timing or
        // geometry crosses the wire.
        if (playerId !== roomStore.selfId) {
          const runtime = remoteRuntime.get(playerId);
          const player = roomStore.players.find((entry) => entry.id === playerId);

          if (execution?.mode === 'anchored' && seat) {
            const object = findInteractable(seat.objectId);
            const pose = object ? getSeatPose(object, seat.seatIndex, message.actionId) : null;
            const anchor = object
              ? getActionAnchor(object, seat.seatIndex, message.actionId)
              : null;
            if (pose && anchor) {
              beginRemoteTransition(
                playerId,
                {
                  actionId: message.actionId,
                  phase: 'enter',
                  startPosition: runtime?.position ?? player?.position ?? pose.position,
                  endPosition: pose.position,
                  startRotation: runtime?.rotation ?? player?.rotation ?? pose.rotation,
                  endRotation: pose.rotation,
                  clipPhase: execution.enterPhase,
                  anchor,
                },
                true,
              );
            }
          } else if (execution?.mode === 'release') {
            const previous = roomStore.latestActions[playerId];
            const anchoredActionId =
              runtime?.actionId ?? previous?.seated?.actionId ?? previous?.actionId ?? 'sit';
            const anchoredExecution = getAnchoredExecution(anchoredActionId);
            const objectId =
              seat?.objectId ?? runtime?.anchor?.objectId ?? previous?.seated?.objectId;
            const seatIndex =
              seat?.seatIndex ?? runtime?.anchor?.seatIndex ?? previous?.seated?.seatIndex;
            if (anchoredExecution && objectId !== undefined && seatIndex !== undefined) {
              const object = findInteractable(objectId);
              const pose = object ? getSeatPose(object, seatIndex, anchoredActionId) : null;
              const anchor = object ? getActionAnchor(object, seatIndex, anchoredActionId) : null;
              const leadInMs = (anchoredExecution.enterPhase.leadInSeconds ?? 0) * 1000;
              const upright =
                runtime?.transition === 'sitting-down' &&
                previous?.actionId === anchoredActionId &&
                Date.now() - previous.receivedAt < leadInMs;
              if (upright) {
                cancelRemoteTransition(playerId);
              } else if (pose && anchor) {
                beginRemoteTransition(
                  playerId,
                  {
                    actionId: anchoredActionId,
                    phase: 'exit',
                    startPosition: runtime?.position ?? pose.position,
                    endPosition: pose.approach,
                    startRotation: runtime?.rotation ?? pose.rotation,
                    endRotation: pose.approachRotation,
                    clipPhase: anchoredExecution.exitPhase,
                    anchor,
                  },
                  false,
                );
              }
            }
          }
        }

        const consumes = execution?.mode === 'overlay' && execution.consumes !== undefined;
        roomStore.setPlayerAction(
          playerId,
          message.actionId,
          message.at,
          // An eat or drink names a seat only when the diner sits at a table.
          seat ? { ...seat, actionId: consumes ? 'dine' : message.actionId } : null,
          Date.now(),
        );

        // TASK-070: the room consumed a receipt; everyone sees that item being eaten.
        const isSelf = playerId === roomStore.selfId;
        if (consumes && message.itemId) {
          const place = roomStore.startMeal(playerId, message.itemId);
          if (isSelf) confirmConsumed(message.actionId, place);
        }
        if (isSelf && execution?.mode === 'release') {
          if (roomStore.latestMeals[playerId]?.place === 'table') finishMeal();
        }
        return;
      }

      case 'chat': {
        useGameStore.getState().appendChat({
          author: message.message.author,
          text: message.message.text,
          self: message.message.playerId === roomStore.selfId,
          system: false,
        });
        receiveChatMessage(message.message.playerId, message.message.text);
        return;
      }

      case 'needs': {
        // Owner-only snapshot; the server is the single source of truth for the values.
        roomStore.setNeeds(message.needs, message.activity, message.at, Date.now());
        return;
      }

      case 'payslip': {
        void receivePayslip(message);
        return;
      }

      case 'home-layout': {
        // The room walks by another layout than the one shown: another window saved it.
        if (isSavingHome()) return;
        if (useGameStore.getState().home?.layoutRevision !== message.revision) {
          void refreshChangedHome();
        }
        return;
      }

      case 'home-saved':
        homeSaved(message);
        return;

      case 'home-save-rejected':
        homeSaveRejected(message);
        if (message.code === 'stale-layout') void refreshChangedHome();
        return;

      case 'pong': {
        const latency = Math.max(0, Math.min(Date.now() - message.timestamp, 9999));
        roomStore.setLatency(latency);
        return;
      }

      case 'error': {
        if (message.code === 'room-full') {
          roomStore.setStatus('error');
          roomStore.setError('room-full');
          useGameStore.getState().appendSystemChat(t('chat.notice.full'));
          return;
        }
        if (message.code === 'shop-too-far' || message.code === 'invalid-shop') {
          emitWorldEvent({ type: 'shop-exit-error', code: message.code });
          return;
        }
        if (message.code === 'rate-limited') {
          useGameStore.getState().showToast(t('chat.rateLimited'));
          return;
        }
        if (message.code === 'emote-rate-limited') {
          useGameStore.getState().showToast(t('emote.wave.cooldown'));
          return;
        }
        if (message.code === 'action-rate-limited') {
          handleConsumeError(message.code);
          // Also tells a waiting shop exit that the server refused it (shared cooldown).
          emitWorldEvent({ type: 'shop-exit-error', code: 'action-rate-limited' });
          useGameStore.getState().showToast(t('action.rateLimited'));
          return;
        }
        if (handleConsumeError(message.code)) return;
        if (
          message.code === 'invalid-action' ||
          message.code === 'invalid-object' ||
          message.code === 'seat-occupied' ||
          message.code === 'already-seated' ||
          message.code === 'not-seated' ||
          message.code === 'too-far'
        ) {
          handleActionError(message.code, () => {
            this.send({ type: 'action', actionId: 'stand' });
          });
          return;
        }
        return;
      }
    }
  }

  private async readAccessToken(): Promise<string | null> {
    if (!isAuthConfigured()) return null;
    try {
      const { data } = await getSupabaseClient().auth.getSession();
      return data.session?.access_token ?? null;
    } catch {
      return null;
    }
  }

  private async refreshSessionAndReconnect(): Promise<void> {
    let refreshed = false;
    try {
      if (isAuthConfigured()) {
        const { data, error } = await getSupabaseClient().auth.refreshSession();
        refreshed = !error && Boolean(data.session?.access_token);
      }
    } catch {
      refreshed = false;
    }
    if (!this.identity || this.manualClose) return;

    if (!refreshed) {
      this.expireSession();
      return;
    }

    this.authRecoveries = 1;
    void this.openSocket();
  }

  /**
   * Ends the session locally and returns to the login gate. There is no
   * anonymous reconnect: the store subscription disconnects the socket and the
   * gate renders the login panel with the session-expired notice.
   */
  private expireSession(): void {
    this.authRecoveries = 0;
    useAuthStore.getState().setSignedOut({ notice: 'account.error.sessionExpired' });
    this.disconnect();
  }

  // A sign-in changes the identity offered on the socket. Reconnect once so the
  // room reflects the new account. Signing out closes the socket and leaves the
  // gate to show the login screen.
  handleAuthChange(): void {
    if (useAuthStore.getState().status !== 'signed-in') {
      this.disconnect();
      return;
    }
    if (!this.identity) return;
    this.manualClose = false;
    this.authRecoveries = 0;
    this.clearTimers();
    const socket = this.socket;
    this.socket = null;
    this.joined = false;
    if (socket && socket.readyState < WebSocket.CLOSING) {
      socket.close(1000, 'Auth changed');
    }
    void this.openSocket();
  }

  private scheduleReconnect(): void {
    this.stopPing();
    this.reconnectAttempts += 1;
    useRoomStore.getState().setStatus('reconnecting');

    const delay = Math.min(1000 * 2 ** (this.reconnectAttempts - 1), 8000);
    this.reconnectTimer = window.setTimeout(() => {
      this.openSocket();
    }, delay);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = window.setInterval(() => {
      if (this.joined) this.send({ type: 'ping', timestamp: Date.now() });
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.stopPing();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private send(message: ClientMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify(message));
  }
}

export const roomClient = new RoomClient();

useAuthStore.subscribe((state, previous) => {
  if (state.status === previous.status) return;
  if (state.status === 'signed-in' || state.status === 'signed-out') {
    roomClient.handleAuthChange();
  }
});

export function playersForRender(players: PlayerState[], selfId: string | null): PlayerState[] {
  return players.filter((player) => player.id !== selfId);
}
