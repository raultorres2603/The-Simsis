/**
 * Zoom with two fingers (TASK-106). The browser would zoom the whole page instead, so the canvas
 * takes the gesture for itself while this listens.
 */

type Point = Pick<PointerEvent, 'clientX' | 'clientY'>;

const distance = (a: Point, b: Point): number =>
  Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/**
 * `onPinch` gets how much the fingers opened since the last time: 1.1 is a tenth more. Returns the
 * function that stops.
 */
export function attachPinchZoom(
  canvas: HTMLElement,
  onPinch: (ratio: number) => void,
  page: EventTarget = window,
): () => void {
  const fingers = new Map<number, Point>();
  let apart = 0;
  let hasPinched = false;
  const { touchAction } = canvas.style;
  canvas.style.touchAction = 'none';

  const measure = (): number => {
    const [first, second] = fingers.values();
    return first && second && fingers.size === 2 ? distance(first, second) : 0;
  };
  const onDown = (event: PointerEvent): void => {
    if (fingers.size === 0) hasPinched = false;
    if (event.pointerType !== 'touch') return;
    fingers.set(event.pointerId, event);
    apart = measure();
    if (apart > 0) hasPinched = true;
  };
  const onMove = (event: PointerEvent): void => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, event);
    const now = measure();
    if (apart > 0 && now > 0) onPinch(now / apart);
    apart = now;
  };
  const onEnd = (event: PointerEvent): void => {
    if (fingers.delete(event.pointerId)) apart = measure();
  };
  /** The click that some browsers send when the last finger goes up is not one to walk. */
  const onClick = (event: Event): void => {
    if (!hasPinched) return;
    hasPinched = false;
    event.stopImmediatePropagation();
  };

  canvas.addEventListener('pointerdown', onDown);
  page.addEventListener('pointermove', onMove as EventListener);
  page.addEventListener('pointerup', onEnd as EventListener);
  page.addEventListener('pointercancel', onEnd as EventListener);
  canvas.addEventListener('click', onClick, true);
  return () => {
    canvas.style.touchAction = touchAction;
    canvas.removeEventListener('pointerdown', onDown);
    page.removeEventListener('pointermove', onMove as EventListener);
    page.removeEventListener('pointerup', onEnd as EventListener);
    page.removeEventListener('pointercancel', onEnd as EventListener);
    canvas.removeEventListener('click', onClick, true);
  };
}
