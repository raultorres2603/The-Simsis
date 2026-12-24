import {
  ACTIONS,
  CONSUMABLE_RESTORE,
  PLAYER_SPEED,
  ROOM_LIMITS,
  RUN_SPEED,
  SHOP_EXIT_COOLDOWN_MS,
  STARTER_HOME,
  WORK_CHECK_INTERVAL_MS,
  applyHomeChanges,
  buildHouse,
  canSendEmote,
  clampMoveStep,
  clearSpot,
  getInteractableById,
  getSeatExit,
  getSeatPose,
  getWorldEntry,
  homeIssues,
  houseRoomOwner,
  moveBodyToReported,
  moveBudgetSeconds,
  resolveShopExit,
  sameEquipment,
  seatedObstacleCircles,
  stepEntersSeatedCircle,
  structureIssue,
  worldForRoom,
  type ConsumableKind,
  type HomeDesign,
  type House,
  type InteractableObject,
  type WorldDefinition,
} from '@the-simsis/game-config';
import type {
  ActionId,
  HomeSaveClientMessage,
  HomeSaveError,
  PlayerState,
  ServerMessage,
} from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { parseClientMessage } from '@the-simsis/validation';
import { DurableObject } from 'cloudflare:workers';
import { AUTH_UID_HEADER, ACCEPTED_SUBPROTOCOL } from '../auth/socketAuth';
import type { GameServerEnv } from '../env';
import { createEquipmentStoreFromEnv, type EquipmentStore } from '../equipment/equipmentStore';
import { createHomeStoreFromEnv, type HomeLayout, type HomeStore } from '../home/homeStore';
import { createNeedsStoreFromEnv, type NeedsStore } from '../needs/needsStore';
import {
  activityForSeat,
  checkpointDue,
  isSleepingSeat,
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
import {
  EQUIPMENT_REFRESH_BURST,
  createSocketAttachment,
  type SeatedState,
  type SocketAttachment,
} from './attachment';

/** At most one save of the home editor in this time. */
const HOME_SAVE_COOLDOWN_MS = 1000;

const textEncoder = new TextEncoder();

const CONSUME_ERRORS = {
  order_not_found: ['order-not-found', 'Order not found'],
  already_consumed: ['order-consumed', 'Order already consumed'],
  order_expired: ['order-expired', 'Order expired'],
  unknown_kind: ['needs-unavailable', 'Needs are unavailable'],
  unavailable: ['needs-unavailable', 'Needs are unavailable'],
} as const;

export class PlazaRoom extends DurableObject<GameServerEnv> {
  private needsStoreCache: NeedsStore | null | undefined;

  /** Created on first use; null when the server has no service key. */
  private get needsStore(): NeedsStore | null {
    if (this.needsStoreCache === undefined) {
      this.needsStoreCache = createNeedsStoreFromEnv(this.env ?? {});
    }
    return this.needsStoreCache;
  }

  private equipmentStoreCache: EquipmentStore | null | undefined;

  /** Created on first use; null when the server has no service key. */
  private get equipmentStore(): EquipmentStore | null {
    if (this.equipmentStoreCache === undefined) {
      this.equipmentStoreCache = createEquipmentStoreFromEnv(this.env ?? {});
    }
    return this.equipmentStoreCache;
  }

  private workStoreCache: WorkStore | null | undefined;

  /** Created on first use; null when the server has no service key. */
  private get workStore(): WorkStore | null {
    if (this.workStoreCache === undefined) {
      this.workStoreCache = createWorkStoreFromEnv(this.env ?? {});
    }
    return this.workStoreCache;
  }

  private homeStoreCache: HomeStore | null | undefined;

  /** Created on first use; null when the server has no service key. */
  private get homeStore(): HomeStore | null {
    if (this.homeStoreCache === undefined) {
      this.homeStoreCache = createHomeStoreFromEnv(this.env ?? {});
    }
    return this.homeStoreCache;
  }

  /**
   * TASK-076: the furnished home this room simulates; null in any other room and until it is read.
   * Only this room saves the home, so the copy stays true; after hibernation it is read again.
   */
  private home: { readonly house: House; readonly revision: number | null } | null = null;
  private homeDesign: HomeDesign = STARTER_HOME;
  private homeLoad: Promise<void> | null = null;
  private lastHomeSaveAt = 0;
  private savingHome = false;

  /**
   * Newest load per account. In memory on purpose: the object cannot hibernate while a load is
   * pending, and an older answer must never overwrite a newer one.
   */
  /** Per account, the sequence of the newest read that was shown. */
  private readonly equipmentShown = new Map<string, number>();
  private equipmentSequence = 0;

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }

    const roomId = new URL(request.url).pathname.split('/').pop() ?? 'plaza:001';
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= ROOM_LIMITS.maxSocketConnections) {
      return new Response('Room connection limit reached', { status: 503 });
    }

    const pending = sockets.filter((socket) => !this.readAttachment(socket)?.player).length;
    if (pending >= ROOM_LIMITS.maxPendingSockets) {
      return new Response('Too many pending connections', { status: 429 });
    }

    // A home that could not be read is asked for again by whoever comes next.
    if (this.home?.revision === null && this.homeStore) this.home = null;

    const authUid = request.headers.get(AUTH_UID_HEADER) ?? undefined;
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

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

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    // Before anything is read from the socket: other messages may run during the wait.
    const homeOwner = houseRoomOwner(this.readAttachment(ws)?.roomId ?? '');
    if (homeOwner && !this.home) await this.loadHome(homeOwner);

    const attachment = this.readAttachment(ws);
    if (!attachment) {
      this.sendError(ws, 'invalid-session', 'Missing socket state');
      ws.close(4000, 'Invalid session');
      return;
    }

    if (typeof message !== 'string') {
      this.sendError(ws, 'invalid-message', 'Only small JSON text messages are accepted');
      return;
    }

    if (textEncoder.encode(message).byteLength > ROOM_LIMITS.maxMessageBytes) {
      this.sendError(ws, 'invalid-message', 'Only small JSON text messages are accepted');
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse(message);
    } catch {
      this.sendError(ws, 'invalid-json', 'Message is not valid JSON');
      return;
    }

    const parsed = parseClientMessage(payload);
    if (!parsed) {
      this.sendError(ws, 'invalid-message', 'Message failed validation');
      return;
    }

    if (parsed.type !== 'join' && !attachment.player) {
      this.sendError(ws, 'join-required', 'Join the room before sending other messages');
      return;
    }

    // TASK-071: work is counted while playing too. Not awaited: the message must not wait.
    if (attachment.player && Date.now() - attachment.workCheckedAt >= WORK_CHECK_INTERVAL_MS) {
      void this.settleWork(ws, attachment);
    }

    // The room id picked at upgrade time fixes the map; nothing the client
    // sends later can change which rules apply.
    const world = this.home?.house.world ?? worldForRoom(attachment.roomId);

    switch (parsed.type) {
      case 'join': {
        if (attachment.player) {
          this.sendError(ws, 'already-joined', 'This socket already joined the room');
          return;
        }

        if (parsed.protocolVersion !== PROTOCOL_VERSION) {
          this.sendError(ws, 'protocol-mismatch', 'Client protocol version is not supported');
          ws.close(4001, 'Protocol version mismatch');
          return;
        }

        if (this.players().length >= ROOM_LIMITS.maxPlayers) {
          this.sendError(ws, 'room-full', 'The room has reached its player limit');
          ws.close(4004, 'Room full');
          return;
        }

        const spawn = this.spawnPoint(world, parsed.entry);
        const player: PlayerState = {
          id: attachment.playerId,
          name: parsed.name,
          appearance: parsed.appearance,
          position: spawn,
          rotation: getWorldEntry(world, parsed.entry).rotation,
          moving: false,
        };

        attachment.player = player;
        attachment.lastMoveAt = Date.now();
        attachment.lastEmoteAt = 0;
        attachment.lastActionAt = 0;
        attachment.moveTokens = ROOM_LIMITS.maxMoveMessagesPerSecond;
        attachment.moveTokensUpdatedAt = attachment.lastMoveAt;
        attachment.seat = null;
        // TASK-055: an authenticated player's needs load after the welcome.
        const loadNeeds = Boolean(attachment.authUid && this.needsStore);
        attachment.needs = attachment.authUid
          ? loadNeeds
            ? loadingNeeds(attachment.lastMoveAt)
            : unavailableNeeds(attachment.lastMoveAt)
          : null;
        ws.serializeAttachment(attachment);

        const others = this.players().filter((entry) => entry.id !== player.id);
        this.send(ws, {
          type: 'welcome',
          selfId: player.id,
          roomId: attachment.roomId,
          players: [...others, player],
        });
        this.broadcast({ type: 'player-joined', player }, ws);
        if (this.home?.revision != null) {
          this.send(ws, { type: 'home-layout', revision: this.home.revision });
        }
        // Guests and servers without needs storage get an explicit "unavailable".
        if (!loadNeeds) this.send(ws, needsMessage(attachment.needs, Date.now()));
        const uid = attachment.authUid;
        if (uid) {
          await Promise.all([
            loadNeeds ? this.loadNeeds(ws, player.id, uid) : null,
            this.refreshEquipment(uid),
            this.settleWork(ws, attachment),
          ]);
        }
        return;
      }

      case 'move': {
        if (!attachment.player) return;

        // Seated players are locked to their seat until they send `stand`.
        if (attachment.seat) return;

        const now = Date.now();

        if (!consumeMoveRateLimit(attachment, now)) {
          // Drop excess movement without rebroadcasting it or closing the
          // socket. Serialize so the window counter survives hibernation.
          ws.serializeAttachment(attachment);
          return;
        }

        const running = parsed.running === true;
        const maxSpeed = running ? RUN_SPEED : PLAYER_SPEED;
        const current = attachment.player.position;
        const elapsed = moveBudgetSeconds(attachment.lastMoveAt, now);
        const target = clampMoveStep(current, parsed.position, elapsed, maxSpeed);
        const next = moveBodyToReported(
          current,
          target,
          normalizeRotation(parsed.rotation),
          world.geometry,
        );

        const blockedBySeatedPlayer = this.seatedObstacles(attachment.player.id).some((seat) =>
          seatedObstacleCircles(seat.position, seat.rotation).some((circle) =>
            stepEntersSeatedCircle(current, next, circle, circle.radius),
          ),
        );
        if (blockedBySeatedPlayer) {
          // Keep the previous position and do not broadcast the overlapping
          // step. Advancing the time budget prevents a later large catch-up
          // step from tunnelling through the seated player.
          attachment.lastMoveAt = now;
          ws.serializeAttachment(attachment);
          return;
        }

        attachment.player = {
          ...attachment.player,
          position: next,
          rotation: normalizeRotation(parsed.rotation),
          moving: parsed.moving,
        };
        attachment.lastMoveAt = now;
        ws.serializeAttachment(attachment);

        this.broadcast(
          {
            type: 'player-moved',
            playerId: attachment.player.id,
            position: next,
            rotation: attachment.player.rotation,
            moving: attachment.player.moving,
          },
          ws,
        );
        return;
      }

      case 'profile': {
        if (!attachment.player) return;
        attachment.player = {
          ...attachment.player,
          name: parsed.name,
          appearance: parsed.appearance,
        };
        ws.serializeAttachment(attachment);
        this.broadcast({
          type: 'player-profile',
          playerId: attachment.player.id,
          name: parsed.name,
          appearance: parsed.appearance,
        });
        return;
      }

      case 'chat': {
        if (!attachment.player) return;
        const now = Date.now();

        if (now - attachment.lastChatAt < ROOM_LIMITS.chatCooldownMs) {
          this.sendError(ws, 'rate-limited', 'Please wait before sending another message');
          return;
        }

        attachment.lastChatAt = now;
        ws.serializeAttachment(attachment);
        this.broadcast({
          type: 'chat',
          message: {
            id: crypto.randomUUID(),
            playerId: attachment.player.id,
            author: attachment.player.name,
            text: parsed.text,
            sentAt: now,
          },
        });
        return;
      }

      case 'emote': {
        if (!attachment.player) return;
        const now = Date.now();

        if (isSleepingSeat(attachment.seat)) {
          this.sendError(ws, 'action-busy', 'Wake up first');
          return;
        }

        if (!canSendEmote(attachment.lastEmoteAt, now)) {
          this.sendError(ws, 'emote-rate-limited', 'Please wait before waving again');
          return;
        }

        attachment.lastEmoteAt = now;
        ws.serializeAttachment(attachment);
        this.broadcast({
          type: 'player-emote',
          playerId: attachment.player.id,
          emote: parsed.emote,
          at: now,
        });
        return;
      }

      case 'action': {
        if (!attachment.player) return;
        const now = Date.now();
        const action = ACTIONS[parsed.actionId];
        if (!action) {
          this.sendError(ws, 'invalid-action', 'Unknown action');
          return;
        }
        const execution = action.execution;

        // Rate limits are catalog data. A zero limit is self-limiting: `stand`
        // must be able to release a seat in the same frame as a sit.
        if (
          execution.rateLimitMs > 0 &&
          attachment.lastActionAt > 0 &&
          now - attachment.lastActionAt < execution.rateLimitMs
        ) {
          this.sendError(ws, 'action-rate-limited', 'Please wait before interacting again');
          return;
        }

        // Asleep: only the release (wake up) is accepted.
        if (execution.mode !== 'release' && isSleepingSeat(attachment.seat)) {
          this.sendError(ws, 'action-busy', 'Wake up first');
          return;
        }

        if (execution.mode === 'anchored') {
          if (attachment.seat) {
            this.sendError(ws, 'already-seated', 'You are already seated');
            return;
          }

          const objectId = parsed.objectId;
          const seatIndex = parsed.seatIndex;
          if (objectId === undefined || seatIndex === undefined) {
            this.sendError(ws, 'invalid-object', 'A seat is required for this action');
            return;
          }

          const object = this.findObject(objectId, world);
          const pose = object ? getSeatPose(object, seatIndex, parsed.actionId) : null;
          if (!object || !pose || !object.actions.includes(parsed.actionId)) {
            this.sendError(ws, 'invalid-object', 'Object or seat not found');
            return;
          }

          const occupant = this.seatedObstacles(attachment.player.id).find(
            (seat) => seat.objectId === objectId && seat.seatIndex === seatIndex,
          );
          // While the furniture is being saved, the seat could be about to go.
          if (occupant || this.savingHome) {
            this.sendError(ws, 'seat-occupied', 'Seat is already occupied');
            return;
          }

          const distanceToSeat = Math.hypot(
            attachment.player.position.x - pose.position.x,
            attachment.player.position.z - pose.position.z,
          );
          const distanceToApproach = Math.hypot(
            attachment.player.position.x - pose.approach.x,
            attachment.player.position.z - pose.approach.z,
          );
          if (Math.min(distanceToSeat, distanceToApproach) > execution.maxServerDistance) {
            this.sendError(ws, 'too-far', 'Move closer to the seat');
            return;
          }

          attachment.seat = {
            actionId: parsed.actionId,
            objectId,
            seatIndex,
            position: pose.position,
            rotation: pose.rotation,
          };
          attachment.player = {
            ...attachment.player,
            position: pose.position,
            rotation: pose.rotation,
            moving: false,
          };
          attachment.lastActionAt = now;
          attachment.lastMoveAt = now;
          if (attachment.needs) {
            attachment.needs = withActivity(attachment.needs, execution.needsActivity, now);
          }
          ws.serializeAttachment(attachment);

          this.broadcast({
            type: 'player-action',
            playerId: attachment.player.id,
            actionId: parsed.actionId,
            objectId,
            seatIndex,
            at: now,
          });
          this.sendNeedsSnapshot(ws, attachment, now);
          return;
        }

        if (execution.mode === 'release') {
          if (!attachment.seat) {
            this.sendError(ws, 'not-seated', 'You are not seated');
            return;
          }

          const seat = attachment.seat;
          const object = this.findObject(seat.objectId, world);
          const pose = object ? getSeatPose(object, seat.seatIndex, seat.actionId) : null;
          const exit = object ? getSeatExit(object, seat.seatIndex) : null;
          if (pose && exit) {
            attachment.player = {
              ...attachment.player,
              position: exit,
              rotation: pose.approachRotation,
              moving: false,
            };
          }
          attachment.seat = null;
          attachment.lastActionAt = now;
          attachment.lastMoveAt = now;
          if (attachment.needs) {
            attachment.needs = withActivity(attachment.needs, 'none', now);
          }
          ws.serializeAttachment(attachment);

          this.broadcast({
            type: 'player-action',
            playerId: attachment.player.id,
            actionId: parsed.actionId,
            objectId: seat.objectId,
            seatIndex: seat.seatIndex,
            at: now,
          });
          this.sendNeedsSnapshot(ws, attachment, now);
          // Recovery just ended: persist it so a reload keeps the energy. Throttled so a
          // sit/stand loop cannot turn into a write per release; close always saves.
          if (releaseCheckpointDue(attachment.needs, now)) {
            await this.checkpointNeeds(ws, attachment, now);
          }
          return;
        }

        if (execution.consumes) {
          await this.consumeItem(
            ws,
            attachment,
            parsed.actionId,
            execution.consumes,
            parsed.orderId,
            now,
          );
          return;
        }

        // Cosmetic overlays are accepted and broadcast; seat rules only apply
        // to anchored and release actions. Chat-triggered talk never travels
        // through here.
        attachment.lastActionAt = now;
        ws.serializeAttachment(attachment);
        this.broadcast({
          type: 'player-action',
          playerId: attachment.player.id,
          actionId: parsed.actionId,
          ...(parsed.objectId !== undefined ? { objectId: parsed.objectId } : {}),
          ...(parsed.seatIndex !== undefined ? { seatIndex: parsed.seatIndex } : {}),
          at: now,
        });
        return;
      }

      case 'shop-exit': {
        if (!attachment.player) return;
        const now = Date.now();

        if (attachment.lastActionAt > 0 && now - attachment.lastActionAt < SHOP_EXIT_COOLDOWN_MS) {
          this.sendError(ws, 'action-rate-limited', 'Please wait before interacting again');
          return;
        }

        const exit = resolveShopExit(world, parsed.shopId, attachment.player.position);
        if (!exit.ok) {
          // `shop-too-far`, not `too-far`: the latter makes the client send `stand`.
          this.sendError(
            ws,
            exit.code === 'too-far' ? 'shop-too-far' : 'invalid-shop',
            exit.code === 'too-far' ? 'Move closer to the shop counter' : 'Shop not found',
          );
          return;
        }

        attachment.player = {
          ...attachment.player,
          position: exit.position,
          rotation: exit.rotation,
          moving: false,
        };
        attachment.lastActionAt = now;
        attachment.lastMoveAt = now;
        ws.serializeAttachment(attachment);

        // Sent to every socket including the sender: a `player-moved` for your
        // own id is the authoritative teleport.
        this.broadcast({
          type: 'player-moved',
          playerId: attachment.player.id,
          position: exit.position,
          rotation: exit.rotation,
          moving: false,
        });
        return;
      }

      case 'equipment-changed': {
        if (!attachment.player || !attachment.authUid) return;
        const allowed = consumeEquipmentRateLimit(attachment, Date.now());
        ws.serializeAttachment(attachment);
        if (allowed) await this.refreshEquipment(attachment.authUid);
        return;
      }

      case 'home-save': {
        await this.saveHome(ws, attachment, parsed);
        return;
      }

      case 'ping': {
        this.send(ws, { type: 'pong', timestamp: parsed.timestamp });
        // Pings arrive every few seconds, so they pace the owner snapshot and
        // the periodic checkpoint without any timer or alarm.
        const needs = attachment.needs;
        if (!attachment.player || !needs || needs.status !== 'ready') return;
        const now = Date.now();
        if (snapshotDue(needs, now)) this.sendNeedsSnapshot(ws, attachment, now);
        if (checkpointDue(needs, now)) await this.checkpointNeeds(ws, attachment, now);
        return;
      }
    }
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
    const attachment = this.readAttachment(ws);
    if (attachment?.player) {
      this.broadcast({ type: 'player-left', playerId: attachment.player.id }, ws);
      const needs = attachment.needs;
      const uid = attachment.authUid;
      attachment.player = null;
      attachment.seat = null;
      attachment.needs = null;
      ws.serializeAttachment(attachment);
      // Recovery stops with the connection; the final values are saved once.
      const store = this.needsStore;
      if (uid && store && needs?.status === 'ready') {
        const final = tickNeeds(needs, Date.now());
        await store.save(uid, final.values, final.tickAt);
      }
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
          activityForSeat(fresh.seat),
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
    if (this.home) return this.home.house.objects.find((object) => object.id === id);
    const found = getInteractableById(id);
    return found?.map === world.id ? found : undefined;
  }

  /** Reads the furniture of this room's home once, however many messages wait for it. */
  private loadHome(owner: string): Promise<void> {
    this.homeLoad ??= (async () => {
      const store = this.homeStore;
      const layout = store ? await store.load(owner) : null;
      if (layout) this.setHome(layout);
      else if (!this.home) {
        // Without a database everyone has the landlord's furniture. After a failed read the flat is
        // empty: the owner can walk but not sit down, and nothing can be saved over the real one.
        this.home = {
          house: buildHouse(store ? { ...STARTER_HOME, items: [] } : STARTER_HOME),
          revision: null,
        };
      }
      this.homeLoad = null;
    })();
    return this.homeLoad;
  }

  private setHome(layout: HomeLayout): void {
    this.homeDesign = layout;
    this.home = { house: buildHouse(layout), revision: layout.revision };
  }

  /**
   * TASK-076: one save of the home editor. The layout is checked here with the shared rules and the
   * money in the database, which also refuses a layout that is not the one checked.
   */
  private async saveHome(
    ws: WebSocket,
    attachment: SocketAttachment,
    { requestId, revision, expectedTotal, changes }: HomeSaveClientMessage,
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
    // The seat could be sold or moved under them.
    if (this.seatedObstacles().length > 0) return reject('seated');

    this.lastHomeSaveAt = now;
    this.savingHome = true;
    try {
      if (this.home?.revision !== revision) await this.loadHome(owner);
      if (this.home?.revision == null) return reject('unavailable');
      // On another revision the database either refuses or repeats the answer of a save already made.
      if (this.home.revision === revision) {
        const next = applyHomeChanges(this.homeDesign, changes);
        if (!next || structureIssue(next.structure) || homeIssues(next).size > 0) {
          return reject('invalid-layout');
        }
      }
      const result = await store.commit(owner, { requestId, revision, expectedTotal, changes });
      if (!result.ok) {
        if (result.code === 'stale-layout') await this.loadHome(owner);
        return reject(result.code);
      }
      this.setHome(result.layout);
      this.clearPlayers();
      this.send(ws, {
        type: 'home-saved',
        requestId,
        revision: result.layout.revision,
        coinsAfter: result.coinsAfter,
        items: [...result.layout.items],
        structure: result.layout.structure,
      });
      this.broadcast({ type: 'home-layout', revision: result.layout.revision }, ws);
    } finally {
      this.savingHome = false;
    }
  }

  /** Moves whoever stands where there is a piece of furniture now. */
  private clearPlayers(): void {
    if (!this.home) return;
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (!attachment?.player) continue;
      const { position, rotation, id } = attachment.player;
      const spot = clearSpot(this.home.house, position, rotation);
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
    attachment: SocketAttachment,
    actionId: ActionId,
    kind: ConsumableKind,
    orderId: string | undefined,
    now: number,
  ): Promise<void> {
    const store = this.needsStore;
    const uid = attachment.authUid;
    const playerId = attachment.player?.id;
    if (!store || !uid || !playerId || attachment.needs?.status !== 'ready') {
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
    const restore = CONSUMABLE_RESTORE[kind];
    if (fresh.needs) fresh.needs = withRestore(fresh.needs, restore.need, restore.amount, at);
    ws.serializeAttachment(fresh);

    // Other tabs of the same account in this room share the row: give them the restore too,
    // so their next save cannot overwrite it with the pre-consume value.
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws) continue;
      const sibling = this.readAttachment(other);
      if (sibling?.authUid !== uid || sibling.needs?.status !== 'ready') continue;
      sibling.needs = withRestore(sibling.needs, restore.need, restore.amount, at);
      other.serializeAttachment(sibling);
      this.sendNeedsSnapshot(other, sibling, at);
    }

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
    await this.checkpointNeeds(ws, fresh, at);
  }

  private players(): PlayerState[] {
    const players: PlayerState[] = [];
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (attachment?.player) players.push(attachment.player);
    }
    return players;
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

function consumeMoveRateLimit(attachment: SocketAttachment, now: number): boolean {
  const capacity = ROOM_LIMITS.maxMoveMessagesPerSecond;
  const refillPerMs = capacity / 1000;
  const tokens = Number.isFinite(attachment.moveTokens) ? attachment.moveTokens : capacity;
  const updatedAt = Number.isFinite(attachment.moveTokensUpdatedAt)
    ? attachment.moveTokensUpdatedAt
    : now;
  const elapsed = Math.max(0, now - updatedAt);

  attachment.moveTokens = Math.min(capacity, tokens + elapsed * refillPerMs);
  attachment.moveTokensUpdatedAt = now;

  if (attachment.moveTokens < 1) return false;

  attachment.moveTokens -= 1;
  return true;
}

function consumeEquipmentRateLimit(attachment: SocketAttachment, now: number): boolean {
  const elapsed = Math.max(0, now - attachment.equipmentTokensUpdatedAt);
  attachment.equipmentTokens = Math.min(
    EQUIPMENT_REFRESH_BURST,
    attachment.equipmentTokens + elapsed / 1000,
  );
  attachment.equipmentTokensUpdatedAt = now;
  if (attachment.equipmentTokens < 1) return false;
  attachment.equipmentTokens -= 1;
  return true;
}

function normalizeRotation(rotation: number): number {
  return Math.atan2(Math.sin(rotation), Math.cos(rotation));
}
