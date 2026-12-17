import type { RootState } from '@react-three/fiber';
import { describe, expect, it, vi } from 'vitest';
import { redrawOnResize } from './redrawOnResize';

type Listener = (state: RootState, previous: RootState) => void;

function setup() {
  let listener: Listener = () => {};
  const advance = vi.fn();
  redrawOnResize({
    subscribe: (next: Listener) => {
      listener = next;
      return () => {};
    },
  });
  const size = { width: 800, height: 600 };
  const base = { size, viewport: { dpr: 1.5 }, frameloop: 'always', advance };
  const change = (next: object) =>
    listener({ ...base, ...next } as unknown as RootState, base as unknown as RootState);
  return { advance, change };
}

describe('redrawOnResize', () => {
  it('draws again when the pixel ratio changes', () => {
    const { advance, change } = setup();
    change({ viewport: { dpr: 1 } });
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('draws again when the canvas size changes', () => {
    const { advance, change } = setup();
    change({ size: { width: 700, height: 600 } });
    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('ignores other store updates', () => {
    const { advance, change } = setup();
    change({ viewport: { dpr: 1.5 } });
    expect(advance).not.toHaveBeenCalled();
  });

  it('leaves a paused canvas alone', () => {
    const { advance, change } = setup();
    change({ viewport: { dpr: 1 }, frameloop: 'never' });
    expect(advance).not.toHaveBeenCalled();
  });
});
