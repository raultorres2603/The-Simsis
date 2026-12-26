import { MeshStandardMaterial, ShaderLib, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { getNodePatches } from '../nodePatches';
import {
  LEAF_CARD_KEY,
  LEAF_SURFACE_KEY,
  applyLeafCard,
  applyLeafSurface,
  patchLeafCardShader,
  patchLeafShader,
} from './leafSurface';

const source = () => ({
  vertexShader: ShaderLib.physical.vertexShader,
  fragmentShader: ShaderLib.physical.fragmentShader,
});

describe('patchLeafShader', () => {
  it('finds every place it changes in the shader of this version of three.js', () => {
    const shader = source();
    patchLeafShader(shader);
    expect(shader.vertexShader).toContain('vLfNormal = lfTurn');
    expect(shader.fragmentShader).toContain('uniform sampler2D uLfMat;');
    expect(shader.fragmentShader).toContain('discard;');
    expect(shader.fragmentShader).toContain('vec2 lfLean');
    expect(shader.fragmentShader).toContain('#define RE_Direct RE_Direct_Subsurface');
  });
});

describe('applyLeafSurface', () => {
  it('reads one texture instead of three, and shares one program between sizes of leaf', () => {
    const map = new Texture();
    const hedge = new MeshStandardMaterial({ map, normalMap: map, roughnessMap: map });
    const blossom = new MeshStandardMaterial();
    applyLeafSurface(hedge);
    applyLeafSurface(blossom, { leafScale: 0.5 });
    expect([hedge.map, hedge.normalMap, hedge.roughnessMap]).toEqual([null, null, null]);
    expect(hedge.customProgramCacheKey()).toBe(LEAF_SURFACE_KEY);
    expect(blossom.customProgramCacheKey()).toBe(LEAF_SURFACE_KEY);
    const [large, small] = [hedge, blossom].map((each) => getNodePatches(each)!.leaves!);
    expect(small!.uLfTile.value).toBeCloseTo(large!.uLfTile.value * 2);
    expect(small!.uLfMat.value).toBe(large!.uLfMat.value);
  });
});

describe('leaf cards', () => {
  it('keep their maps and lose the dark side', () => {
    const map = new Texture();
    const card = new MeshStandardMaterial({ map });
    applyLeafCard(card);
    expect(card.map).toBe(map);
    expect(card.customProgramCacheKey()).toBe(LEAF_CARD_KEY);
    const shader = source();
    patchLeafCardShader(shader);
    expect(shader.fragmentShader).toContain('normalize( vNormal ), 0.8 )');
  });
});
