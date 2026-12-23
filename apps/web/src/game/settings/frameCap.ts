/**
 * Frame-rate cap of the 3D canvases (TASK-075).
 *
 * The browser only offers frames at the refresh rate of the screen, so the cap decides which of
 * them are drawn. Pure except for `requestAnimationFrame` in `onceSceneDrawn`.
 */

/** Most frames per second a canvas draws. */
export const MAX_FPS = 30;

/** A refresh this close to the due time counts as on time: timestamps are rounded and jitter. */
const TOLERANCE_MS = 1;

/**
 * Picks the refreshes to draw. The due time advances by whole intervals, so screens whose refresh
 * rate is not a multiple of the cap (75, 100, 144 Hz) still average the cap instead of less. A
 * refresh within the tolerance restarts the count, so a 59.94 Hz screen never builds up a drift
 * that would end in one short frame.
 */
export class FrameGate {
  private readonly intervalMs: number;
  private dueAt: number | null = null;

  constructor(maxFps: number) {
    this.intervalMs = maxFps > 0 ? 1000 / maxFps : 0;
  }

  /** True when the refresh at `nowMs` has to be drawn. */
  accept(nowMs: number): boolean {
    if (this.intervalMs === 0) return true;
    const late = this.dueAt === null ? 0 : nowMs - this.dueAt;
    if (late < -TOLERANCE_MS) return false;
    const restart = late <= TOLERANCE_MS || late >= this.intervalMs;
    this.dueAt = (restart ? nowMs : nowMs - late) + this.intervalMs;
    return true;
  }
}

/** `?fpsCap=0` removes the cap, so benchmarks can measure what the machine is able to draw. */
export function parseMaxFps(search: string): number {
  return new URLSearchParams(search).get('fpsCap') === '0' ? 0 : MAX_FPS;
}

/** Longer than any gap between two drawn frames of a machine that keeps up. */
const SCENE_DRAWN_MS = 1500 / MAX_FPS;

/**
 * Calls back once the scene had time to draw a frame, which one `requestAnimationFrame` no longer
 * guarantees. Returns a cancel function.
 */
export function onceSceneDrawn(callback: () => void): () => void {
  let startedAt: number | null = null;
  let handle = 0;
  const tick = (now: number) => {
    startedAt ??= now;
    if (now - startedAt >= SCENE_DRAWN_MS) callback();
    else handle = window.requestAnimationFrame(tick);
  };
  handle = window.requestAnimationFrame(tick);
  return () => window.cancelAnimationFrame(handle);
}
