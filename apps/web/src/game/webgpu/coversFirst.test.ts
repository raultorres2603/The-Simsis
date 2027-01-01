import { describe, expect, it, vi } from 'vitest';
import { compileCoversAtOnce } from './coversFirst';

describe('covers on WebGPU', () => {
  it('compiles the veil at once and the rest in the background', () => {
    const create = vi.fn();
    const backend = { createRenderPipeline: create };
    compileCoversAtOnce(backend);
    const promises: Promise<unknown>[] = [];
    const veil = { material: { userData: { mustNotWait: true } } };
    const body = { material: { userData: {} } };

    backend.createRenderPipeline(veil, promises);
    backend.createRenderPipeline(body, promises);

    expect(create.mock.calls).toEqual([
      [veil, null],
      [body, promises],
    ]);
  });
});
