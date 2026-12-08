import { describe, expect, it, vi } from 'vitest';
import {
  handleSceneContextMenu,
  shouldSuppressContextMenu,
  type SceneContextMenuEvent,
} from './sceneContextMenu';

interface FakeElementOptions {
  scene?: boolean;
  formControl?: boolean;
  contentEditable?: string;
  uiLayer?: boolean;
}

interface FakeElement {
  closest(selector: string): FakeElement | null;
}

function matches(options: FakeElementOptions, selector: string): boolean {
  if (selector === '.scene-layer') return options.scene === true;
  if (selector === 'input, textarea, select') return options.formControl === true;
  if (selector === '[contenteditable]:not([contenteditable="false"])') {
    return options.contentEditable !== undefined && options.contentEditable !== 'false';
  }
  if (selector === '[data-ui-layer="true"]') return options.uiLayer === true;
  throw new Error(`unexpected selector: ${selector}`);
}

/**
 * Builds a typed `closest` chain. Index 0 is the event target; later entries
 * are its ancestors, so a "nested scene descendant" really walks upward.
 */
function makeElement(chain: FakeElementOptions[]): FakeElement {
  const nodes: FakeElement[] = chain.map((_options) => ({
    closest(selector) {
      const start = nodes.indexOf(this);
      for (let index = start; index < chain.length; index += 1) {
        const ancestorOptions = chain[index];
        if (ancestorOptions && matches(ancestorOptions, selector)) return nodes[index] ?? null;
      }
      return null;
    },
  }));
  return nodes[0] as FakeElement;
}

function asTarget(...chain: FakeElementOptions[]): EventTarget {
  return makeElement(chain) as unknown as EventTarget;
}

function makeEvent(options: { target: EventTarget | null; cancelable?: boolean }) {
  const preventDefault = vi.fn();
  const stopPropagation = vi.fn();
  const stopImmediatePropagation = vi.fn();
  const event = {
    target: options.target,
    cancelable: options.cancelable ?? true,
    defaultPrevented: false,
    preventDefault() {
      preventDefault();
      event.defaultPrevented = true;
    },
    stopPropagation,
    stopImmediatePropagation,
  };
  return { event, preventDefault, stopPropagation, stopImmediatePropagation };
}

describe('shouldSuppressContextMenu', () => {
  it('matches a direct canvas target inside the scene layer', () => {
    expect(shouldSuppressContextMenu(asTarget({ scene: true }))).toBe(true);
  });

  it('matches a nested scene descendant through ancestry', () => {
    expect(shouldSuppressContextMenu(asTarget({}, { scene: true }))).toBe(true);
  });

  it('rejects null and non-element targets', () => {
    expect(shouldSuppressContextMenu(null)).toBe(false);
    expect(shouldSuppressContextMenu({} as EventTarget)).toBe(false);
  });

  it('rejects chat, panel, and HUD targets outside the scene layer', () => {
    expect(shouldSuppressContextMenu(asTarget({ formControl: true }))).toBe(false);
    expect(shouldSuppressContextMenu(asTarget({ uiLayer: true }))).toBe(false);
    expect(shouldSuppressContextMenu(asTarget({}))).toBe(false);
  });

  it('rejects a contenteditable element outside the scene', () => {
    expect(shouldSuppressContextMenu(asTarget({ contentEditable: 'true' }))).toBe(false);
  });

  it('rejects editable elements even when nested in the scene subtree', () => {
    expect(shouldSuppressContextMenu(asTarget({ formControl: true }, { scene: true }))).toBe(false);
    expect(shouldSuppressContextMenu(asTarget({ contentEditable: 'true' }, { scene: true }))).toBe(
      false,
    );
    expect(shouldSuppressContextMenu(asTarget({ uiLayer: true }, { scene: true }))).toBe(false);
  });

  it('keeps a contenteditable="false" element suppressible inside the scene', () => {
    expect(shouldSuppressContextMenu(asTarget({ contentEditable: 'false' }, { scene: true }))).toBe(
      true,
    );
  });

  it('still finds an editable ancestor above a contenteditable="false" boundary', () => {
    expect(
      shouldSuppressContextMenu(
        asTarget({}, { contentEditable: 'false' }, { contentEditable: 'true', scene: true }),
      ),
    ).toBe(false);
  });
});

describe('handleSceneContextMenu', () => {
  it('cancels a matching cancelable scene event exactly once', () => {
    const { event, preventDefault, stopPropagation, stopImmediatePropagation } = makeEvent({
      target: asTarget({ scene: true }),
    });

    handleSceneContextMenu(event as unknown as SceneContextMenuEvent);

    expect(event.defaultPrevented).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).not.toHaveBeenCalled();
    expect(stopImmediatePropagation).not.toHaveBeenCalled();
  });

  it('cancels a nested scene descendant', () => {
    const { event, preventDefault } = makeEvent({ target: asTarget({}, { scene: true }) });

    handleSceneContextMenu(event as unknown as SceneContextMenuEvent);

    expect(event.defaultPrevented).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('leaves a non-scene event untouched', () => {
    const { event, preventDefault } = makeEvent({ target: asTarget({}) });

    handleSceneContextMenu(event as unknown as SceneContextMenuEvent);

    expect(event.defaultPrevented).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('leaves editable and HUD events untouched', () => {
    const cases: FakeElementOptions[][] = [
      [{ formControl: true }],
      [{ contentEditable: 'true' }],
      [{ uiLayer: true }],
      [{ formControl: true }, { scene: true }],
      [{ contentEditable: 'true' }, { scene: true }],
      [{ uiLayer: true }, { scene: true }],
    ];

    for (const chain of cases) {
      const { event, preventDefault } = makeEvent({ target: asTarget(...chain) });
      handleSceneContextMenu(event as unknown as SceneContextMenuEvent);
      expect(event.defaultPrevented, JSON.stringify(chain)).toBe(false);
      expect(preventDefault, JSON.stringify(chain)).not.toHaveBeenCalled();
    }
  });

  it('does nothing for null targets', () => {
    const { event, preventDefault } = makeEvent({ target: null });

    handleSceneContextMenu(event as unknown as SceneContextMenuEvent);

    expect(event.defaultPrevented).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('does not cancel a non-cancelable event', () => {
    const { event, preventDefault } = makeEvent({
      target: asTarget({ scene: true }),
      cancelable: false,
    });

    handleSceneContextMenu(event as unknown as SceneContextMenuEvent);

    expect(event.defaultPrevented).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
  });
});
