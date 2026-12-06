import {
  PLAYER_START,
  PLAYER_SPEED,
  ROOM_LIMITS,
  RUN_SPEED,
  canSendEmote,
  clampMoveStep,
  moveBudgetSeconds,
  moveWithCollision,
} from '@the-simsis/game-config';
import type { PlayerState, ServerMessage } from '@the-simsis/game-types';
import { PROTOCOL_VERSION } from '@the-simsis/game-types';
import { parseClientMessage } from '@the-simsis/validation';
import { DurableObject } from 'cloudflare:workers';
import type { GameServerEnv } from '../env';

interface SocketAttachment {
  playerId: string;
  roomId: string;
  player: PlayerState | null;
  lastMoveAt: number;
  lastChatAt: number;
  lastEmoteAt: number;
  moveTokens: number;
  moveTokensUpdatedAt: number;
}

const MAX_WIRE_MESSAGE_BYTES = 8 * 1024;
const textEncoder = new TextEncoder();

export class PlazaRoom extends DurableObject<GameServerEnv> {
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

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);

    const attachment: SocketAttachment = {
      playerId: crypto.randomUUID(),
      roomId,
      player: null,
      lastMoveAt: 0,
      lastChatAt: 0,
      lastEmoteAt: 0,
      moveTokens: ROOM_LIMITS.maxMoveMessagesPerSecond,
      moveTokensUpdatedAt: 0,
    };
    server.serializeAttachment(attachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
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

    if (textEncoder.encode(message).byteLength > MAX_WIRE_MESSAGE_BYTES) {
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

        const spawn = this.spawnPoint();
        const player: PlayerState = {
          id: attachment.playerId,
          name: parsed.name,
          appearance: parsed.appearance,
          position: spawn,
          rotation: 0.35,
          moving: false,
        };

        attachment.player = player;
        attachment.lastMoveAt = Date.now();
        attachment.lastEmoteAt = 0;
        attachment.moveTokens = ROOM_LIMITS.maxMoveMessagesPerSecond;
        attachment.moveTokensUpdatedAt = attachment.lastMoveAt;
        ws.serializeAttachment(attachment);

        const others = this.players().filter((entry) => entry.id !== player.id);
        this.send(ws, {
          type: 'welcome',
          selfId: player.id,
          roomId: attachment.roomId,
          players: [...others, player],
        });
        this.broadcast({ type: 'player-joined', player }, ws);
        return;
      }

      case 'move': {
        if (!attachment.player) return;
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
        const next = moveWithCollision(current, target.x - current.x, target.z - current.z);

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

      case 'ping': {
        this.send(ws, { type: 'pong', timestamp: parsed.timestamp });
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
      attachment.player = null;
      ws.serializeAttachment(attachment);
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
    return attachment;
  }

  private players(): PlayerState[] {
    const players: PlayerState[] = [];
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (attachment?.player) players.push(attachment.player);
    }
    return players;
  }

  private spawnPoint(): { x: number; z: number } {
    const index = this.ctx.getWebSockets().length;
    const angle = ((index % 8) / 8) * Math.PI * 2;
    return {
      x: PLAYER_START.x + Math.cos(angle) * 0.8,
      z: PLAYER_START.z + Math.sin(angle) * 0.8,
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

function normalizeRotation(rotation: number): number {
  return Math.atan2(Math.sin(rotation), Math.cos(rotation));
}
