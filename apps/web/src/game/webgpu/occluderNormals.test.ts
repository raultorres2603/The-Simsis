import { describe, expect, it } from 'vitest';
import { MeshPhysicalMaterial, MeshStandardMaterial, NormalBlending } from 'three/webgpu';
import { applyGlassSurface } from '../scene/glassSurface';
import { createOccluderNormalTargets, occluderAlpha, gtaoQuality } from './occluderNormals';

describe('occluder normals', () => {
  it('keeps see-through glass out of the normal buffer', () => {
    const glass = new MeshPhysicalMaterial({ opacity: 0.12 });
    applyGlassSurface(glass, { transparent: true, sky: null });
    expect(occluderAlpha(glass)).toBe(0);
  });

  it('keeps every surface that writes depth', () => {
    expect(occluderAlpha(new MeshStandardMaterial())).toBe(1);
    expect(occluderAlpha(new MeshStandardMaterial({ transparent: true }))).toBe(1);
  });

  it('blends the normals, so alpha 0 leaves the surface behind in place', () => {
    const targets = createOccluderNormalTargets();
    expect(targets.getBlendMode('normal').blending).toBe(NormalBlending);
  });
});

describe('gtaoQuality', () => {
  it('caps Ultra and keeps lighter presets', () => {
    expect(gtaoQuality(16, 1)).toEqual({ samples: 8, scale: 0.5 });
    expect(gtaoQuality(8, 0.5)).toEqual({ samples: 8, scale: 0.5 });
    expect(gtaoQuality(4, 0.25)).toEqual({ samples: 4, scale: 0.25 });
  });
});
