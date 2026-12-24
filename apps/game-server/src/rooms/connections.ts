import { ROOM_LIMITS } from '@the-simsis/game-config';
import { takeToken, type TokenBucket, type TokenLimit } from './tokenBucket';

const MESSAGE_LIMIT: TokenLimit = {
  capacity: ROOM_LIMITS.messageBurst,
  perSecond: ROOM_LIMITS.maxMessagesPerSecond,
};

/**
 * How much each connection says (TASK-080), in memory. A room forgets it when it hibernates, a few
 * seconds after the last message: what it does not remember counts from when it woke up.
 */
export class Connections {
  private readonly heard = new WeakMap<WebSocket, TokenBucket>();
  private readonly closed = new WeakSet<WebSocket>();
  private readonly awakeSince = Date.now();

  /** Counts from now the silence of a connection that has just opened. */
  opened(socket: WebSocket, now: number): void {
    this.heard.set(socket, { tokens: MESSAGE_LIMIT.capacity, updatedAt: now });
  }

  /** Whether one more message is within the limit. Every message counts, also the ones refused. */
  accepts(socket: WebSocket, now: number): boolean {
    const full = { tokens: MESSAGE_LIMIT.capacity, updatedAt: now };
    const { allowed, bucket } = takeToken(this.heard.get(socket) ?? full, MESSAGE_LIMIT, now);
    this.heard.set(socket, bucket);
    return allowed;
  }

  isSilent(socket: WebSocket, now: number): boolean {
    const last = this.heard.get(socket)?.updatedAt ?? this.awakeSince;
    return now - last > ROOM_LIMITS.silentSocketMs;
  }

  /** Closes it once. What was already on its way from it is no longer listened to. */
  close(socket: WebSocket, code: number, reason: string): void {
    if (this.closed.has(socket)) return;
    this.closed.add(socket);
    socket.close(code, reason);
  }

  isClosed(socket: WebSocket): boolean {
    return this.closed.has(socket);
  }
}
