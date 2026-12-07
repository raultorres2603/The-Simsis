import { describe, expect, it, vi } from 'vitest';
import {
  getRendererLabelSnapshot,
  parseRendererLabel,
  publishRendererLabel,
  subscribeRendererLabel,
} from './rendererInfo';

function makeGl(renderer: string, vendor: string) {
  return {
    getExtension: vi.fn().mockReturnValue({
      UNMASKED_RENDERER_WEBGL: 0x9246,
      UNMASKED_VENDOR_WEBGL: 0x9245,
    }),
    getParameter: vi.fn((pname: number) => {
      if (pname === 0x9246) return renderer;
      if (pname === 0x9245) return vendor;
      return null;
    }),
  };
}

describe('parseRendererLabel', () => {
  it('returns the unmasked renderer string', () => {
    const gl = makeGl('ANGLE (Intel, Mesa Intel(R) Graphics)', 'Google Inc. (Intel)');
    expect(parseRendererLabel(gl)).toBe('ANGLE (Intel, Mesa Intel(R) Graphics)');
  });

  it('trims whitespace from the renderer string', () => {
    const gl = makeGl('  ANGLE (NVIDIA RTX)  ', 'Google Inc. (NVIDIA)');
    expect(parseRendererLabel(gl)).toBe('ANGLE (NVIDIA RTX)');
  });

  it('falls back to the vendor string when renderer is empty', () => {
    const gl = makeGl('   ', 'Google Inc. (Intel)');
    expect(parseRendererLabel(gl)).toBe('Google Inc. (Intel)');
  });

  it('returns null when the renderer and vendor are both empty', () => {
    const gl = makeGl('', '');
    expect(parseRendererLabel(gl)).toBeNull();
  });

  it('returns null when the extension is absent', () => {
    const gl = {
      getExtension: vi.fn().mockReturnValue(null),
      getParameter: vi.fn(),
    };
    expect(parseRendererLabel(gl)).toBeNull();
  });

  it('returns null when the extension throws', () => {
    const gl = {
      getExtension: vi.fn().mockImplementation(() => {
        throw new Error('lost');
      }),
      getParameter: vi.fn(),
    };
    expect(parseRendererLabel(gl)).toBeNull();
  });

  it('returns null when gl is null', () => {
    expect(parseRendererLabel(null)).toBeNull();
  });

  it('returns null when getParameter returns a non-string value', () => {
    const gl = {
      getExtension: vi.fn().mockReturnValue({
        UNMASKED_RENDERER_WEBGL: 0x9246,
        UNMASKED_VENDOR_WEBGL: 0x9245,
      }),
      getParameter: vi.fn().mockReturnValue(42),
    };
    expect(parseRendererLabel(gl)).toBeNull();
  });
});

describe('external store', () => {
  it('publishes and notifies on change', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeRendererLabel(listener);

    publishRendererLabel('ANGLE (Test GPU)');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getRendererLabelSnapshot()).toBe('ANGLE (Test GPU)');

    unsubscribe();
  });

  it('does not notify when the value is the same', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeRendererLabel(listener);

    publishRendererLabel('ANGLE (Same GPU)');
    listener.mockClear();

    publishRendererLabel('ANGLE (Same GPU)');
    expect(listener).not.toHaveBeenCalled();

    unsubscribe();
  });

  it('notifies when switching to null', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeRendererLabel(listener);

    publishRendererLabel('ANGLE (Some GPU)');
    listener.mockClear();

    publishRendererLabel(null);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getRendererLabelSnapshot()).toBeNull();

    unsubscribe();
  });
});
