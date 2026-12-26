import { ShaderLib } from 'three';
import { describe, expect, it } from 'vitest';
import { LEAF_SUBSURFACE, SKIN_SUBSURFACE, withSubsurface } from './subsurface';

/** What the shader adds for one light, in the colour of the surface. */
function scattered(cosine: number, { wrap, tint }: typeof SKIN_SUBSURFACE): number[] {
  const wrapped = Math.min(1, Math.max(0, (cosine + wrap) / (1 + wrap) ** 2));
  const extra = Math.max(0, wrapped - Math.max(0, cosine));
  return tint.map((part) => part * extra);
}

describe('withSubsurface', () => {
  it('takes the place of the direct light of a physical material', () => {
    const shader = withSubsurface(ShaderLib.physical.fragmentShader, SKIN_SUBSURFACE);
    const own = shader.indexOf('#define RE_Direct RE_Direct_Subsurface');
    expect(own).toBeGreaterThan(shader.indexOf('#include <lights_physical_pars_fragment>'));
    expect(own).toBeLessThan(shader.indexOf('#include <lights_fragment_begin>'));
  });

  it('leaves a shader without physical lights as it is', () => {
    const { fragmentShader } = ShaderLib.lambert;
    expect(withSubsurface(fragmentShader, SKIN_SUBSURFACE)).toBe(fragmentShader);
  });

  it.each([SKIN_SUBSURFACE, LEAF_SUBSURFACE])(
    'adds nothing in full light or in full shade',
    (look) => {
      expect(scattered(1, look)).toEqual([0, 0, 0]);
      expect(scattered(-1, look)).toEqual([0, 0, 0]);
    },
  );

  it('is a red edge on skin', () => {
    const [red, green, blue] = scattered(0, SKIN_SUBSURFACE) as [number, number, number];
    expect(red).toBeGreaterThan(green * 2);
    expect(green).toBeGreaterThan(blue);
  });
});
