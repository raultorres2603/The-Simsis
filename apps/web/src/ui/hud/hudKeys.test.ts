import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../../state/useGameStore';
import { ZOOM_STEP, onHudKey } from './hudKeys';

const openDialog = { current: null as object | null };
class FakeElement extends EventTarget {
  isContentEditable = false;
  constructor(
    readonly tagName: string,
    private readonly insideButton = false,
  ) {
    super();
  }
  closest(): object | null {
    return this.insideButton ? this : null;
  }
}
class FakeInput extends FakeElement {}

const press = (key: string, target: EventTarget | null = null, more: object = {}) => {
  const event = { key, target, defaultPrevented: false, preventDefault: vi.fn(), ...more };
  onHudKey(event as unknown as KeyboardEvent);
  return event.preventDefault.mock.calls.length > 0;
};

beforeEach(() => {
  openDialog.current = null;
  vi.stubGlobal('document', { querySelector: () => openDialog.current });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('HTMLInputElement', FakeInput);
  vi.stubGlobal('HTMLTextAreaElement', FakeInput);
  vi.stubGlobal('HTMLSelectElement', FakeInput);
  useGameStore.setState({
    chatOpen: false,
    needsOpen: false,
    panel: null,
    actionMenu: null,
    zoomMultiplier: 1,
  });
});

describe('the keys of the HUD (TASK-106)', () => {
  it('opens the chat with Enter and closes it with Escape', () => {
    expect(press('Enter')).toBe(true);
    expect(useGameStore.getState().chatOpen).toBe(true);
    expect(press('Escape', new FakeInput('INPUT'))).toBe(true);
    expect(useGameStore.getState().chatOpen).toBe(false);
  });

  it('closes the needs with Escape, and leaves the key alone with nothing open', () => {
    useGameStore.getState().toggleNeeds();
    expect(press('Escape')).toBe(true);
    expect(useGameStore.getState().needsOpen).toBe(false);
    expect(press('Escape')).toBe(false);
  });

  it('leaves Enter to the button that has the focus', () => {
    expect(press('Enter', new FakeElement('BUTTON', true))).toBe(false);
    expect(useGameStore.getState().chatOpen).toBe(false);
  });

  it('moves the camera with plus and minus', () => {
    press('+');
    expect(useGameStore.getState().zoomMultiplier).toBeCloseTo(1 + ZOOM_STEP);
    press('-');
    press('-');
    expect(useGameStore.getState().zoomMultiplier).toBeCloseTo(1 - ZOOM_STEP);
  });

  it('does nothing while something is being written, with a modifier, or under a dialog', () => {
    press('+', new FakeInput('INPUT'));
    press('+', null, { ctrlKey: true });
    openDialog.current = {};
    press('+');
    press('Enter');
    expect(useGameStore.getState()).toMatchObject({ zoomMultiplier: 1, chatOpen: false });
  });
});
