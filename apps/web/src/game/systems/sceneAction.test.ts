import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS, attachSceneAction } from './sceneAction';

/** The little of an element that the listeners need. */
class FakeCanvas extends EventTarget {}

const makeEvent = (type: string, init: Record<string, unknown> = {}): Event => {
  const event = new Event(type, { cancelable: true });
  return Object.assign(event, { button: 0, clientX: 100, clientY: 50, pointerId: 1, ...init });
};

let canvas: FakeCanvas;
/** The page, which hears of everything before what is in it. */
let page: EventTarget;
let detach: () => void;
const onAction = vi.fn();
const onWalk = vi.fn();
const fire = (type: string, init?: Record<string, unknown>) => {
  const event = makeEvent(type, init);
  page.dispatchEvent(event);
  if (!event.cancelBubble) canvas.dispatchEvent(event);
  return event;
};
const touch = { pointerType: 'touch' };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  onAction.mockClear();
  onWalk.mockClear();
  canvas = new FakeCanvas();
  page = new EventTarget();
  detach = attachSceneAction(canvas as unknown as HTMLElement, onAction, page);
  canvas.addEventListener('click', onWalk);
});
afterEach(() => {
  detach();
  vi.useRealTimers();
});

describe('the right click of the scene (TASK-087)', () => {
  it('acts with the other button of the mouse, each time, and shows no menu of the browser', () => {
    const event = fire('contextmenu', { button: 2, pointerType: 'mouse' });
    expect(event.defaultPrevented).toBe(true);
    vi.advanceTimersByTime(100);
    fire('contextmenu', { button: 2, pointerType: 'mouse' });
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction.mock.calls[0]![0]).toMatchObject({ clientX: 100, clientY: 50 });
  });

  it('leaves the left button alone', () => {
    fire('pointerdown', { pointerType: 'mouse' });
    vi.advanceTimersByTime(2_000);
    fire('click', { pointerType: 'mouse' });
    expect(onAction).not.toHaveBeenCalled();
    expect(onWalk).toHaveBeenCalledTimes(1);
  });

  it('acts once with a finger that stays, whatever the browser sends after it', () => {
    fire('pointerdown', touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onAction).toHaveBeenCalledTimes(1);
    fire('contextmenu', touch);
    fire('pointerup', touch);
    fire('click', touch);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onWalk).not.toHaveBeenCalled();
    // The next tap is one to walk.
    vi.advanceTimersByTime(1_000);
    fire('click', touch);
    expect(onWalk).toHaveBeenCalledTimes(1);
  });

  it('keeps the click of the lifted finger from the menu that opened under it', () => {
    fire('pointerdown', touch);
    // Much longer than it takes to act.
    vi.advanceTimersByTime(4_000);
    expect(onAction).toHaveBeenCalledTimes(1);
    const lift = (type: string) => {
      const event = makeEvent(type, touch);
      page.dispatchEvent(event);
      return event;
    };
    lift('pointerup');
    expect(lift('click').cancelBubble).toBe(true);
    // The next one is to choose from the menu, however soon.
    lift('pointerdown');
    lift('pointerup');
    expect(lift('click').cancelBubble).toBe(false);
  });

  it('does not act with a tap, a finger that moves or two fingers', () => {
    fire('pointerdown', touch);
    vi.advanceTimersByTime(LONG_PRESS_MS / 2);
    fire('pointerup', touch);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    fire('pointerdown', touch);
    fire('pointermove', { ...touch, clientX: 130 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    fire('pointerdown', touch);
    fire('pointerdown', { ...touch, pointerId: 2 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onAction).not.toHaveBeenCalled();
  });

  it('forgets everything when it is taken off', () => {
    fire('pointerdown', touch);
    detach();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    fire('contextmenu', { button: 2 });
    expect(onAction).not.toHaveBeenCalled();
  });
});
