/**
 * Scene-scoped `contextmenu` suppression.
 *
 * The play view suppresses the browser menu only when the event target is
 * inside the presentational `.scene-layer` and is not an editable or HUD
 * target. The predicate is structural: it walks DOM ancestry with
 * `Element.closest`, never viewport coordinates or tag guesses about the
 * canvas. Everything outside the scene, including chat, native panels, and
 * HUD controls, keeps the browser default so copy/paste still works.
 */

/** The narrow event shape this adapter needs; native and React events fit. */
export interface SceneContextMenuEvent {
  readonly target: EventTarget | null;
  readonly cancelable: boolean;
  preventDefault(): void;
}

function elementFromTarget(target: EventTarget | null): Element | null {
  if (!target || typeof target !== 'object') return null;
  const candidate = target as Element;
  return typeof candidate.closest === 'function' ? candidate : null;
}

function isEditableOrExcluded(element: Element): boolean {
  if (element.closest('input, textarea, select') !== null) return true;
  if (element.closest('[contenteditable]:not([contenteditable="false"])') !== null) {
    return true;
  }
  return element.closest('[data-ui-layer="true"]') !== null;
}

/**
 * Returns true only for an element target inside `.scene-layer` that is not an
 * editable or explicitly excluded HUD target. Null and non-element targets are
 * always false.
 */
export function shouldSuppressContextMenu(target: EventTarget | null): boolean {
  const element = elementFromTarget(target);
  if (!element) return false;
  if (element.closest('.scene-layer') === null) return false;
  return !isEditableOrExcluded(element);
}

/**
 * Cancels a cancelable `contextmenu` event exactly once when the predicate
 * matches. It never stops propagation and touches no other event method.
 */
export function handleSceneContextMenu(event: SceneContextMenuEvent): void {
  if (!event.cancelable) return;
  if (!shouldSuppressContextMenu(event.target)) return;
  event.preventDefault();
}
