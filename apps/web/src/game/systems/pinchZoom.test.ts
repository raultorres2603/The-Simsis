import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachPinchZoom } from './pinchZoom';

class FakeCanvas extends EventTarget {
  readonly style = { touchAction: 'auto' };
}

let canvas: FakeCanvas;
let page: EventTarget;
let detach: () => void;
const onPinch = vi.fn<(ratio: number) => void>();
const onWalk = vi.fn();

const makeEvent = (type: string, pointerId: number, clientX: number, pointerType = 'touch') =>
  Object.assign(new Event(type), { pointerId, clientX, clientY: 0, pointerType });
const down = (id: number, x: number, type?: string) =>
  canvas.dispatchEvent(makeEvent('pointerdown', id, x, type));
const move = (id: number, x: number) => page.dispatchEvent(makeEvent('pointermove', id, x));
const up = (id: number) => page.dispatchEvent(makeEvent('pointerup', id, 0));
const click = () => canvas.dispatchEvent(new Event('click'));

beforeEach(() => {
  onPinch.mockClear();
  onWalk.mockClear();
  canvas = new FakeCanvas();
  page = new EventTarget();
  detach = attachPinchZoom(canvas as unknown as HTMLElement, onPinch, page);
  canvas.addEventListener('click', onWalk);
});
afterEach(() => detach());

describe('zoom with two fingers (TASK-106)', () => {
  it('tells how much the fingers opened since the last time', () => {
    down(1, 0);
    down(2, 100);
    move(2, 150);
    move(2, 75);
    expect(onPinch.mock.calls).toEqual([[1.5], [0.5]]);
  });

  it('does nothing with one finger or with the mouse', () => {
    down(1, 0);
    move(1, 50);
    up(1);
    down(3, 0, 'mouse');
    down(4, 50, 'mouse');
    move(4, 90);
    expect(onPinch).not.toHaveBeenCalled();
  });

  it('does not walk with the click that ends the gesture, and walks with the next one', () => {
    down(1, 0);
    down(2, 100);
    up(1);
    up(2);
    click();
    expect(onWalk).not.toHaveBeenCalled();
    down(3, 10);
    up(3);
    click();
    expect(onWalk).toHaveBeenCalledTimes(1);
  });

  it('walks with a click of the mouse after a gesture without a click', () => {
    down(1, 0);
    down(2, 100);
    up(1);
    up(2);
    down(9, 10, 'mouse');
    click();
    expect(onWalk).toHaveBeenCalledTimes(1);
  });

  it('takes the gesture from the browser only while it listens', () => {
    expect(canvas.style.touchAction).toBe('none');
    detach();
    expect(canvas.style.touchAction).toBe('auto');
    down(1, 0);
    down(2, 100);
    move(2, 150);
    expect(onPinch).not.toHaveBeenCalled();
  });
});
