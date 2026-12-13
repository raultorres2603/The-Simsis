import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_SURFACE_KINDS,
  buildingSurfaceCacheKey,
  buildingSurfaceLevel,
  patchBuildingShaderSource,
  type BuildingSurfaceKind,
  type BuildingSurfaceLevel,
} from './buildingSurface';

function patched(kind: BuildingSurfaceKind, level: BuildingSurfaceLevel) {
  const shader = {
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader: [
      '#include <common>',
      'void main() {',
      '#include <map_fragment>',
      '#include <roughnessmap_fragment>',
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_maps>',
      '}',
    ].join('\n'),
  };
  patchBuildingShaderSource(shader, { kind, level });
  return shader;
}

describe('building surface shading', () => {
  it('maps every graphics tier to a monotonically richer level', () => {
    expect(buildingSurfaceLevel('low')).toBe(0);
    expect(buildingSurfaceLevel('medium')).toBe(1);
    expect(buildingSurfaceLevel('high')).toBe(2);
    expect(buildingSurfaceLevel('ultra')).toBe(2);
  });

  it('projects every map through the metre-based world UV', () => {
    const { fragmentShader, vertexShader } = patched('wall', 0);
    expect(vertexShader).toContain('bsWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    expect(fragmentShader).toContain('vec2 bsUv = bsPlanar( bsWorldPos, bsFaceN ) / BS_TILE;');
    const maps = ShaderChunk.map_fragment.match(/vMapUv/g)?.length ?? 0;
    expect(maps).toBeGreaterThan(0);
    // The built-in UV varyings never survive in the sampled chunks.
    expect(fragmentShader).not.toMatch(/\b(?:vMapUv|vNormalMapUv|vRoughnessMapUv)\b/);
    expect(fragmentShader).toContain('texture2D( map, bsUv )');
    expect(fragmentShader).toContain('texture2D( normalMap, bsUv )');
    expect(fragmentShader).toContain('texture2D( roughnessMap, bsUv )');
  });

  it('writes the level and tile size into the shader and keeps one program per key', () => {
    const wall = patched('wall', 2).fragmentShader;
    expect(wall).toContain('#define BS_LEVEL 2');
    expect(wall).toContain('#define BS_TILE 2.2');
    expect(wall).toContain('#define BS_USE_GRIME');
    expect(wall).toContain('#define BS_USE_STREAKS');
    expect(wall).not.toContain('#define BS_ROOF');
    const roof = patched('roof', 1).fragmentShader;
    expect(roof).toContain('#define BS_ROOF');
    expect(roof).not.toContain('#define BS_USE_GRIME');
    expect(buildingSurfaceCacheKey({ kind: 'wall', level: 1 })).toBe('building-surface:wall:1');
    expect(buildingSurfaceCacheKey({ kind: 'wall', level: 1 })).not.toBe(
      buildingSurfaceCacheKey({ kind: 'roof', level: 1 }),
    );
  });

  it('keeps every kind within sane physical tile sizes', () => {
    for (const spec of Object.values(BUILDING_SURFACE_KINDS)) {
      expect(spec.tileMetres).toBeGreaterThanOrEqual(1);
      expect(spec.tileMetres).toBeLessThanOrEqual(4);
      expect(spec.grime).toBeLessThanOrEqual(0.5);
    }
  });
});
