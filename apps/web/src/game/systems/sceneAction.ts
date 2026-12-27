/**
 * The right click of the scene (TASK-087): with a mouse, its other button; on a touch screen, a finger that stays.
 * What it does is up to who listens. Left clicks are not looked at here, except the one that the browser sends
 * when the finger goes up after a long press.
 */

/** Where the action was asked for, in CSS pixels. */
export type ScenePoint = Pick<MouseEvent, 'clientX' | 'clientY'>;

export const LONG_PRESS_MS = 500;
/** A finger that moves more than this many pixels is doing something else. */
const LONG_PRESS_SLOP = 12;
/** The same press can arrive as a long press and as a `contextmenu`: they are one. */
const ONE_PRESS_MS = 700;
/** The click of a finger comes right after it goes up. */
const LIFT_CLICK_MS = 300;

interface Press extends ScenePoint {
  readonly pointerId: number;
  readonly timer: ReturnType<typeof setTimeout>;
}

/** Listens on the canvas. Returns the function that stops. */
export function attachSceneAction(
  canvas: HTMLElement,
  onAction: (point: ScenePoint) => void,
  page: EventTarget = window,
): () => void {
  let press: Press | null = null;
  let lastAt = -Infinity;
  /** Until when a click is the one of the finger that acted: without end while it stays. */
  let liftUntil = 0;

  const act = (point: ScenePoint): void => {
    const now = Date.now();
    if (now - lastAt < ONE_PRESS_MS) return;
    lastAt = now;
    onAction(point);
  };
  const forget = (): void => {
    if (press) clearTimeout(press.timer);
    press = null;
  };

  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    const isTouch = press !== null || isFromTouch(event);
    forget();
    // Clicking twice with the mouse asks twice.
    if (isTouch) liftUntil = Infinity;
    else lastAt = -Infinity;
    act(event);
  };
  const onDown = (event: PointerEvent): void => {
    // A second finger is a pinch.
    if (press || event.pointerType !== 'touch') return forget();
    const { pointerId, clientX, clientY } = event;
    const timer = setTimeout(() => {
      press = null;
      liftUntil = Infinity;
      act({ clientX, clientY });
    }, LONG_PRESS_MS);
    press = { pointerId, clientX, clientY, timer };
  };
  const onMove = (event: PointerEvent): void => {
    if (press?.pointerId !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY);
    if (moved > LONG_PRESS_SLOP) forget();
  };
  const onEnd = (event: PointerEvent): void => {
    if (press?.pointerId === event.pointerId) forget();
  };
  const onAnyDown = (): void => {
    liftUntil = 0;
  };
  const onAnyEnd = (): void => {
    if (liftUntil === Infinity) liftUntil = Date.now() + LIFT_CLICK_MS;
  };
  /**
   * The click that ends a long press is not one to walk, nor one on what has opened under the finger: the
   * middle of the action menu closes it. So the whole page is watched and not only the canvas.
   */
  const onAnyClick = (event: Event): void => {
    if (Date.now() >= liftUntil || !isFromTouch(event)) return;
    liftUntil = 0;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onEnd);
  canvas.addEventListener('pointercancel', onEnd);
  page.addEventListener('pointerdown', onAnyDown, true);
  page.addEventListener('pointerup', onAnyEnd, true);
  page.addEventListener('pointercancel', onAnyEnd, true);
  page.addEventListener('click', onAnyClick, true);
  return () => {
    forget();
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onEnd);
    canvas.removeEventListener('pointercancel', onEnd);
    page.removeEventListener('pointerdown', onAnyDown, true);
    page.removeEventListener('pointerup', onAnyEnd, true);
    page.removeEventListener('pointercancel', onAnyEnd, true);
    page.removeEventListener('click', onAnyClick, true);
  };
}

const isFromTouch = (event: Event): boolean => (event as PointerEvent).pointerType === 'touch';
