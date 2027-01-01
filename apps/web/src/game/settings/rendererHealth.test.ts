import { describe, expect, it } from 'vitest';
import { HEALTH_KEY, RendererHealth, WEBGL_MEMORY_MS } from './rendererHealth';

/** A browser whose tabs share the storage and the locks. */
function browser() {
  const saved = new Map<string, string>();
  const locks = new Set<string>();
  let now = 1000;
  const open = () => {
    const own: string[] = [];
    let onChange: (isShown: boolean) => void = () => undefined;
    const health = new RendererHealth({
      storage: () => ({
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => void saved.set(key, value),
      }),
      now: () => now,
      locks: {
        query: () => Promise.resolve({ held: [...locks].map((name) => ({ name })) }),
        request: (name: string, _: LockOptions, callback: (lock: unknown) => unknown) => {
          if (locks.has(name)) return Promise.resolve(callback(null));
          locks.add(name);
          own.push(name);
          return Promise.resolve(callback({ name }));
        },
      } as unknown as Pick<LockManager, 'request' | 'query'>,
      watchPage: (listener) => {
        onChange = listener;
      },
      isShown: () => true,
    });
    const die = () => own.forEach((name) => locks.delete(name));
    return {
      health,
      /** The tab dies while it is on screen. */
      crash: die,
      hide: () => onChange(false),
      show: () => onChange(true),
      leave: () => {
        onChange(false);
        die();
      },
    };
  };
  return { open, saved, wait: (ms: number) => (now += ms) };
}

describe('memory of WebGPU failures', () => {
  it('uses WebGL for a week after two failed sessions in a row', async () => {
    const { open, wait } = browser();
    for (let visit = 0; visit < 2; visit += 1) {
      const tab = open();
      (await tab.health.begin())!.fail();
      tab.leave();
    }
    expect(await open().health.begin()).toBeNull();
    wait(WEBGL_MEMORY_MS - 1);
    expect(await open().health.begin()).toBeNull();
    wait(1);
    expect(await open().health.begin()).not.toBeNull();
  });

  it('forgives a failure when the next session works', async () => {
    const { open } = browser();
    for (const fails of [true, false, true]) {
      const tab = open();
      const session = await tab.health.begin();
      if (fails) session!.fail();
      tab.leave();
    }
    expect(await open().health.begin()).not.toBeNull();
  });

  it('counts a tab that died while it was drawing', async () => {
    const { open } = browser();
    for (let visit = 0; visit < 2; visit += 1) {
      const tab = open();
      expect(await tab.health.begin()).not.toBeNull();
      tab.crash();
    }
    expect(await open().health.begin()).toBeNull();
  });

  it('does not count a tab that is still open, nor one closed in the background', async () => {
    const { open } = browser();
    await open().health.begin();
    await open().health.begin();
    const hidden = open();
    await hidden.health.begin();
    hidden.hide();
    hidden.crash();
    expect(await open().health.begin()).not.toBeNull();
  });

  it('marks the tab again when it comes back to the screen', async () => {
    const { open, saved } = browser();
    const tab = open();
    await tab.health.begin();
    tab.hide();
    expect(JSON.parse(saved.get(HEALTH_KEY)!).open).toEqual([]);
    tab.show();
    expect(JSON.parse(saved.get(HEALTH_KEY)!).open).toEqual([1]);
  });

  it('starts when the storage was cleared, or two tabs open at once, beside an open tab', async () => {
    const { open, saved } = browser();
    await open().health.begin();
    saved.clear();
    expect(await open().health.begin()).not.toBeNull();
    expect(JSON.parse(saved.get(HEALTH_KEY)!).sessions).toBe(2);
    const both = await Promise.all([open().health.begin(), open().health.begin()]);
    expect(both).not.toContain(null);
  });

  it('ignores what a start that was replaced says later', async () => {
    const { open, saved } = browser();
    const { health } = open();
    const replaced = (await health.begin())!;
    await health.begin();
    replaced.fail();
    replaced.close();
    expect(JSON.parse(saved.get(HEALTH_KEY)!)).toMatchObject({ open: [1], lastFailed: null });
  });

  it('ignores a date that is further away than a week', async () => {
    const { open, saved } = browser();
    saved.set(HEALTH_KEY, JSON.stringify({ webglUntil: 10 * WEBGL_MEMORY_MS }));
    expect(await open().health.begin()).not.toBeNull();
  });

  it('counts two failures of the same page once', async () => {
    const { open } = browser();
    const { health } = open();
    (await health.begin())!.fail();
    (await health.begin())!.fail();
    expect(await health.begin()).not.toBeNull();
  });

  it('forgets everything when the player chooses an engine', async () => {
    const { open } = browser();
    for (let visit = 0; visit < 2; visit += 1) (await open().health.begin())!.fail();
    const tab = open();
    expect(await tab.health.begin()).toBeNull();
    tab.health.forget();
    expect(await tab.health.begin()).not.toBeNull();
  });

  it('still counts a tab that dies after the player chose between Automatic and WebGPU', async () => {
    const { open } = browser();
    for (let visit = 0; visit < 2; visit += 1) {
      const tab = open();
      expect(await tab.health.begin()).not.toBeNull();
      if (visit === 0) tab.health.forget();
      tab.crash();
    }
    expect(await open().health.begin()).toBeNull();
  });

  it('does not count a tab that dies after the player chose WebGL', async () => {
    const { open } = browser();
    for (let visit = 0; visit < 2; visit += 1) {
      const tab = open();
      expect(await tab.health.begin()).not.toBeNull();
      tab.health.close();
      tab.crash();
    }
    expect(await open().health.begin()).not.toBeNull();
  });

  it('works without storage and with a damaged record', async () => {
    const { open, saved } = browser();
    saved.set(HEALTH_KEY, 'null');
    expect(await open().health.begin()).not.toBeNull();
    const blocked = new RendererHealth({
      storage: () => {
        throw new Error('blocked');
      },
      now: () => 0,
      watchPage: () => undefined,
      isShown: () => true,
    });
    const session = await blocked.begin();
    expect(() => session!.fail()).not.toThrow();
  });
});
