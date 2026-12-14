/**
 * Tiny bridge between the room socket and the world UI. The socket reports what
 * the server decided (a teleport to the shop exit, or a refusal); the shop and
 * travel flows wait on it without importing the socket's internals.
 */
export type WorldEvent =
  | { type: 'self-teleport' }
  | { type: 'shop-exit-error'; code: 'shop-too-far' | 'invalid-shop' | 'action-rate-limited' };

type Listener = (event: WorldEvent) => void;

const listeners = new Set<Listener>();

export function onWorldEvent(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitWorldEvent(event: WorldEvent): void {
  for (const listener of [...listeners]) listener(event);
}
