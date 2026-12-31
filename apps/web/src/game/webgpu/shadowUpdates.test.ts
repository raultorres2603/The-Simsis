import { describe, expect, it, vi } from 'vitest';
import { installShadowUpdates } from './shadowUpdates';

const frame = (autoUpdate?: boolean) => ({ renderer: { shadowMap: { autoUpdate } } });

describe('shadow updates on WebGPU', () => {
  it('draws no shadows while a reflection has them switched off', () => {
    const updateBefore = vi.fn();
    const prototype = { updateBefore };
    installShadowUpdates(prototype);
    installShadowUpdates(prototype);

    prototype.updateBefore(frame(false));
    expect(updateBefore).not.toHaveBeenCalled();
    // The WebGPU renderer has no such flag until a reflection sets it.
    prototype.updateBefore(frame());
    prototype.updateBefore(frame(true));
    expect(updateBefore).toHaveBeenCalledTimes(2);
  });
});
