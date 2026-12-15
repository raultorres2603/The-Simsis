import type { MapId, WorldPortal } from '@the-simsis/game-config';

/** How long a scripted trip may take before the promise rejects. */
export const TRAVEL_HOOK_TIMEOUT_MS = 60_000;

export interface TravelHookDeps {
  /** Map that is loaded now. */
  currentMap(): MapId;
  /** Portals of the map that is loaded now. */
  portals(): readonly WorldPortal[];
  /** The same path a player takes through a door. */
  travel(portal: WorldPortal): Promise<void>;
  /** True once the trip finished: the cover is gone and the map is playable. */
  arrived(): boolean;
  /** Subscribes to world-store changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Resolves after the next rendered frame. */
  nextFrame(): Promise<void>;
  setTimer(callback: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

/**
 * Evidence-only travel for the TASK-048 memory harness. Walks through the
 * current map's portal to `mapId` with `travelThroughPortal` (no shortcut), and
 * resolves after the first frame the target map renders once it is playable.
 * Resolves at once when `mapId` is already loaded; rejects when no door of the
 * current map leads there or the trip exceeds the timeout.
 */
export function createTravelHook(deps: TravelHookDeps) {
  return async function travelTo(mapId: string): Promise<void> {
    if (deps.currentMap() === mapId) return;
    // A trip or shop exit in progress would make travelThroughPortal a no-op.
    if (!deps.arrived()) throw new Error('Another transition is in progress');
    const portal = deps.portals().find((candidate) => candidate.target.map === mapId);
    if (!portal) {
      throw new Error(`No portal from ${deps.currentMap()} to ${mapId}`);
    }

    await new Promise<void>((resolve, reject) => {
      let started = false;
      let done = false;
      let unsubscribe: () => void = () => undefined;
      const timer = deps.setTimer(() => {
        finish(new Error(`Travel to ${mapId} timed out`));
      }, TRAVEL_HOOK_TIMEOUT_MS);

      function finish(error?: Error) {
        if (done) return;
        done = true;
        unsubscribe();
        deps.clearTimer(timer);
        if (error) reject(error);
        else resolve();
      }

      function check() {
        if (!started || done) return;
        if (deps.currentMap() === mapId && deps.arrived()) {
          deps.nextFrame().then(
            () => finish(),
            (error: unknown) => finish(error instanceof Error ? error : new Error(String(error))),
          );
        }
      }

      unsubscribe = deps.subscribe(check);
      deps.travel(portal).then(
        () => {
          started = true;
          check();
        },
        (error: unknown) => finish(error instanceof Error ? error : new Error(String(error))),
      );
    });
  };
}
