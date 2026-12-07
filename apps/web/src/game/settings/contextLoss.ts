/**
 * Pure WebGL context lifecycle logic for `WebGLContextGuard`.
 *
 * The module has no React, R3F, or DOM dependency, so the race-sensitive
 * generation/cancellation rules are unit-testable: duplicate loss/restore
 * events, a second loss during a scheduled reveal, stale frame callbacks, and
 * unmount cleanup.
 *
 * Contract:
 * - A loss hides the presentation immediately and invalidates any pending
 *   reveal chain.
 * - A restoration increments the recovery revision once, then keeps the
 *   presentation hidden until the context reports not lost for two subsequent
 *   animation frames.
 * - A duplicate restoration without an intervening loss is ignored, so it
 *   cannot create a second revision or callback chain.
 */

export const CONTEXT_LOST_CLASS = 'scene-canvas--context-lost';

export interface ContextLifecycleScheduler {
  requestFrame(callback: () => void): number;
  cancelFrame(handle: number): void;
}

export interface ContextLifecycleSnapshot {
  lost: boolean;
  hidden: boolean;
  revision: number;
}

export interface ContextLifecycleOptions {
  scheduler: ContextLifecycleScheduler;
  /** Reads the live WebGL context loss flag. */
  isContextLost: () => boolean;
  /** Applies or removes the non-animated hidden presentation class. */
  onHiddenChange: (hidden: boolean) => void;
  /** Called once per accepted restoration with the new revision. */
  onRestored: (revision: number) => void;
}

export interface ContextLifecycle {
  handleLoss(): void;
  handleRestore(): void;
  /** Reconciles inherited DOM/context state on mount. */
  sync(hiddenOnCanvas: boolean): void;
  dispose(): void;
  getSnapshot(): ContextLifecycleSnapshot;
}

export function createContextLifecycle(options: ContextLifecycleOptions): ContextLifecycle {
  const { scheduler, isContextLost, onHiddenChange, onRestored } = options;

  const state: ContextLifecycleSnapshot = { lost: false, hidden: false, revision: 0 };
  let generation = 0;
  let disposed = false;
  const pendingFrames = new Set<number>();

  function cancelPendingFrames(): void {
    for (const handle of pendingFrames) {
      scheduler.cancelFrame(handle);
    }
    pendingFrames.clear();
  }

  function setHidden(hidden: boolean): void {
    if (state.hidden === hidden) return;
    state.hidden = hidden;
    onHiddenChange(hidden);
  }

  /**
   * Schedules two animation frames that reveal the canvas only while the
   * context reports not lost. Every callback is bound to the generation it was
   * scheduled under, so a loss (or dispose) invalidates it even if a scheduler
   * still executes a canceled callback.
   */
  function scheduleReveal(): void {
    if (disposed) return;
    const scheduledGeneration = generation;

    const frame = (onValid: () => void) => {
      let handle = 0;
      handle = scheduler.requestFrame(() => {
        pendingFrames.delete(handle);
        if (disposed || scheduledGeneration !== generation) return;
        if (isContextLost()) {
          state.lost = true;
          setHidden(true);
          return;
        }
        onValid();
      });
      pendingFrames.add(handle);
    };

    frame(() => {
      frame(() => {
        setHidden(false);
      });
    });
  }

  function handleLoss(): void {
    if (disposed) return;
    generation += 1;
    cancelPendingFrames();
    state.lost = true;
    setHidden(true);
  }

  function handleRestore(): void {
    if (disposed || !state.lost) return;
    state.lost = false;
    state.revision += 1;
    onRestored(state.revision);
    scheduleReveal();
  }

  function sync(hiddenOnCanvas: boolean): void {
    if (disposed) return;
    if (isContextLost()) {
      generation += 1;
      cancelPendingFrames();
      state.lost = true;
      setHidden(true);
      return;
    }
    if (hiddenOnCanvas) {
      state.lost = false;
      setHidden(true);
      scheduleReveal();
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    generation += 1;
    cancelPendingFrames();
    setHidden(false);
  }

  function getSnapshot(): ContextLifecycleSnapshot {
    return { ...state };
  }

  return { handleLoss, handleRestore, sync, dispose, getSnapshot };
}
