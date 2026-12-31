import {
  ACTIONS,
  DELIVERY_DOOR_REACH,
  DELIVERY_DOOR_SPOT,
  WALK_SPEED,
  ROOM_LIMITS,
  JOG_SPEED,
  SHOP_EXIT_COOLDOWN_MS,
  WORK_CHECK_INTERVAL_MS,
  canSendEmote,
  clampMoveStep,
  clearSpot,
  getInteractableById,
  getSeatExit,
  getSeatPose,
  getRecipe,
  getWorldEntry,
  houseRoomOwner,
  mealRestore,
  moveBodyToReported,
  moveBudgetSeconds,
  resolveShopExit,
  sameEquipment,
  seatedObstacleCircles,
  stepEntersSeatedCircle,
  worldForRoom,
  type AnchoredActionExecution,
  type ConsumableKind,
  type InteractableObject,
  type NeedId,
  type NeedsActivity,
  type WorldDefinition,
} from '@the-simsis/game-config';
import type {
  ActionId,
  ClientMessage,
  HomeSaveError,
  PlayerState,
  ServerMessage,
  Vec2,
} from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { parseClientMessage } from '@the-simsis/validation';
import { DurableObject } from 'cloudflare:workers';
import { AUTH_UID_HEADER, ACCEPTED_SUBPROTOCOL } from '../auth/socketAuth';
import type { GameServerEnv } from '../env';
import { createEquipmentStoreFromEnv, type EquipmentStore } from '../equipment/equipmentStore';
import { createHomeStoreFromEnv, type HomeCommit, type HomeStore } from '../home/homeStore';
import { createKitchenStoreFromEnv, type KitchenStore } from '../kitchen/kitchenStore';
import { createNeedsStoreFromEnv, type NeedsStore } from '../needs/needsStore';
import {
  activityForSeat,
  checkpointDue,
  releaseCheckpointDue,
  loadingNeeds,
  needsMessage,
  normalizeNeedsState,
  readyNeeds,
  snapshotDue,
  tickNeeds,
  unavailableNeeds,
  withActivity,
  withRestore,
} from '../needs/needsSession';
import { createWorkStoreFromEnv, type WorkStore } from '../work/workStore';
import { advanceTo, advanceToClose, isFinished, type Assembling } from './assembling';
import { isWaiting } from './bathing';
import {
  EQUIPMENT_REFRESH_BURST,
  createSocketAttachment,
  type SeatedState,
  type SocketAttachment,
} from './attachment';
import { Beds, isAsleepAt } from './Beds';
import { Connections } from './connections';
import { HomeBathroom } from './HomeBathroom';
import { HomeKitchen } from './HomeKitchen';
import { HomeSession } from './homeSession';
import { takeToken, type TokenLimit } from './tokenBucket';

/** At most one save of the home editor in this time. */
const HOME_SAVE_COOLDOWN_MS = 1000;
/** At most one try at the door for the workers in this time. */
const DELIVERY_OPEN_COOLDOWN_MS = 1000;
/** At most one box begun in this time. */
const ASSEMBLY_START_COOLDOWN_MS = 1000;
/** How often the database counts the time a player is connected (TASK-087): as the needs are saved. */
const CLOCK_TICK_INTERVAL_MS = 60_000;
/** At most one try at a toilet, shower or bathtub in this time. */
const BATHROOM_COOLDOWN_MS = 500;
/** Whoever is told to be this close to where they were has not walked. */
const STANDING_METRES = 0.1;

const MOVE_LIMIT: TokenLimit = {
  capacity: ROOM_LIMITS.maxMoveMessagesPerSecond,
  perSecond: ROOM_LIMITS.maxMoveMessagesPerSecond,
};
const PROFILE_LIMIT: TokenLimit = {
  capacity: ROOM_LIMITS.profileBurst,
  perSecond: ROOM_LIMITS.maxProfilesPerSecond,
};
const EQUIPMENT_LIMIT: TokenLimit = { capacity: EQUIPMENT_REFRESH_BURST, perSecond: 1 };

/** What nobody does while they are in the bathroom (TASK-091) or in a bed (TASK-098). */
const BUSY_AWAY: ReadonlySet<ClientMessage['type']> = new Set([
  'action',
  'emote',
  'home-save',
  'home-delivery-open',
  'home-assembly',
  'home-assembly-call',
  'home-cook-start',
  'home-cook',
  'home-food',
  'home-plate',
  'shop-exit',
]);

interface NeedRestore {
  readonly need: NeedId;
  readonly amount: number;
}

type MessageOf<T extends ClientMessage['type']> = Extract<ClientMessage, { type: T }>;

/** The state of a socket whose player is in the room. */
type JoinedAttachment = SocketAttachment & { player: PlayerState };
const isJoined = (attachment: SocketAttachment): attachment is JoinedAttachment =>
  attachment.player !== null;

const textEncoder = new TextEncoder();

const CONSUME_ERRORS = {
  order_not_found: ['order-not-found', 'Order not found'],
  already_consumed: ['order-consumed', 'Order already consumed'],
  order_expired: ['order-expired', 'Order expired'],
  unknown_kind: ['needs-unavailable', 'Needs are unavailable'],
  unavailable: ['needs-unavailable', 'Needs are unavailable'],
} as const;

export class PlazaRoom extends DurableObject<GameServerEnv> {
  // Each store is made on first use, and is null when the server has no service key.
  private needsStoreCache: NeedsStore | null = null;
  private get needsStore(): NeedsStore | null {
    return (this.needsStoreCache ??= createNeedsStoreFromEnv(this.env ?? {}));
  }

  private equipmentStoreCache: EquipmentStore | null = null;
  private get equipmentStore(): EquipmentStore | null {
    return (this.equipmentStoreCache ??= createEquipmentStoreFromEnv(this.env ?? {}));
  }

  private workStoreCache: WorkStore | null = null;
  private get workStore(): WorkStore | null {
    return (this.workStoreCache ??= createWorkStoreFromEnv(this.env ?? {}));
  }

  private homeStoreCache: HomeStore | null = null;
  private get homeStore(): HomeStore | null {
    return (this.homeStoreCache ??= createHomeStoreFromEnv(this.env ?? {}));
  }

  private kitchenStoreCache: KitchenStore | null = null;
  private get kitchenStore(): KitchenStore | null {
    return (this.kitchenStoreCache ??= createKitchenStoreFromEnv(this.env ?? {}));
  }

  private readonly connections = new Connections();
  private readonly home = new HomeSession(() => this.homeStore);
  private readonly kitchen = new HomeKitchen({
    store: () => this.kitchenStore,
    home: this.home,
    members: () => this.members(),
    send: (socket, message) => this.send(socket, message),
    isSavingHome: () => this.savingHome,
  });
  private readonly bathroom = new HomeBathroom({
    home: this.home,
    members: () => this.members(),
    send: (socket, message) => this.send(socket, message),
    broadcast: (message, except) => this.broadcast(message, except),
    refuse: (socket, code) => this.sendError(socket, code, 'This cannot be used now'),
    isSavingHome: () => this.savingHome,
    takeTo: ({ socket, attachment }, spot) => this.takeTo(socket, attachment, spot),
    restore: ({ socket, attachment }, restore, now) =>
      this.restoreNeed(socket, attachment, restore, now),
  });
  private readonly beds = new Beds({
    home: this.home,
    members: () => this.members(),
    send: (socket, message) => this.send(socket, message),
    broadcast: (message, except) => this.broadcast(message, except),
    findBed: (id, attachment) => this.findObject(id, this.worldOf(attachment)),
    setActivity: ({ socket, attachment }, activity, now) =>
      this.setActivity(socket, attachment, activity, now),
  });
  private lastHomeSaveAt = 0;
  private savingHome = false;
  private lastDeliveryOpenAt = 0;
  private lastAssemblyStartAt = 0;
  /** The start of a delivery on its way to the database: whether the workers may come in. */
  private openingDoor: Promise<boolean> | null = null;

  /**
   * Per account, the sequence of the newest read that was shown. In memory on purpose: the object
   * cannot hibernate while a load is pending, and an older answer must never overwrite a newer one.
   */
  private readonly equipmentShown = new Map<string, number>();
  private equipmentSequence = 0;

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }

    const roomId = new URL(request.url).pathname.split('/').pop() ?? 'plaza:001';
    const authUid = request.headers.get(AUTH_UID_HEADER) ?? undefined;
    const refusal = await this.refuseConnection(authUid);
    if (refusal) return refusal;
    this.home.forgetFailedRead();

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    this.connections.opened(server, Date.now());

    const attachment = createSocketAttachment(roomId, crypto.randomUUID(), authUid);
    server.serializeAttachment(attachment);

    if (authUid && this.env.AUTH_DEBUG === '1') {
      console.log(
        `[auth] authenticated join room=${roomId} uid=${authUid} player=${attachment.playerId}`,
      );
    }

    const offeredProtocol = request.headers.get('Sec-WebSocket-Protocol') ?? '';
    const tokenAttempted = offeredProtocol
      .split(',')
      .map((value) => value.trim())
      .includes(ACCEPTED_SUBPROTOCOL);

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: tokenAttempted ? { 'Sec-WebSocket-Protocol': ACCEPTED_SUBPROTOCOL } : undefined,
    });
  }

  /** Why one more connection does not fit, or null when it does. */
  private async refuseConnection(uid: string | undefined): Promise<Response | null> {
    const { maxSocketConnections, maxPendingSockets, maxSocketsPerAccount } = ROOM_LIMITS;
    const sockets = this.ctx.getWebSockets().filter((socket) => !this.connections.isClosed(socket));
    if (!(await this.makeRoom(sockets, maxSocketConnections))) {
      return new Response('Room connection limit reached', { status: 503 });
    }
    const pending = sockets.filter((socket) => !this.readAttachment(socket)?.player);
    if (!(await this.makeRoom(pending, maxPendingSockets))) {
      return new Response('Too many pending connections', { status: 429 });
    }
    const own = sockets.filter((socket) => uid && this.readAttachment(socket)?.authUid === uid);
    if (!(await this.makeRoom(own, maxSocketsPerAccount))) {
      return new Response('Too many connections of this account', { status: 429 });
    }
    return null;
  }

  /** Whether another one fits among `sockets`, after closing the silent ones when they are too many. */
  private async makeRoom(sockets: readonly WebSocket[], limit: number): Promise<boolean> {
    if (sockets.length < limit) return true;
    const now = Date.now();
    const silent = sockets.filter((socket) => this.connections.isSilent(socket, now));
    for (const socket of silent) await this.expel(socket, 'Silent connection');
    return sockets.length - silent.length < limit;
  }

  private async expel(socket: WebSocket, reason: string): Promise<void> {
    this.connections.close(socket, 4008, reason);
    await this.leave(socket);
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (this.connections.isClosed(ws)) return;
    // Before any work is done for it, so a flood costs as little as possible.
    if (!this.connections.accepts(ws, Date.now())) {
      await this.expel(ws, 'Too many messages');
      return;
    }
    // Before anything is read from the socket: other messages may run during the wait.
    const homeOwner = houseRoomOwner(this.readAttachment(ws)?.roomId ?? '');
    if (homeOwner && !this.home.house) await this.home.load(homeOwner);

    const attachment = this.readAttachment(ws);
    if (!attachment) {
      this.sendError(ws, 'invalid-session', 'Missing socket state');
      ws.close(4000, 'Invalid session');
      return;
    }
    const parsed = this.readMessage(ws, message);
    if (!parsed) return;

    if (parsed.type === 'join') {
      if (isJoined(attachment))
        this.sendError(ws, 'already-joined', 'This socket already joined the room');
      else await this.onJoin(ws, attachment, parsed);
      return;
    }
    if (!isJoined(attachment)) {
      this.sendError(ws, 'join-required', 'Join the room before sending other messages');
      return;
    }
    // TASK-071: work is counted while playing too. Not awaited: the message must not wait.
    if (Date.now() - attachment.workCheckedAt >= WORK_CHECK_INTERVAL_MS) {
      void this.settleWork(ws, attachment);
    }
    const now = Date.now();
    this.beds.advance({ socket: ws, attachment }, now);
    const isGettingUp = parsed.type === 'action' && parsed.actionId === 'stand';
    const isAway = attachment.bathing || (attachment.resting && !isGettingUp);
    if (isAway && BUSY_AWAY.has(parsed.type)) {
      this.sendError(ws, 'action-busy', 'Finish in the bathroom or get up first');
    } else await this.onPlayerMessage(ws, attachment, parsed);
    this.bathroom.advance(Date.now());
    this.beds.advanceAll(Date.now());
  }

  /** A message of the protocol, or null after telling the sender why it is not one. */
  private readMessage(ws: WebSocket, message: string | ArrayBuffer): ClientMessage | null {
    const { maxMessageBytes } = ROOM_LIMITS;
    if (typeof message !== 'string' || textEncoder.encode(message).byteLength > maxMessageBytes) {
      this.sendError(ws, 'invalid-message', 'Only small JSON text messages are accepted');
      return null;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(message);
    } catch {
      this.sendError(ws, 'invalid-json', 'Message is not valid JSON');
      return null;
    }
    const parsed = parseClientMessage(payload);
    if (!parsed) this.sendError(ws, 'invalid-message', 'Message failed validation');
    return parsed;
  }

  private async onPlayerMessage(
    ws: WebSocket,
    attachment: JoinedAttachment,
    message: Exclude<ClientMessage, MessageOf<'join'>>,
  ): Promise<void> {
    switch (message.type) {
      case 'move':
        return this.onMove(ws, attachment, message);
      case 'profile':
        return this.onProfile(ws, attachment, message);
      case 'chat':
        return this.onChat(ws, attachment, message);
      case 'emote':
        return this.onEmote(ws, attachment, message);
      case 'action':
        return this.onAction(ws, attachment, message);
      case 'shop-exit':
        return this.onShopExit(ws, attachment, message);
      case 'equipment-changed':
        return this.onEquipmentChanged(ws, attachment);
      case 'home-save':
        return this.onHomeSave(ws, attachment, message);
      case 'home-delivery-open':
        return this.onHomeDeliveryOpen(ws, attachment);
      case 'home-assembly':
        return message.action === 'start'
          ? this.startAssembling(ws, attachment, message.itemId)
          : this.stopAssembling(ws, attachment);
      case 'home-assembly-call':
        return this.onHomeAssemblyCall(ws, attachment, message);
      case 'home-cook-start':
        return this.onHomeCookStart(ws, attachment, message);
      case 'home-cook':
        return this.onHomeCook(ws, attachment, message);
      case 'home-food':
        return this.kitchen.food({ socket: ws, attachment }, this.ownerOf(attachment), message);
      case 'home-plate':
        return this.kitchen.wash({ socket: ws, attachment }, this.ownerOf(attachment), message);
      case 'bathroom':
        return this.onBathroom(ws, attachment, message);
      case 'ping':
        return this.onPing(ws, attachment, message);
    }
  }

  /** The account of the sender when this is their own home, or null. */
  private ownerOf({ roomId, authUid }: SocketAttachment): string | null {
    const owner = houseRoomOwner(roomId);
    return owner !== null && owner === authUid ? owner : null;
  }

  /** TASK-087: the work of who cooks. Nobody puts furniture together at the same time. */
  private async onHomeCook(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { action }: MessageOf<'home-cook'>,
  ): Promise<void> {
    if (action === 'resume') void this.stopAssembling(ws, attachment);
    await this.kitchen.work({ socket: ws, attachment }, this.ownerOf(attachment), action);
  }

  /** TASK-091: the toilet, the shower or the bathtub somebody stands by. Hands off everything else. */
  private onBathroom(
    ws: WebSocket,
    attachment: JoinedAttachment,
    message: MessageOf<'bathroom'>,
  ): void {
    const now = Date.now();
    const member = { socket: ws, attachment };
    if (message.action !== 'start') {
      if (message.action === 'cancel') this.bathroom.cancel(member);
      else this.bathroom.finish(member, now);
      return;
    }
    if (now - attachment.lastActionAt < BATHROOM_COOLDOWN_MS) {
      this.sendError(ws, 'bathroom-refused', 'Please wait before trying again');
      return;
    }
    attachment.lastActionAt = now;
    this.stopWork(ws, attachment);
    this.bathroom.start(member, message.itemId, now);
  }

  /** Lets go of the box or the dish that somebody is at. */
  private stopWork(ws: WebSocket, attachment: SocketAttachment): void {
    void this.stopAssembling(ws, attachment);
    const uid = this.ownerOf(attachment);
    if (uid) void this.kitchen.stop({ socket: ws, attachment }, uid);
  }

  /** TASK-091: somebody who did not leave a room that has to be empty is taken out of it. */
  private takeTo(ws: WebSocket, attachment: SocketAttachment, position: Vec2): void {
    this.stopWork(ws, attachment);
    const { rotation, id: playerId } = attachment.player!;
    if (attachment.resting) this.beds.leave({ socket: ws, attachment }, Date.now());
    else if (attachment.seat) {
      const { objectId, seatIndex } = attachment.seat;
      attachment.seat = null;
      if (attachment.needs) attachment.needs = withActivity(attachment.needs, 'none', Date.now());
      this.broadcast({
        type: 'player-action',
        playerId,
        actionId: 'stand',
        objectId,
        seatIndex,
        at: Date.now(),
      });
    }
    attachment.player = { ...attachment.player!, position, moving: false };
    attachment.lastMoveAt = Date.now();
    ws.serializeAttachment(attachment);
    // Includes their own socket: that is the authoritative teleport.
    this.broadcast({ type: 'player-moved', playerId, position, rotation, moving: false });
  }

  /** Counts the needs another way from a moment on, tells the player and saves what a rest gave back. */
  private setActivity(
    ws: WebSocket,
    attachment: SocketAttachment,
    activity: NeedsActivity,
    now: number,
  ): void {
    if (!attachment.needs || attachment.needs.activity === activity) return;
    attachment.needs = withActivity(attachment.needs, activity, now);
    ws.serializeAttachment(attachment);
    this.sendNeedsSnapshot(ws, attachment, now);
    if (activity === 'none' && releaseCheckpointDue(attachment.needs, now)) {
      void this.checkpointNeeds(ws, attachment, now);
    }
  }

  /** Gives a need back in every window of an account, and saves it. */
  private restoreNeed(
    ws: WebSocket,
    attachment: SocketAttachment,
    restore: NeedRestore,
    now: number,
  ): void {
    if (attachment.needs?.status !== 'ready' || !attachment.authUid) return;
    attachment.needs = withRestore(attachment.needs, restore.need, restore.amount, now);
    ws.serializeAttachment(attachment);
    this.restoreOtherTabs(ws, attachment.authUid, restore, now);
    this.sendNeedsSnapshot(ws, attachment, now);
    void this.checkpointNeeds(ws, attachment, now);
  }

  /** TASK-087: the ingredients of a recipe, paid at once. */
  private async onHomeCookStart(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { requestId, recipeId, servings, expectedCoins }: MessageOf<'home-cook-start'>,
  ): Promise<void> {
    const order = { requestId, recipeId, servings, expectedCoins };
    await this.kitchen.start({ socket: ws, attachment }, this.ownerOf(attachment), order);
  }

  /**
   * The room id picked at upgrade time fixes the map; nothing the client sends later can change
   * which rules apply.
   */
  private worldOf(attachment: SocketAttachment): WorldDefinition {
    return this.home.house?.world ?? worldForRoom(attachment.roomId);
  }

  private async onJoin(
    ws: WebSocket,
    attachment: SocketAttachment,
    { protocolVersion, name, appearance, entry }: MessageOf<'join'>,
  ): Promise<void> {
    if (protocolVersion !== PROTOCOL_VERSION) {
      this.sendError(ws, 'protocol-mismatch', 'Client protocol version is not supported');
      ws.close(4001, 'Protocol version mismatch');
      return;
    }
    if (this.players().length >= ROOM_LIMITS.maxPlayers) {
      this.sendError(ws, 'room-full', 'The room has reached its player limit');
      ws.close(4004, 'Room full');
      return;
    }

    const world = this.worldOf(attachment);
    const now = Date.now();
    const player: PlayerState = {
      id: attachment.playerId,
      name,
      appearance,
      position: this.spawnPoint(world, entry),
      rotation: getWorldEntry(world, entry).rotation,
      moving: false,
    };
    const uid = attachment.authUid;
    // TASK-055: an authenticated player's needs load after the welcome.
    const loadNeeds = Boolean(uid && this.needsStore);
    Object.assign(attachment, {
      player,
      lastMoveAt: now,
      lastEmoteAt: 0,
      lastActionAt: 0,
      moveTokens: MOVE_LIMIT.capacity,
      moveTokensUpdatedAt: now,
      seat: null,
      needs: uid ? (loadNeeds ? loadingNeeds(now) : unavailableNeeds(now)) : null,
    } satisfies Partial<SocketAttachment>);
    ws.serializeAttachment(attachment);

    const others = this.players().filter((other) => other.id !== player.id);
    this.send(ws, {
      type: 'welcome',
      selfId: player.id,
      roomId: attachment.roomId,
      players: [...others, player],
    });
    this.broadcast({ type: 'player-joined', player }, ws);
    if (this.home.revision !== null) {
      this.send(ws, { type: 'home-layout', revision: this.home.revision });
    }
    this.tellAssembling(ws, now);
    this.bathroom.enter(ws, now);
    this.beds.enter(ws, now);
    // Guests and servers without needs storage get an explicit "unavailable".
    if (!loadNeeds) this.send(ws, needsMessage(attachment.needs, Date.now()));
    if (!uid) return;
    this.tickClock(ws, attachment, now);
    await Promise.all([
      loadNeeds ? this.loadNeeds(ws, player.id, uid) : null,
      this.refreshEquipment(uid),
      this.settleWork(ws, attachment),
      this.ownerOf(attachment) ? this.kitchen.enter(ws, uid) : null,
    ]);
  }

  /** TASK-087: food goes off by the time its owner is connected, in any room. Not awaited. */
  private tickClock(ws: WebSocket, attachment: SocketAttachment, now: number): void {
    const { authUid: uid, clockTickedAt } = attachment;
    if (!uid || now - clockTickedAt < CLOCK_TICK_INTERVAL_MS) return;
    attachment.clockTickedAt = now;
    ws.serializeAttachment(attachment);
    void this.kitchenStore?.tickClock(uid, false);
  }

  private onMove(ws: WebSocket, attachment: JoinedAttachment, message: MessageOf<'move'>): void {
    // Seated players are locked to their seat until they send `stand`, and so is who is in the bathroom.
    if (attachment.seat || (attachment.bathing && !isWaiting(attachment.bathing))) return;
    // Walking away from a box is another way to stop. The last message of the walk there may come after
    // the work began, and says only that they stand.
    const { x, z } = attachment.player.position;
    const walked = Math.hypot(message.position.x - x, message.position.z - z);
    if (message.moving || walked > STANDING_METRES) {
      void this.stopAssembling(ws, attachment);
      this.bathroom.cancel({ socket: ws, attachment });
    }
    const now = Date.now();
    const { allowed, bucket } = takeToken(
      { tokens: attachment.moveTokens, updatedAt: attachment.moveTokensUpdatedAt },
      MOVE_LIMIT,
      now,
    );
    attachment.moveTokens = bucket.tokens;
    attachment.moveTokensUpdatedAt = bucket.updatedAt;
    if (!allowed) {
      // Drop excess movement without rebroadcasting it or closing the socket. Serialize so the
      // window counter survives hibernation.
      ws.serializeAttachment(attachment);
      return;
    }

    const { id, position: current } = attachment.player;
    const rotation = normalizeRotation(message.rotation);
    const target = clampMoveStep(
      current,
      message.position,
      moveBudgetSeconds(attachment.lastMoveAt, now),
      message.running === true ? JOG_SPEED : WALK_SPEED,
    );
    const { geometry } = this.worldOf(attachment);
    const position = moveBodyToReported(current, target, rotation, geometry);
    attachment.lastMoveAt = now;

    const isClosed = this.bathroom.blocks({ socket: ws, attachment }, position);
    if (isClosed || this.entersSeatedPlayer(id, current, position)) {
      // Keep the previous position and do not broadcast the overlapping step. Advancing the time
      // budget prevents a later large catch-up step from tunnelling through the seated player.
      ws.serializeAttachment(attachment);
      return;
    }
    const { moving } = message;
    attachment.player = { ...attachment.player, position, rotation, moving };
    ws.serializeAttachment(attachment);
    this.broadcast({ type: 'player-moved', playerId: id, position, rotation, moving }, ws);
  }

  private entersSeatedPlayer(playerId: string, from: Vec2, to: Vec2): boolean {
    // Whoever is in a bed is over it, and the bed is an obstacle by itself.
    const seated = this.seatedObstacles(playerId).filter(({ actionId }) => actionId !== 'sleep');
    return seated.some((seat) =>
      seatedObstacleCircles(seat.position, seat.rotation).some((circle) =>
        stepEntersSeatedCircle(from, to, circle, circle.radius),
      ),
    );
  }

  private onProfile(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { name, appearance }: MessageOf<'profile'>,
  ): void {
    const { allowed, bucket } = takeToken(
      { tokens: attachment.profileTokens, updatedAt: attachment.profileTokensUpdatedAt },
      PROFILE_LIMIT,
      Date.now(),
    );
    attachment.profileTokens = bucket.tokens;
    attachment.profileTokensUpdatedAt = bucket.updatedAt;
    // Kept even when it is not shown: whoever joins later sees the last one.
    attachment.player = { ...attachment.player, name, appearance };
    ws.serializeAttachment(attachment);
    if (!allowed) return;
    this.broadcast({ type: 'player-profile', playerId: attachment.player.id, name, appearance });
  }

  private onChat(ws: WebSocket, attachment: JoinedAttachment, { text }: MessageOf<'chat'>): void {
    const now = Date.now();
    if (now - attachment.lastChatAt < ROOM_LIMITS.chatCooldownMs) {
      this.sendError(ws, 'rate-limited', 'Please wait before sending another message');
      return;
    }
    attachment.lastChatAt = now;
    ws.serializeAttachment(attachment);
    const { id: playerId, name: author } = attachment.player;
    this.broadcast({
      type: 'chat',
      message: { id: crypto.randomUUID(), playerId, author, text, sentAt: now },
    });
  }

  private onEmote(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { emote }: MessageOf<'emote'>,
  ): void {
    const now = Date.now();
    if (!canSendEmote(attachment.lastEmoteAt, now)) {
      this.sendError(ws, 'emote-rate-limited', 'Please wait before waving again');
      return;
    }
    attachment.lastEmoteAt = now;
    ws.serializeAttachment(attachment);
    this.broadcast({ type: 'player-emote', playerId: attachment.player.id, emote, at: now });
  }

  private async onAction(
    ws: WebSocket,
    attachment: JoinedAttachment,
    message: MessageOf<'action'>,
  ): Promise<void> {
    const now = Date.now();
    const action = ACTIONS[message.actionId];
    if (!action) {
      this.sendError(ws, 'invalid-action', 'Unknown action');
      return;
    }
    const { execution } = action;
    // Rate limits are catalog data. A zero limit is self-limiting: `stand` must be able to release
    // a seat in the same frame as a sit.
    if (
      execution.rateLimitMs > 0 &&
      attachment.lastActionAt > 0 &&
      now - attachment.lastActionAt < execution.rateLimitMs
    ) {
      this.sendError(ws, 'action-rate-limited', 'Please wait before interacting again');
      return;
    }

    if (execution.mode === 'anchored') this.sitDown(ws, attachment, message, execution, now);
    else if (execution.mode === 'release') {
      await this.standUp(ws, attachment, message.actionId, now);
    } else if (execution.consumes) {
      await this.consumeItem(ws, attachment, message, execution.consumes, now);
    } else {
      // Cosmetic overlays are accepted and broadcast; seat rules only apply to anchored and release
      // actions. Chat-triggered talk never travels through here.
      const { actionId, objectId, seatIndex } = message;
      attachment.lastActionAt = now;
      ws.serializeAttachment(attachment);
      this.broadcast({
        type: 'player-action',
        playerId: attachment.player.id,
        actionId,
        ...(objectId !== undefined ? { objectId } : {}),
        ...(seatIndex !== undefined ? { seatIndex } : {}),
        at: now,
      });
    }
  }

  private sitDown(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { actionId, objectId, seatIndex }: MessageOf<'action'>,
    execution: AnchoredActionExecution,
    now: number,
  ): void {
    if (attachment.seat) {
      this.sendError(ws, 'already-seated', 'You are already seated');
      return;
    }
    if (objectId === undefined || seatIndex === undefined) {
      this.sendError(ws, 'invalid-object', 'A seat is required for this action');
      return;
    }
    const object = this.findObject(objectId, this.worldOf(attachment));
    const pose = object ? getSeatPose(object, seatIndex, actionId) : null;
    if (!object || !pose || !object.actions.includes(actionId)) {
      this.sendError(ws, 'invalid-object', 'Object or seat not found');
      return;
    }
    const { player } = attachment;
    const occupied = this.seatedObstacles(player.id).some(
      (seat) => seat.objectId === objectId && seat.seatIndex === seatIndex,
    );
    // While the furniture is being saved, the seat could be about to go.
    if (occupied || this.savingHome) {
      this.sendError(ws, 'seat-occupied', 'Seat is already occupied');
      return;
    }
    const away = ({ x, z }: Vec2) => Math.hypot(player.position.x - x, player.position.z - z);
    if (Math.min(away(pose.position), away(pose.approach)) > execution.maxServerDistance) {
      this.sendError(ws, 'too-far', 'Move closer to the seat');
      return;
    }

    this.stopWork(ws, attachment);
    const { position, rotation } = pose;
    attachment.seat = { actionId, objectId, seatIndex, position, rotation };
    if (actionId === 'sleep') {
      attachment.lastActionAt = now;
      this.beds.start({ socket: ws, attachment }, object, now);
      return;
    }
    attachment.player = { ...player, position, rotation, moving: false };
    attachment.lastActionAt = now;
    attachment.lastMoveAt = now;
    if (attachment.needs) {
      attachment.needs = withActivity(attachment.needs, execution.needsActivity, now);
    }
    ws.serializeAttachment(attachment);
    this.broadcast({
      type: 'player-action',
      playerId: player.id,
      actionId,
      objectId,
      seatIndex,
      at: now,
    });
    this.sendNeedsSnapshot(ws, attachment, now);
  }

  private async standUp(
    ws: WebSocket,
    attachment: JoinedAttachment,
    actionId: ActionId,
    now: number,
  ): Promise<void> {
    if (attachment.resting) {
      this.beds.getUp({ socket: ws, attachment }, now);
      return;
    }
    const { seat, player } = attachment;
    if (!seat) {
      this.sendError(ws, 'not-seated', 'You are not seated');
      return;
    }
    const { objectId, seatIndex } = seat;
    const object = this.findObject(objectId, this.worldOf(attachment));
    const pose = object ? getSeatPose(object, seatIndex, seat.actionId) : null;
    const exit = object ? getSeatExit(object, seatIndex) : null;
    if (pose && exit) {
      const rotation = pose.approachRotation;
      attachment.player = { ...player, position: exit, rotation, moving: false };
    }
    attachment.seat = null;
    attachment.lastActionAt = now;
    attachment.lastMoveAt = now;
    if (attachment.needs) attachment.needs = withActivity(attachment.needs, 'none', now);
    ws.serializeAttachment(attachment);
    this.broadcast({
      type: 'player-action',
      playerId: player.id,
      actionId,
      objectId,
      seatIndex,
      at: now,
    });
    this.sendNeedsSnapshot(ws, attachment, now);
    // Recovery just ended: persist it so a reload keeps the energy. Throttled so a sit/stand loop
    // cannot turn into a write per release; close always saves.
    if (releaseCheckpointDue(attachment.needs, now)) {
      await this.checkpointNeeds(ws, attachment, now);
    }
  }

  private onShopExit(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { shopId }: MessageOf<'shop-exit'>,
  ): void {
    const now = Date.now();
    if (attachment.lastActionAt > 0 && now - attachment.lastActionAt < SHOP_EXIT_COOLDOWN_MS) {
      this.sendError(ws, 'action-rate-limited', 'Please wait before interacting again');
      return;
    }
    const exit = resolveShopExit(this.worldOf(attachment), shopId, attachment.player.position);
    if (!exit.ok) {
      // `shop-too-far`, not `too-far`: the latter makes the client send `stand`.
      if (exit.code === 'too-far') {
        this.sendError(ws, 'shop-too-far', 'Move closer to the shop counter');
      } else this.sendError(ws, 'invalid-shop', 'Shop not found');
      return;
    }
    const { position, rotation } = exit;
    attachment.player = { ...attachment.player, position, rotation, moving: false };
    attachment.lastActionAt = now;
    attachment.lastMoveAt = now;
    ws.serializeAttachment(attachment);
    // Sent to every socket including the sender: a `player-moved` for your own id is the
    // authoritative teleport.
    const playerId = attachment.player.id;
    this.broadcast({ type: 'player-moved', playerId, position, rotation, moving: false });
  }

  private async onEquipmentChanged(ws: WebSocket, attachment: JoinedAttachment): Promise<void> {
    if (!attachment.authUid) return;
    const { allowed, bucket } = takeToken(
      { tokens: attachment.equipmentTokens, updatedAt: attachment.equipmentTokensUpdatedAt },
      EQUIPMENT_LIMIT,
      Date.now(),
    );
    attachment.equipmentTokens = bucket.tokens;
    attachment.equipmentTokensUpdatedAt = bucket.updatedAt;
    ws.serializeAttachment(attachment);
    if (allowed) await this.refreshEquipment(attachment.authUid);
  }

  private async onPing(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { timestamp }: MessageOf<'ping'>,
  ): Promise<void> {
    this.send(ws, { type: 'pong', timestamp });
    // Pings arrive every few seconds, so they pace the owner snapshot and the periodic checkpoint
    // without any timer or alarm.
    this.keepAssembling(ws, attachment, Date.now());
    this.tickClock(ws, attachment, Date.now());
    const owner = this.ownerOf(attachment);
    if (owner) void this.kitchen.keep({ socket: ws, attachment }, owner);
    const { needs } = attachment;
    if (needs?.status !== 'ready') return;
    const now = Date.now();
    if (snapshotDue(needs, now)) this.sendNeedsSnapshot(ws, attachment, now);
    if (checkpointDue(needs, now)) await this.checkpointNeeds(ws, attachment, now);
  }

  override async webSocketClose(
    ws: WebSocket,
    _code: number,
    _reason: string,
    _wasClean: boolean,
  ): Promise<void> {
    // The peer (or the runtime) already closed this socket. Calling ws.close()
    // here throws an uncaught error in workerd and can tear down the room's
    // other connections. Only release the player record.
    await this.leave(ws);
  }

  /** Takes the player of a socket out of the room, once. */
  private async leave(ws: WebSocket): Promise<void> {
    const attachment = this.readAttachment(ws);
    if (!attachment?.player) return;
    this.broadcast({ type: 'player-left', playerId: attachment.player.id }, ws);
    const now = Date.now();
    this.beds.leave({ socket: ws, attachment }, now);
    this.bathroom.leave({ socket: ws, attachment }, now);
    const { needs, assembling, authUid: uid } = attachment;
    const owner = this.ownerOf(attachment);
    // Before the player goes: it takes them out of the kitchen.
    const cooked = owner && this.kitchen.stop({ socket: ws, attachment }, owner, true);
    attachment.player = null;
    attachment.seat = null;
    attachment.assembling = null;
    attachment.needs = null;
    ws.serializeAttachment(attachment);
    if (assembling) {
      await this.keepSteps(attachment.roomId, advanceToClose(assembling, now));
    }
    await cooked;
    const isGone = !this.members().some((other) => other.attachment.authUid === uid);
    if (uid && isGone) await this.kitchenStore?.tickClock(uid, true);
    // Recovery stops with the connection; the final values are saved once.
    const store = this.needsStore;
    if (uid && store && needs?.status === 'ready') {
      const final = tickNeeds(needs, Date.now());
      await store.save(uid, final.values, final.tickAt);
    }
  }

  override async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    console.error('PlazaRoom socket error:', error instanceof Error ? error.message : 'unknown');
    ws.close(1011, 'Socket error');
  }

  private readAttachment(ws: WebSocket): SocketAttachment | null {
    const value = ws.deserializeAttachment();
    if (!value || typeof value !== 'object') return null;
    const attachment = value as SocketAttachment;
    // Normalize fields that may be missing from attachments created before
    // this deploy (e.g. lastEmoteAt added by TASK-006).
    if (!Number.isFinite(attachment.lastEmoteAt)) {
      attachment.lastEmoteAt = 0;
    }
    if (!Number.isFinite(attachment.lastActionAt)) {
      attachment.lastActionAt = 0;
    }
    attachment.needs = normalizeNeedsState(attachment.needs);
    if (!Number.isFinite(attachment.equipmentTokens)) {
      attachment.equipmentTokens = EQUIPMENT_REFRESH_BURST;
      attachment.equipmentTokensUpdatedAt = 0;
    }
    if (!Number.isFinite(attachment.workCheckedAt)) attachment.workCheckedAt = 0;
    attachment.assembling ??= null;
    attachment.cooking ??= null;
    attachment.bathing ??= null;
    attachment.resting ??= null;
    if (!Number.isFinite(attachment.clockTickedAt)) attachment.clockTickedAt = 0;
    if (!attachment.seat) {
      attachment.seat = null;
    } else if (!attachment.seat.actionId) {
      // Older hibernated attachments predate anchored action ids; `sit` was
      // the only anchored action before TASK-011.
      attachment.seat.actionId = 'sit';
    }
    return attachment;
  }

  /** Loads the saved needs, then re-reads the socket: input kept flowing during the await. */
  private async loadNeeds(ws: WebSocket, playerId: string, uid: string): Promise<void> {
    const store = this.needsStore;
    if (!store) return;
    const result = await store.load(uid);
    const fresh = this.readAttachment(ws);
    if (!fresh?.player || fresh.player.id !== playerId || fresh.needs?.status !== 'loading') return;
    const now = Date.now();
    fresh.needs = result.ok
      ? readyNeeds(
          result.found ? result.values : null,
          isAsleepAt(fresh.resting, now) ? 'sleeping' : activityForSeat(fresh.seat),
          now,
          result.found,
        )
      : // A failed load never saves: defaults must not overwrite a real row.
        unavailableNeeds(now);
    ws.serializeAttachment(fresh);
    this.send(ws, needsMessage(fresh.needs, now));
  }

  /**
   * TASK-060: reads the account's stored equipment and shows it on every socket of that account.
   * Nothing is sent when it did not change.
   */
  private async refreshEquipment(uid: string): Promise<void> {
    const store = this.equipmentStore;
    if (!store) return;
    const sequence = (this.equipmentSequence += 1);
    const equipment = await store.load(uid);
    // A failed newer read must not discard an older good one, so compare with what was shown.
    if (!equipment || sequence < (this.equipmentShown.get(uid) ?? 0)) return;
    this.equipmentShown.set(uid, sequence);

    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (attachment?.authUid !== uid || !attachment.player) continue;
      if (sameEquipment(attachment.player.equipment, equipment)) continue;
      attachment.player = { ...attachment.player, equipment };
      socket.serializeAttachment(attachment);
      this.broadcast({ type: 'player-equipment', playerId: attachment.player.id, equipment });
    }
  }

  /**
   * TASK-071: the database adds the time since it last heard of this account and pays a completed
   * month. The same call on join and while connected means a failed one is made up for by the next.
   * The close needs no report: the next join counts from the last check.
   */
  private async settleWork(ws: WebSocket, attachment: SocketAttachment): Promise<void> {
    const store = this.workStore;
    const uid = attachment.authUid;
    if (!store || !uid) return;
    // Claimed before the await so a burst of messages asks once.
    attachment.workCheckedAt = Date.now();
    ws.serializeAttachment(attachment);
    const payslip = await store.settle(uid);
    if (payslip) this.send(ws, { type: 'payslip', ...payslip });
  }

  /** A seat only counts on the map it stands on; ids are unique across maps. */
  private findObject(id: string, world: WorldDefinition): InteractableObject | undefined {
    const { house } = this.home;
    if (house) {
      if (this.home.isMissing(id, Date.now())) return undefined;
      return house.objects.find((object) => object.id === id);
    }
    const found = getInteractableById(id);
    return found?.map === world.id ? found : undefined;
  }

  private async onHomeSave(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { requestId, revision, expectedTotal, changes }: MessageOf<'home-save'>,
  ): Promise<void> {
    const request = { requestId, revision, expectedTotal, changes };
    await this.payAtHome(ws, attachment, requestId, async (owner, store) => {
      // The seat could be sold or moved under them.
      if (this.seatedObstacles().length > 0 || this.bathroom.isBusy) {
        return { ok: false, code: 'seated' };
      }
      return this.home.save(owner, store, request);
    });
  }

  /** TASK-084: workers come to finish a box that is at home, and are paid now. */
  private async onHomeAssemblyCall(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { requestId, itemId, expectedCoins }: MessageOf<'home-assembly-call'>,
  ): Promise<void> {
    await this.payAtHome(ws, attachment, requestId, (owner, store) =>
      this.home.callAssemblers(owner, store, { requestId, itemId, expectedCoins }),
    );
  }

  /** One payment at a time for the home of the sender, who gets the new home or the reason. */
  private async payAtHome(
    ws: WebSocket,
    attachment: JoinedAttachment,
    requestId: string,
    pay: (owner: string, store: HomeStore) => Promise<HomeCommit>,
  ): Promise<void> {
    const reject = (code: HomeSaveError) =>
      this.send(ws, { type: 'home-save-rejected', requestId, code });
    const owner = houseRoomOwner(attachment.roomId);
    const store = this.homeStore;
    if (!owner || attachment.authUid !== owner || !store) return reject('unavailable');
    const now = Date.now();
    if (this.savingHome || now - this.lastHomeSaveAt < HOME_SAVE_COOLDOWN_MS) {
      return reject('rate-limited');
    }

    this.lastHomeSaveAt = now;
    this.savingHome = true;
    try {
      // The box could be moved, sold or given to the workers, and so could the hob.
      await Promise.all([this.stopEveryAssembling(ws), this.kitchen.stopAll(owner)]);
      const result = await pay(owner, store);
      if (!result.ok) return reject(result.code);
      const { layout, coinsAfter } = result;
      this.clearPlayers();
      this.send(ws, {
        type: 'home-saved',
        requestId,
        revision: layout.revision,
        coinsAfter,
        items: [...layout.items],
        structure: layout.structure,
        delivery: layout.delivery,
      });
      this.broadcast({ type: 'home-layout', revision: layout.revision }, ws);
    } finally {
      this.savingHome = false;
    }
  }

  /**
   * TASK-084: the player begins, or goes on, with the box they stand by. One at a time in a home: another
   * window of the account stops.
   */
  private async startAssembling(
    ws: WebSocket,
    attachment: JoinedAttachment,
    itemId: string,
  ): Promise<void> {
    const refuse = () => this.sendError(ws, 'assembly-refused', 'This cannot be put together now');
    const owner = houseRoomOwner(attachment.roomId);
    const store = this.homeStore;
    const now = Date.now();
    const steps = this.home.stepsOfBox(itemId, attachment.player.position, now);
    if (!owner || attachment.authUid !== owner || !store || steps === null) return refuse();
    const isTooSoon = now - this.lastAssemblyStartAt < ASSEMBLY_START_COOLDOWN_MS;
    if (this.savingHome || attachment.seat || isTooSoon) return refuse();

    this.lastAssemblyStartAt = now;
    this.savingHome = true;
    let done: number | null;
    try {
      await Promise.all([this.stopEveryAssembling(ws), this.kitchen.stopAll(owner)]);
      done = await this.home.startAssembly(owner, store, itemId);
    } finally {
      this.savingHome = false;
    }
    if (done === null) return refuse();
    const startedAt = Date.now();
    const work: Assembling = { itemId, steps, done, startedAt, seenAt: startedAt };
    const fresh = this.readAttachment(ws);
    // Movement and seating can change while storage is confirming the start.
    if (
      !fresh?.player ||
      fresh.seat ||
      fresh.player.moving ||
      this.home.stepsOfBox(itemId, fresh.player.position, startedAt) === null
    ) {
      return this.keepSteps(attachment.roomId, work);
    }
    fresh.assembling = work;
    ws.serializeAttachment(fresh);
    const playerId = fresh.player.id;
    this.broadcast({ type: 'home-assembly', itemId, done, playerId, elapsedMs: 0 });
  }

  /** Everybody who is putting something together. */
  private assemblers(): { socket: WebSocket; attachment: SocketAttachment; work: Assembling }[] {
    return this.ctx.getWebSockets().flatMap((socket) => {
      const attachment = this.readAttachment(socket);
      return attachment?.player && attachment.assembling
        ? [{ socket, attachment, work: attachment.assembling }]
        : [];
    });
  }

  /** `sender` is known to be there; the connection of another window may have been lost. */
  private async stopEveryAssembling(sender: WebSocket): Promise<void> {
    await Promise.all(
      this.assemblers().map(({ socket, attachment }) =>
        this.stopAssembling(socket, attachment, socket === sender ? advanceTo : advanceToClose),
      ),
    );
  }

  /** Stops the work of a player, if there is any. Nothing of the attachment is read after waiting. */
  private async stopAssembling(
    ws: WebSocket,
    attachment: SocketAttachment,
    advance: typeof advanceTo = advanceTo,
  ): Promise<void> {
    const { assembling, roomId } = attachment;
    if (!assembling) return;
    attachment.assembling = null;
    ws.serializeAttachment(attachment);
    await this.keepSteps(roomId, advance(assembling, Date.now()));
  }

  /** Saves the steps of somebody who has stopped, and tells every window. */
  private async keepSteps(roomId: string, work: Assembling): Promise<void> {
    const owner = houseRoomOwner(roomId);
    const store = this.homeStore;
    if (!owner || !store) return;
    const done = await this.home.saveAssembly(owner, store, work, false);
    const { itemId } = work;
    this.broadcast({ type: 'home-assembly', itemId, done, playerId: null, elapsedMs: 0 });
  }

  /**
   * The game is still open: saves the steps finished since the last time, and ends a piece. Not awaited:
   * the state of the socket may change while the database answers.
   */
  private keepAssembling(ws: WebSocket, attachment: SocketAttachment, now: number): void {
    const { assembling, roomId } = attachment;
    const owner = houseRoomOwner(roomId);
    const store = this.homeStore;
    if (!assembling || !owner || !store) return;
    const work = advanceTo(assembling, now);
    if (isFinished(work)) {
      void this.stopAssembling(ws, attachment);
      return;
    }
    attachment.assembling = work;
    ws.serializeAttachment(attachment);
    if (work.done > assembling.done) void this.home.saveAssembly(owner, store, work, true);
  }

  /** Tells a window that opens what is being put together in another one. */
  private tellAssembling(ws: WebSocket, now: number): void {
    for (const { attachment, work } of this.assemblers()) {
      const { itemId, done, startedAt } = work;
      const playerId = attachment.player!.id;
      this.send(ws, {
        type: 'home-assembly',
        itemId,
        done,
        playerId,
        elapsedMs: now - startedAt,
      });
    }
  }

  /** TASK-082: the player opens the front door to the workers, who start to bring what is on order. */
  private async onHomeDeliveryOpen(ws: WebSocket, attachment: JoinedAttachment): Promise<void> {
    const refuse = () => this.sendError(ws, 'delivery-refused', 'Nobody can come in now');
    const owner = houseRoomOwner(attachment.roomId);
    const store = this.homeStore;
    const { x, z } = attachment.player.position;
    const away = Math.hypot(x - DELIVERY_DOOR_SPOT.x, z - DELIVERY_DOOR_SPOT.z);
    if (!owner || attachment.authUid !== owner || !store || away > DELIVERY_DOOR_REACH) {
      return refuse();
    }
    const now = Date.now();
    // Another window has opened the door, or is opening it: this one only needs to know how it went.
    const visit = this.home.deliveryAt(now);
    if (visit && visit.elapsedMs !== null) {
      return this.send(ws, { type: 'home-delivery', delivery: visit });
    }
    if (this.openingDoor) {
      if (!(await this.openingDoor)) refuse();
      return;
    }
    if (this.savingHome || now - this.lastDeliveryOpenAt < DELIVERY_OPEN_COOLDOWN_MS) {
      return refuse();
    }
    this.lastDeliveryOpenAt = now;
    // The plan is of the saved home, so nobody may save another one meanwhile.
    this.savingHome = true;
    this.openingDoor = this.home.startDelivery(owner, store);
    try {
      if (!(await this.openingDoor)) return refuse();
      const delivery = this.home.deliveryAt(Date.now());
      if (delivery) this.broadcast({ type: 'home-delivery', delivery });
    } finally {
      this.savingHome = false;
      this.openingDoor = null;
    }
  }

  /** Moves whoever stands where there is a piece of furniture now. */
  private clearPlayers(): void {
    const { house } = this.home;
    if (!house) return;
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (!attachment?.player) continue;
      const { position, rotation, id } = attachment.player;
      const spot = clearSpot(house, position, rotation);
      attachment.player = { ...attachment.player, position: spot, moving: false };
      attachment.lastMoveAt = Date.now();
      socket.serializeAttachment(attachment);
      if (spot === position) continue;
      // Includes its own socket: that is the authoritative teleport.
      this.broadcast({
        type: 'player-moved',
        playerId: id,
        position: spot,
        rotation,
        moving: false,
      });
    }
  }

  /** Sends the owner-only snapshot. Remote players never receive needs. */
  private sendNeedsSnapshot(ws: WebSocket, attachment: SocketAttachment, now: number): void {
    if (!attachment.needs) return;
    attachment.needs = { ...tickNeeds(attachment.needs, now), snapshotAt: now };
    ws.serializeAttachment(attachment);
    this.send(ws, needsMessage(attachment.needs, now));
  }

  private async checkpointNeeds(
    ws: WebSocket,
    attachment: SocketAttachment,
    now: number,
  ): Promise<void> {
    const store = this.needsStore;
    const uid = attachment.authUid;
    if (!store || !uid || attachment.needs?.status !== 'ready') return;
    // Claim the slot before awaiting so a burst of events saves once.
    attachment.needs = { ...tickNeeds(attachment.needs, now), savedAt: now };
    ws.serializeAttachment(attachment);
    await store.save(uid, attachment.needs.values, attachment.needs.tickAt);
  }

  /**
   * Eat/Drink: the database marks the owned, unconsumed, unexpired receipt
   * consumed atomically, and only then is the catalog restore applied. The
   * browser supplies an order id, never an amount, an item, or a result.
   */
  private async consumeItem(
    ws: WebSocket,
    attachment: JoinedAttachment,
    { actionId, orderId }: MessageOf<'action'>,
    kind: ConsumableKind,
    now: number,
  ): Promise<void> {
    const store = this.needsStore;
    const uid = attachment.authUid;
    const playerId = attachment.player.id;
    if (!store || !uid || attachment.needs?.status !== 'ready') {
      this.sendError(ws, 'needs-unavailable', 'Needs are unavailable');
      return;
    }
    if (!orderId) {
      this.sendError(ws, 'order-not-found', 'Order not found');
      return;
    }

    // The rate limit is claimed before the await so a burst cannot queue calls.
    attachment.lastActionAt = now;
    ws.serializeAttachment(attachment);

    const result = await store.consume(uid, kind, orderId);
    const fresh = this.readAttachment(ws);
    if (!fresh?.player || fresh.player.id !== playerId) return;
    if (!result.ok) {
      const [code, message] = CONSUME_ERRORS[result.code];
      this.sendError(ws, code, message);
      return;
    }

    const at = Date.now();
    const restore = mealRestore(kind, result.itemId);
    if (fresh.needs) fresh.needs = withRestore(fresh.needs, restore.need, restore.amount, at);
    ws.serializeAttachment(fresh);

    this.restoreOtherTabs(ws, uid, restore, at);

    // Everyone sees which item is eaten; the order id and the values stay private.
    // The seat tells a player who joined after the sit-down that this meal is at a table.
    const table = fresh.seat?.actionId === 'dine' ? fresh.seat : null;
    this.broadcast({
      type: 'player-action',
      playerId,
      actionId,
      itemId: result.itemId,
      ...(table ? { objectId: table.objectId, seatIndex: table.seatIndex } : {}),
      at,
    });
    this.sendNeedsSnapshot(ws, fresh, at);
    await Promise.all([
      this.checkpointNeeds(ws, fresh, at),
      this.ownerOf(fresh) && getRecipe(result.itemId)
        ? this.kitchen.leavePlate({ socket: ws, attachment: fresh }, uid, orderId)
        : null,
    ]);
  }

  /**
   * Other tabs of the same account in this room share the row: they get the restore too, so their
   * next save cannot overwrite it with the pre-consume value.
   */
  private restoreOtherTabs(
    ws: WebSocket,
    uid: string,
    { need, amount }: NeedRestore,
    at: number,
  ): void {
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws) continue;
      const sibling = this.readAttachment(other);
      if (sibling?.authUid !== uid || sibling.needs?.status !== 'ready') continue;
      sibling.needs = withRestore(sibling.needs, need, amount, at);
      other.serializeAttachment(sibling);
      this.sendNeedsSnapshot(other, sibling, at);
    }
  }

  /** Everybody who has joined, with their state as it is now. */
  private members(): { socket: WebSocket; attachment: SocketAttachment }[] {
    return this.ctx.getWebSockets().flatMap((socket) => {
      const attachment = this.readAttachment(socket);
      return attachment?.player ? [{ socket, attachment }] : [];
    });
  }

  private players(): PlayerState[] {
    return this.members().map(({ attachment }) => attachment.player!);
  }

  /**
   * Derives seat occupancy and seated positions from the socket attachments,
   * so no in-memory map can drift or vanish when the Durable Object hibernates.
   */
  private seatedObstacles(excludePlayerId?: string): (SeatedState & { playerId: string })[] {
    const seats: (SeatedState & { playerId: string })[] = [];
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (!attachment?.player || !attachment.seat) continue;
      if (attachment.player.id === excludePlayerId) continue;
      seats.push({ ...attachment.seat, playerId: attachment.player.id });
    }
    return seats;
  }

  private spawnPoint(world: WorldDefinition, entryId?: string): { x: number; z: number } {
    const entry = getWorldEntry(world, entryId);
    // Indoors only the spot itself is kept free of furniture.
    if (world.id === 'house') return { ...entry.position };
    const index = this.ctx.getWebSockets().length;
    const angle = ((index % 8) / 8) * Math.PI * 2;
    return {
      x: entry.position.x + Math.cos(angle) * 0.8,
      z: entry.position.z + Math.sin(angle) * 0.8,
    };
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The socket may have closed between frames. Close handlers clean up.
    }
  }

  private sendError(ws: WebSocket, code: string, message: string): void {
    this.send(ws, { type: 'error', code, message });
  }

  private broadcast(message: ServerMessage, except?: WebSocket): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === except) continue;
      const attachment = this.readAttachment(socket);
      if (!attachment?.player) continue;
      this.send(socket, message);
    }
  }
}

function normalizeRotation(rotation: number): number {
  return Math.atan2(Math.sin(rotation), Math.cos(rotation));
}
