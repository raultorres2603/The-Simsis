import {
  DEFAULT_PLAYER_NAME,
  ROOM_LIMITS,
  houseRoomId,
  roomIdForMap,
  streetOfBuilding,
  type ShopId,
} from '@the-simsis/game-config';
import type {
  ActionClientMessage,
  BathroomClientMessage,
  AvatarAppearance,
  ClientMessage,
  EmoteKind,
  HomeAssemblyCallClientMessage,
  HomeAssemblyClientMessage,
  HomeCookClientMessage,
  HomeCookStartClientMessage,
  HomeFoodClientMessage,
  HomeSaveClientMessage,
  PlateWash,
  ServerMessage,
  Vec2,
} from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { parseServerMessage } from '@the-simsis/validation';
import { getSupabaseClient, isAuthConfigured } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { resetLocalActionState } from '../game/interactions/localActions';
import { finishMeal } from '../game/world/heldItem';
import { useGameStore } from '../state/useGameStore';
import { useRoomStore } from '../state/useRoomStore';
import { useWorldStore } from '../state/useWorldStore';
import { authRecoveryDecision, tokenProtocols } from './authProtocol';
import { clearRemoteRuntime } from './runtime';
import { handleServerMessage } from './serverMessages';

const configuredUrl = import.meta.env.VITE_GAME_SERVER_URL?.trim() ?? '';
const fallbackUrl = import.meta.env.DEV ? 'ws://localhost:8788' : '';
const GAME_SERVER_URL = (configuredUrl || fallbackUrl).trim().replace(/\/+$/, '');
const MULTIPLAYER_ENABLED =
  import.meta.env.VITE_MULTIPLAYER !== 'off' && GAME_SERVER_URL.length > 0;

const PING_INTERVAL_MS = 5000;
const MAX_BUFFERED_BYTES = 64 * 1024;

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
    this.sendJoined({ type: 'equipment-changed' });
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
    if (this.congested) return;
    this.sendJoined({
      type: 'move',
      position,
      rotation,
      moving,
      ...(running !== undefined ? { running } : {}),
    });
  }

  sendChat(text: string): boolean {
    return this.sendJoined({ type: 'chat', text });
  }

  sendEmote(emote: EmoteKind): boolean {
    return !this.congested && this.sendJoined({ type: 'emote', emote });
  }

  sendAction(action: Omit<ActionClientMessage, 'type'>): boolean {
    return !this.congested && this.sendJoined({ type: 'action', ...action });
  }

  sendShopExit(shopId: ShopId): boolean {
    return this.sendJoined({ type: 'shop-exit', shopId });
  }

  /** TASK-076: pay for the changes of the home editor. The answer arrives as `home-saved` or not. */
  sendHomeSave(request: Omit<HomeSaveClientMessage, 'type'>): boolean {
    return this.sendJoined({ type: 'home-save', ...request });
  }

  /** TASK-082: open the door to the workers. The answer arrives as `home-delivery` or an error. */
  sendDeliveryOpen(): boolean {
    return this.sendJoined({ type: 'home-delivery-open' });
  }

  /** TASK-084: begin with a box, or stop. The answer arrives as `home-assembly` or an error. */
  sendAssembly(action: HomeAssemblyClientMessage['action'], itemId: string): boolean {
    return this.sendJoined({ type: 'home-assembly', action, itemId });
  }

  /** TASK-084: pay workers to finish a box. The answer arrives as `home-saved` or not. */
  sendAssemblyCall(request: Omit<HomeAssemblyCallClientMessage, 'type'>): boolean {
    return this.sendJoined({ type: 'home-assembly-call', ...request });
  }

  /** TASK-087: pay for a recipe. The answer arrives as `home-kitchen`, with the balance, or not. */
  sendCookStart(order: Omit<HomeCookStartClientMessage, 'type'>): boolean {
    return this.sendJoined({ type: 'home-cook-start', ...order });
  }

  /** TASK-087: go on with the dish that is paid, stop or throw it away. */
  sendCook(action: HomeCookClientMessage['action']): boolean {
    return this.sendJoined({ type: 'home-cook', action });
  }

  /** TASK-087: a serving of a dish, the fridge or the bin. */
  sendFood(action: HomeFoodClientMessage['action'], dishId: string): boolean {
    return this.sendJoined({ type: 'home-food', action, dishId });
  }

  /** TASK-091: use the toilet, the shower or the bathtub. The answer arrives as `bathroom` or an error. */
  sendBathroom(message: BathroomClientMessage): boolean {
    return this.sendJoined(message);
  }

  /** TASK-087: a plate has been washed. */
  sendPlate(plateId: string, how: PlateWash): boolean {
    return this.sendJoined({ type: 'home-plate', plateId, how });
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
    handleServerMessage(message, {
      entry: this.destination.entry,
      joined: () => {
        this.joined = true;
        this.reconnectAttempts = 0;
      },
      sendStand: () => this.send({ type: 'action', actionId: 'stand' }),
      sendHomeSave: (request) => this.sendHomeSave(request),
      sendAssemblyCall: (request) => this.sendAssemblyCall(request),
      sendCookStart: (order) => this.sendCookStart(order),
    });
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

  /** The network is behind: what is only of the moment is dropped instead of queued. */
  private get congested(): boolean {
    return (this.socket?.bufferedAmount ?? 0) > MAX_BUFFERED_BYTES;
  }

  /** False when the room has not let the player in or the socket is not open. */
  private sendJoined(message: ClientMessage): boolean {
    if (!this.joined || this.socket?.readyState !== WebSocket.OPEN) return false;
    this.send(message);
    return true;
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
