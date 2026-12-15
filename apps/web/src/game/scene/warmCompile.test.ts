import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { WARM_COMPILE_REVEAL_MS, warmCompileSubtree, type WarmCompileDeps } from './warmCompile';

function fakeTimers() {
  const timers = new Map<number, () => void>();
  let next = 1;
  const deps: Pick<WarmCompileDeps, 'setTimer' | 'clearTimer'> = {
    setTimer: (callback) => {
      const id = next++;
      timers.set(id, callback);
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
  };
  return { deps, fire: () => [...timers.values()].forEach((callback) => callback()), timers };
}

describe('warmCompileSubtree (TASK-049)', () => {
  it('hides the subtree until its programs are linked', async () => {
    const subtree = new Group();
    let finish: () => void = () => undefined;
    const compile = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { deps, timers } = fakeTimers();

    warmCompileSubtree(subtree, { ...deps, compile });
    expect(compile).toHaveBeenCalledWith(subtree);
    expect(subtree.visible).toBe(false);

    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(subtree.visible).toBe(true);
    expect(timers.size).toBe(0);
  });

  it('reveals the subtree after the timeout even if the compile never settles', () => {
    const subtree = new Group();
    const { deps, fire } = fakeTimers();
    const setTimer = vi.fn(deps.setTimer);

    warmCompileSubtree(subtree, { ...deps, setTimer, compile: () => new Promise(() => undefined) });
    expect(setTimer).toHaveBeenCalledWith(expect.any(Function), WARM_COMPILE_REVEAL_MS);
    fire();
    expect(subtree.visible).toBe(true);
  });

  it('reveals at once when the compile throws, and cancel restores visibility', () => {
    const failing = new Group();
    const { deps } = fakeTimers();
    warmCompileSubtree(failing, {
      ...deps,
      compile: () => {
        throw new Error('context lost');
      },
    });
    expect(failing.visible).toBe(true);

    const cancelled = new Group();
    const cancel = warmCompileSubtree(cancelled, {
      ...deps,
      compile: () => new Promise(() => undefined),
    });
    expect(cancelled.visible).toBe(false);
    cancel();
    expect(cancelled.visible).toBe(true);
  });
});
