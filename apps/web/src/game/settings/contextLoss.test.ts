import { describe, expect, it } from 'vitest';
import { createContextLifecycle, type ContextLifecycleScheduler } from './contextLoss';

interface FrameHandle {
  readonly handle: number;
  readonly callback: () => void;
  canceled: boolean;
}

function createScheduler() {
  let nextHandle = 0;
  const frames: FrameHandle[] = [];

  const scheduler: ContextLifecycleScheduler = {
    requestFrame: (callback) => {
      nextHandle += 1;
      const frame: FrameHandle = { handle: nextHandle, callback, canceled: false };
      frames.push(frame);
      return frame.handle;
    },
    cancelFrame: (handle) => {
      const frame = frames.find((entry) => entry.handle === handle);
      if (frame) frame.canceled = true;
    },
  };

  return {
    scheduler,
    /** Runs the next queued live callback; canceled frames are skipped. */
    runNextLive(): boolean {
      while (frames.length > 0) {
        const frame = frames.shift();
        if (!frame) return false;
        if (!frame.canceled) {
          frame.callback();
          return true;
        }
      }
      return false;
    },
    /** Runs every queued callback, including canceled ones (stale execution). */
    runAllIncludingCanceled(): void {
      const queued = frames.splice(0, frames.length);
      for (const frame of queued) frame.callback();
    },
    liveCount(): number {
      return frames.filter((frame) => !frame.canceled).length;
    },
    totalCount(): number {
      return frames.length;
    },
  };
}

function setup(initialLost = false) {
  const harness = createScheduler();
  let contextLost = initialLost;
  let hidden = false;
  const hiddenChanges: boolean[] = [];
  const revisions: number[] = [];
  const lifecycle = createContextLifecycle({
    scheduler: harness.scheduler,
    isContextLost: () => contextLost,
    onHiddenChange: (value) => {
      hidden = value;
      hiddenChanges.push(value);
    },
    onRestored: (revision) => {
      revisions.push(revision);
    },
  });

  return {
    ...harness,
    lifecycle,
    hiddenChanges,
    revisions,
    isHidden: () => hidden,
    setContextLost: (value: boolean) => {
      contextLost = value;
    },
  };
}

describe('context lifecycle', () => {
  it('hides on loss and reveals only after two valid frames', () => {
    const test = setup();

    test.lifecycle.handleLoss();
    expect(test.isHidden()).toBe(true);
    expect(test.hiddenChanges).toEqual([true]);
    expect(test.revisions).toEqual([]);

    test.lifecycle.handleRestore();
    expect(test.revisions).toEqual([1]);
    expect(test.isHidden()).toBe(true);

    expect(test.runNextLive()).toBe(true);
    expect(test.isHidden()).toBe(true);

    expect(test.runNextLive()).toBe(true);
    expect(test.isHidden()).toBe(false);
    expect(test.hiddenChanges).toEqual([true, false]);
  });

  it('ignores duplicate loss events without duplicate chains or revisions', () => {
    const test = setup();

    test.lifecycle.handleLoss();
    test.lifecycle.handleLoss();
    test.lifecycle.handleLoss();
    expect(test.totalCount()).toBe(0);
    expect(test.revisions).toEqual([]);

    test.lifecycle.handleRestore();
    expect(test.revisions).toEqual([1]);
    expect(test.totalCount()).toBe(1);

    // A duplicate restore before the reveal must not start a second chain.
    test.lifecycle.handleRestore();
    expect(test.revisions).toEqual([1]);
    expect(test.totalCount()).toBe(1);
  });

  it('cancels a pending reveal when a second loss arrives', () => {
    const test = setup();

    test.lifecycle.handleLoss();
    test.lifecycle.handleRestore();
    expect(test.totalCount()).toBe(1);
    test.runNextLive();
    expect(test.totalCount()).toBe(1);

    test.lifecycle.handleLoss();
    expect(test.liveCount()).toBe(0);
    expect(test.isHidden()).toBe(true);

    // The canceled second frame must not reveal the canvas.
    test.runAllIncludingCanceled();
    expect(test.isHidden()).toBe(true);
    expect(test.revisions).toEqual([1]);

    test.setContextLost(false);
    test.lifecycle.handleRestore();
    expect(test.revisions).toEqual([1, 2]);
    test.runNextLive();
    test.runNextLive();
    expect(test.isHidden()).toBe(false);
  });

  it('does not reveal when the context reports lost inside a frame', () => {
    const test = setup();

    test.lifecycle.handleLoss();
    test.lifecycle.handleRestore();
    test.setContextLost(true);
    expect(test.runNextLive()).toBe(true);
    expect(test.isHidden()).toBe(true);
    expect(test.totalCount()).toBe(0);
  });

  it('invalidates stale callbacks after a loss and after dispose', () => {
    const stale = setup();
    stale.lifecycle.handleLoss();
    stale.lifecycle.handleRestore();
    const staleChain = stale.totalCount();
    stale.lifecycle.handleLoss();
    stale.runAllIncludingCanceled();
    expect(stale.isHidden()).toBe(true);
    expect(staleChain).toBeGreaterThan(0);

    const disposed = setup();
    disposed.lifecycle.handleLoss();
    disposed.lifecycle.handleRestore();
    disposed.lifecycle.dispose();
    disposed.runAllIncludingCanceled();
    expect(disposed.isHidden()).toBe(false);
    expect(disposed.revisions).toEqual([1]);
  });

  it('reconciles an inherited hidden canvas through the valid-context path', () => {
    const test = setup();

    test.lifecycle.sync(true);
    expect(test.revisions).toEqual([]);
    expect(test.isHidden()).toBe(true);
    test.runNextLive();
    test.runNextLive();
    expect(test.isHidden()).toBe(false);

    const lost = setup(true);
    lost.lifecycle.sync(false);
    expect(lost.isHidden()).toBe(true);
    expect(lost.revisions).toEqual([]);
    expect(lost.totalCount()).toBe(0);
  });

  it('keeps one accepted revision per loss/restore pair', () => {
    const test = setup();

    for (let cycle = 0; cycle < 3; cycle += 1) {
      test.lifecycle.handleLoss();
      test.lifecycle.handleRestore();
      test.runNextLive();
      test.runNextLive();
    }

    expect(test.revisions).toEqual([1, 2, 3]);
    expect(test.isHidden()).toBe(false);
  });
});
