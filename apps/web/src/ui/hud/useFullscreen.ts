/**
 * Standard Fullscreen API adapter and external store.
 *
 * `document.fullscreenElement` is the only source of truth. The store keeps a
 * stable boolean snapshot, listens to `fullscreenchange` while at least one
 * subscriber exists, and notifies React through `useSyncExternalStore`. The
 * browser owns entry, exit (including `Esc`), and permission failures; this
 * module never predicts the result or polls.
 *
 * Only the modern unprefixed API is used. Unsupported contexts, missing
 * methods, synchronous throws, and Promise rejections all resolve to the typed
 * `'unavailable'` result so callers can show one localized toast.
 */

import { useSyncExternalStore } from 'react';

export type FullscreenResult = 'entered' | 'exited' | 'unavailable';

export interface FullscreenControls {
  isFullscreen: boolean;
  toggleFullscreen: () => Promise<FullscreenResult>;
}

const listeners = new Set<() => void>();

let currentIsFullscreen = false;
let initialized = false;
let pendingToggle: Promise<FullscreenResult> | null = null;

function browserDocument(): Document | null {
  return typeof document === 'undefined' ? null : document;
}

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Swallow listener errors; the store must remain stable.
    }
  }
}

/**
 * Re-reads the browser property after an event or a settled request. The first
 * read seeds the snapshot; later reads notify only on an actual change.
 */
function syncFromBrowser(): void {
  const doc = browserDocument();
  if (!doc) return;

  const next = doc.fullscreenElement !== null;
  if (!initialized) {
    initialized = true;
    currentIsFullscreen = next;
    return;
  }
  if (next === currentIsFullscreen) return;

  currentIsFullscreen = next;
  notifyListeners();
}

export function getFullscreenSnapshot(): boolean {
  return currentIsFullscreen;
}

export function subscribeFullscreen(listener: () => void): () => void {
  const wasEmpty = listeners.size === 0;
  listeners.add(listener);

  if (wasEmpty) {
    const doc = browserDocument();
    doc?.addEventListener('fullscreenchange', syncFromBrowser);
    syncFromBrowser();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      const doc = browserDocument();
      doc?.removeEventListener('fullscreenchange', syncFromBrowser);
    }
  };
}

async function runToggle(): Promise<FullscreenResult> {
  const doc = browserDocument();
  if (!doc) return 'unavailable';

  const wantsFullscreen = doc.fullscreenElement === null;

  try {
    if (doc.fullscreenEnabled === false) return 'unavailable';

    if (wantsFullscreen) {
      const root = doc.documentElement;
      if (!root || typeof root.requestFullscreen !== 'function') return 'unavailable';
      // Invoked synchronously inside the activation path, before any await.
      await root.requestFullscreen();
      return 'entered';
    }

    if (typeof doc.exitFullscreen !== 'function') return 'unavailable';
    await doc.exitFullscreen();
    return 'exited';
  } catch {
    return 'unavailable';
  } finally {
    syncFromBrowser();
  }
}

/**
 * Toggles fullscreen using the latest actual browser state. Concurrent
 * activations share one in-flight request and its result. Every settlement
 * re-synchronizes from `fullscreenElement`; failures never throw.
 */
export function toggleFullscreen(): Promise<FullscreenResult> {
  if (pendingToggle) return pendingToggle;

  const operation = runToggle();
  pendingToggle = operation;

  const settle = () => {
    if (pendingToggle === operation) pendingToggle = null;
  };
  void operation.then(settle, settle);

  return operation;
}

/**
 * Maps a toggle result to the single failure toast key. Success verbs return
 * null, so callers cannot show a duplicate or success toast by accident.
 */
export function fullscreenUnavailableMessageKey(
  result: FullscreenResult,
): 'hud.fullscreenUnavailable' | null {
  return result === 'unavailable' ? 'hud.fullscreenUnavailable' : null;
}

export function useFullscreen(): FullscreenControls {
  const isFullscreen = useSyncExternalStore(
    subscribeFullscreen,
    getFullscreenSnapshot,
    () => false,
  );

  return { isFullscreen, toggleFullscreen };
}
