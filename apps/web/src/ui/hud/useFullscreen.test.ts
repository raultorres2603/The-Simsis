import { translations } from '@the-simsis/game-config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FullscreenResult } from './useFullscreen';

interface FullscreenModule {
  getFullscreenSnapshot: () => boolean;
  subscribeFullscreen: (listener: () => void) => () => void;
  toggleFullscreen: () => Promise<FullscreenResult>;
  fullscreenUnavailableMessageKey: (result: FullscreenResult) => 'hud.fullscreenUnavailable' | null;
}

interface FakeRoot {
  requestFullscreen?: () => Promise<void>;
}

interface FakeDocument {
  fullscreenEnabled: boolean;
  fullscreenElement: FakeRoot | null;
  documentElement: FakeRoot;
  exitFullscreen?: () => Promise<void>;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  dispatchFullscreenChange: () => void;
  listenerCount: () => number;
}

interface FakeDocumentOptions {
  fullscreenEnabled?: boolean;
  startFullscreen?: boolean;
  requestFullscreen?: (() => Promise<void>) | undefined;
  exitFullscreen?: (() => Promise<void>) | undefined;
}

function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createFakeDocument(options: FakeDocumentOptions = {}): {
  doc: FakeDocument;
  root: FakeRoot;
} {
  const listeners = new Set<() => void>();

  const requestSource =
    'requestFullscreen' in options ? options.requestFullscreen : () => Promise.resolve();
  const exitSource = 'exitFullscreen' in options ? options.exitFullscreen : () => Promise.resolve();

  const root: FakeRoot = {};
  if (requestSource !== undefined) root.requestFullscreen = vi.fn(requestSource);

  const doc: FakeDocument = {
    fullscreenEnabled: options.fullscreenEnabled ?? true,
    fullscreenElement: null,
    documentElement: root,
    addEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === 'fullscreenchange') listeners.add(listener);
    }),
    removeEventListener: vi.fn((type: string, listener: () => void) => {
      if (type === 'fullscreenchange') listeners.delete(listener);
    }),
    dispatchFullscreenChange: () => {
      for (const listener of [...listeners]) listener();
    },
    listenerCount: () => listeners.size,
  };

  if (exitSource !== undefined) doc.exitFullscreen = vi.fn(exitSource);
  if (options.startFullscreen) doc.fullscreenElement = root;

  return { doc, root };
}

async function loadModule(doc: FakeDocument): Promise<FullscreenModule> {
  vi.stubGlobal('document', doc as unknown as Document);
  vi.resetModules();
  return import('./useFullscreen');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fullscreen store', () => {
  it('seeds the snapshot from the browser state when subscribed', async () => {
    const { doc } = createFakeDocument();
    const fullscreen = await loadModule(doc);

    expect(fullscreen.getFullscreenSnapshot()).toBe(false);
    const unsubscribe = fullscreen.subscribeFullscreen(() => {});
    expect(fullscreen.getFullscreenSnapshot()).toBe(false);
    unsubscribe();
  });

  it('enters only after the browser reports the root element', async () => {
    const request = deferred();
    const { doc, root } = createFakeDocument({ requestFullscreen: () => request.promise });
    const fullscreen = await loadModule(doc);
    const listener = vi.fn();
    const unsubscribe = fullscreen.subscribeFullscreen(listener);
    listener.mockClear();

    const result = fullscreen.toggleFullscreen();

    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(fullscreen.getFullscreenSnapshot()).toBe(false);

    doc.fullscreenElement = root;
    doc.dispatchFullscreenChange();

    expect(fullscreen.getFullscreenSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalled();

    request.resolve();
    await expect(result).resolves.toBe('entered');
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    unsubscribe();
  });

  it('exits through the button after the browser clears the element', async () => {
    const exit = deferred();
    const { doc } = createFakeDocument({
      startFullscreen: true,
      exitFullscreen: () => exit.promise,
    });
    const fullscreen = await loadModule(doc);
    const listener = vi.fn();
    const unsubscribe = fullscreen.subscribeFullscreen(listener);
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);
    listener.mockClear();

    const result = fullscreen.toggleFullscreen();

    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    doc.fullscreenElement = null;
    doc.dispatchFullscreenChange();

    expect(fullscreen.getFullscreenSnapshot()).toBe(false);
    expect(listener).toHaveBeenCalled();

    exit.resolve();
    await expect(result).resolves.toBe('exited');
    expect(fullscreen.getFullscreenSnapshot()).toBe(false);

    unsubscribe();
  });

  it('follows an external Esc exit without an application key handler', async () => {
    const { doc, root } = createFakeDocument();
    const fullscreen = await loadModule(doc);
    const listener = vi.fn();
    const unsubscribe = fullscreen.subscribeFullscreen(listener);

    doc.fullscreenElement = root;
    doc.dispatchFullscreenChange();
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    listener.mockClear();
    doc.fullscreenElement = null;
    doc.dispatchFullscreenChange();

    expect(fullscreen.getFullscreenSnapshot()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(root.requestFullscreen).not.toHaveBeenCalled();

    const registeredTypes = doc.addEventListener.mock.calls.map((call) => call[0]);
    expect(registeredTypes).toEqual(['fullscreenchange']);

    unsubscribe();
  });

  it('adds one listener for many subscribers and removes it with the last', async () => {
    const { doc } = createFakeDocument();
    const fullscreen = await loadModule(doc);
    const first = vi.fn();
    const second = vi.fn();

    const unsubscribeFirst = fullscreen.subscribeFullscreen(first);
    const unsubscribeSecond = fullscreen.subscribeFullscreen(second);

    expect(doc.addEventListener).toHaveBeenCalledTimes(1);
    expect(doc.listenerCount()).toBe(1);

    unsubscribeFirst();
    expect(doc.removeEventListener).not.toHaveBeenCalled();
    expect(doc.listenerCount()).toBe(1);

    unsubscribeSecond();
    expect(doc.removeEventListener).toHaveBeenCalledTimes(1);
    expect(doc.removeEventListener).toHaveBeenCalledWith('fullscreenchange', expect.any(Function));
    expect(doc.listenerCount()).toBe(0);

    doc.fullscreenElement = doc.documentElement;
    doc.dispatchFullscreenChange();
    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('reports unavailable when fullscreen is disabled', async () => {
    const { doc, root } = createFakeDocument({ fullscreenEnabled: false });
    const fullscreen = await loadModule(doc);

    await expect(fullscreen.toggleFullscreen()).resolves.toBe('unavailable');
    expect(root.requestFullscreen).not.toHaveBeenCalled();
    expect(fullscreen.getFullscreenSnapshot()).toBe(false);
  });

  it('reports unavailable when the request method is missing', async () => {
    const { doc } = createFakeDocument({ requestFullscreen: undefined });
    const fullscreen = await loadModule(doc);

    await expect(fullscreen.toggleFullscreen()).resolves.toBe('unavailable');
  });

  it('reports unavailable when the exit method is missing and keeps actual state', async () => {
    const { doc } = createFakeDocument({ startFullscreen: true, exitFullscreen: undefined });
    const fullscreen = await loadModule(doc);
    const unsubscribe = fullscreen.subscribeFullscreen(() => {});

    await expect(fullscreen.toggleFullscreen()).resolves.toBe('unavailable');
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    unsubscribe();
  });

  it('catches synchronous throws and asynchronous rejections', async () => {
    const throwing = createFakeDocument({
      requestFullscreen: () => {
        throw new Error('blocked');
      },
    });
    const syncModule = await loadModule(throwing.doc);
    await expect(syncModule.toggleFullscreen()).resolves.toBe('unavailable');
    expect(throwing.root.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(syncModule.getFullscreenSnapshot()).toBe(false);

    const rejecting = createFakeDocument({
      requestFullscreen: () => Promise.reject(new Error('denied')),
    });
    const asyncModule = await loadModule(rejecting.doc);
    await expect(asyncModule.toggleFullscreen()).resolves.toBe('unavailable');
    expect(rejecting.root.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(asyncModule.getFullscreenSnapshot()).toBe(false);
  });

  it('catches an exit synchronous throw without optimistic state', async () => {
    const { doc } = createFakeDocument({
      startFullscreen: true,
      exitFullscreen: () => {
        throw new Error('blocked');
      },
    });
    const fullscreen = await loadModule(doc);
    const unsubscribe = fullscreen.subscribeFullscreen(() => {});
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    await expect(fullscreen.toggleFullscreen()).resolves.toBe('unavailable');
    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    unsubscribe();
  });

  it('catches an exit rejection without optimistic state', async () => {
    const { doc } = createFakeDocument({
      startFullscreen: true,
      exitFullscreen: () => Promise.reject(new Error('denied')),
    });
    const fullscreen = await loadModule(doc);
    const unsubscribe = fullscreen.subscribeFullscreen(() => {});
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    await expect(fullscreen.toggleFullscreen()).resolves.toBe('unavailable');
    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(fullscreen.getFullscreenSnapshot()).toBe(true);

    unsubscribe();
  });

  it('shares one pending activation and one failure result', async () => {
    const request = deferred();
    const { doc, root } = createFakeDocument({ requestFullscreen: () => request.promise });
    const fullscreen = await loadModule(doc);

    const first = fullscreen.toggleFullscreen();
    const second = fullscreen.toggleFullscreen();

    expect(second).toBe(first);
    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);

    request.reject(new Error('denied'));

    await expect(first).resolves.toBe('unavailable');
    await expect(second).resolves.toBe('unavailable');
    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(fullscreen.getFullscreenSnapshot()).toBe(false);
  });

  it('uses the latest actual state on the next activation and never retries', async () => {
    const { doc, root } = createFakeDocument();
    const fullscreen = await loadModule(doc);

    const enter = fullscreen.toggleFullscreen();
    doc.fullscreenElement = root;
    doc.dispatchFullscreenChange();
    await expect(enter).resolves.toBe('entered');
    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);

    const exit = fullscreen.toggleFullscreen();
    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
    doc.fullscreenElement = null;
    doc.dispatchFullscreenChange();
    await expect(exit).resolves.toBe('exited');

    await Promise.resolve();
    expect(root.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(doc.exitFullscreen).toHaveBeenCalledTimes(1);
  });
});

describe('fullscreen failure toast mapping', () => {
  it('maps only the unavailable result to one toast key', async () => {
    const { doc } = createFakeDocument();
    const fullscreen = await loadModule(doc);

    expect(fullscreen.fullscreenUnavailableMessageKey('entered')).toBeNull();
    expect(fullscreen.fullscreenUnavailableMessageKey('exited')).toBeNull();
    expect(fullscreen.fullscreenUnavailableMessageKey('unavailable')).toBe(
      'hud.fullscreenUnavailable',
    );
  });

  it('has the exact FR-14 strings in both locales', () => {
    expect(translations.es['hud.fullscreen']).toBe('Pantalla completa');
    expect(translations.es['hud.exitFullscreen']).toBe('Salir de pantalla completa');
    expect(translations.es['hud.fullscreenUnavailable']).toBe(
      'La pantalla completa no está disponible en este contexto.',
    );
    expect(translations.en['hud.fullscreen']).toBe('Enter fullscreen');
    expect(translations.en['hud.exitFullscreen']).toBe('Exit fullscreen');
    expect(translations.en['hud.fullscreenUnavailable']).toBe(
      'Fullscreen is not available in this context.',
    );
  });
});
