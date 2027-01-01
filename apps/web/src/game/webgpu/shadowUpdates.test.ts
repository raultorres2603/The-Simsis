import { RedFormat, RenderTarget } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { installShadowUpdates } from './shadowUpdates';

const frame = (autoUpdate?: boolean) => ({ renderer: { shadowMap: { autoUpdate } } });

describe('shadow updates on WebGPU', () => {
  it('draws no shadows while a reflection has them switched off', () => {
    const updateBefore = vi.fn();
    const prototype = { updateBefore, setupRenderTarget: vi.fn() };
    installShadowUpdates(prototype);
    installShadowUpdates(prototype);

    prototype.updateBefore(frame(false));
    expect(updateBefore).not.toHaveBeenCalled();
    // The WebGPU renderer has no such flag until a reflection sets it.
    prototype.updateBefore(frame());
    prototype.updateBefore(frame(true));
    expect(updateBefore).toHaveBeenCalledTimes(2);
  });

  it('keeps the unused colour of a shadow map as small as it can be', () => {
    const shadowMap = new RenderTarget(4, 4);
    const setupRenderTarget = vi.fn((..._args: unknown[]) => ({ shadowMap }));
    const prototype = { updateBefore: vi.fn(), setupRenderTarget };
    installShadowUpdates(prototype);

    expect(prototype.setupRenderTarget('shadow', 'builder')).toEqual({ shadowMap });
    expect(setupRenderTarget).toHaveBeenCalledWith('shadow', 'builder');
    expect(shadowMap.texture.format).toBe(RedFormat);
  });
});
