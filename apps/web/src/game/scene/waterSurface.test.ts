import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createWaterClock,
  createWaterMaterial,
  FLAT_POOL,
  patchWaterShaderSource,
  waterSurfaceCacheKey,
  waterSurfaceLevel,
  type WaterShaderLike,
  type WaterSurfaceLevel,
} from './waterSurface';
import { getNodePatches } from './nodePatches';

const POOL = { radius: 3, rippleOrigin: 2, rippleStrength: 0.3 } as const;

function shader(): WaterShaderLike {
  return {
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader:
      '#include <common>\n#include <normalmap_pars_fragment>\nvoid main() {\n#include <normal_fragment_maps>\n}',
    uniforms: {},
  };
}

function patched(level: WaterSurfaceLevel) {
  const time = createWaterClock();
  const texture = new THREE.Texture();
  const material = createWaterMaterial({ level, normalMap: texture, time, pool: POOL });
  const compiled = shader();
  material.onBeforeCompile!(
    compiled as unknown as THREE.WebGLProgramParametersWithUniforms,
    {} as THREE.WebGLRenderer,
  );
  const out = { compiled, material, time };
  return out;
}

describe('water surface shading', () => {
  it('registers a node descriptor with the same uniforms for the WebGPU renderer', () => {
    const { compiled, material, time } = patched(2);
    const patch = getNodePatches(material)?.water;
    expect(patch?.level).toBe(2);
    expect(patch?.normalMap).toBe(material.normalMap);
    expect(patch?.uniforms.uWsTime).toBe(time);
    // One write per frame drives both back ends.
    expect(compiled.uniforms.uWsShallow).toBe(patch?.uniforms.uWsShallow);
  });

  it('maps each graphics tier to its own level', () => {
    expect(waterSurfaceLevel('low')).toBe(0);
    expect(waterSurfaceLevel('medium')).toBe(1);
    expect(waterSurfaceLevel('high')).toBe(2);
    expect(waterSurfaceLevel('ultra')).toBe(3);
  });

  it('injects the level, the local position varying, and the shared time uniform', () => {
    const { compiled, time } = patched(2);
    expect(compiled.fragmentShader).toContain('#define WS_LEVEL 2');
    expect(compiled.fragmentShader).not.toContain('#include <normal_fragment_maps>');
    expect(compiled.vertexShader).toContain('wsLocal = position.xy;');
    expect(compiled.uniforms.uWsTime).toBe(time);
  });

  it('keeps tier features gated in the shader and in the uniforms', () => {
    const low = patched(0);
    const high = patched(2);
    expect(low.compiled.fragmentShader).toContain('#if WS_LEVEL >= 1');
    expect((low.compiled.uniforms.uWsRipple as { value: number }).value).toBe(0);
    expect((low.compiled.uniforms.uWsSparkle as { value: number }).value).toBe(0);
    expect((high.compiled.uniforms.uWsRipple as { value: number }).value).toBeGreaterThan(0);
    expect((high.compiled.uniforms.uWsSparkle as { value: number }).value).toBeGreaterThan(0);
    // Low has no HDRI, so it gets no environment reflection.
    expect(low.material.envMapIntensity).toBe(0);
    expect(high.material.envMapIntensity).toBeGreaterThan(0);
  });

  it('shares one program per level and separates levels', () => {
    const a = patched(1).material;
    const b = patched(1).material;
    expect(a.customProgramCacheKey!()).toBe(b.customProgramCacheKey!());
    expect(waterSurfaceCacheKey(1)).not.toBe(waterSurfaceCacheKey(2));
  });

  it('uses one shared time value across pools so a single write animates all', () => {
    const time = createWaterClock();
    const texture = new THREE.Texture();
    const a = createWaterMaterial({ level: 1, normalMap: texture, time, pool: POOL });
    const b = createWaterMaterial({
      level: 1,
      normalMap: texture,
      time,
      pool: { ...POOL, radius: 1 },
    });
    const sa = shader();
    const sb = shader();
    a.onBeforeCompile!(sa as never, {} as never);
    b.onBeforeCompile!(sb as never, {} as never);
    time.set(4);
    expect((sa.uniforms.uWsTime as { value: number }).value).toBe(4);
    expect((sb.uniforms.uWsTime as { value: number }).value).toBe(4);
    expect((sb.uniforms.uWsRadius as { value: number }).value).toBe(1);
  });

  it('patches the source string without a GL context', () => {
    const s = shader();
    const time = createWaterClock();
    const out = createWaterMaterial({
      level: 3,
      normalMap: new THREE.Texture(),
      time,
      pool: POOL,
    });
    out.onBeforeCompile!(s as never, {} as never);
    expect(patchWaterShaderSource).toBeTypeOf('function');
    expect(s.fragmentShader).toContain('WS_LEVEL >= 3');
  });

  it('follows the orthographic game camera for Fresnel, alpha and sparkle', () => {
    const { compiled } = patched(2);
    expect(compiled.fragmentShader).toContain(
      'isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition )',
    );
  });

  it('adds swell waves and impact foam on High and Ultra only', () => {
    const source = patched(1).compiled.fragmentShader;
    // Every tier shares the source; the WS_LEVEL gates decide what compiles.
    const swell = source.indexOf('wsDirA');
    expect(swell).toBeGreaterThan(source.indexOf('#if WS_LEVEL >= 2'));
    expect(source).toContain('const vec2 wsDirC');
    expect(source).toContain('uWsRippleOrigin ) * 11.0');
  });

  it('shows a lit bottom under clear water on Medium and above, and nothing of it on Low', () => {
    const low = patched(0);
    const medium = patched(1);
    expect(low.compiled.fragmentShader).not.toContain('vec3 wsBody(');
    expect(low.material.transparent).toBe(true);
    const source = medium.compiled.fragmentShader;
    // The body reads `normalMap`, so it has to come after the chunk that declares it.
    expect(source.indexOf('vec3 wsBody(')).toBeGreaterThan(
      source.indexOf('#include <normalmap_pars_fragment>'),
    );
    expect(medium.material.transparent).toBe(false);
    expect(medium.compiled.uniforms.uWsDepth).toEqual({ value: 0.5 });
  });

  it('supports constant-depth basins and per-pool sparkle', () => {
    const time = createWaterClock();
    const material = createWaterMaterial({
      level: 3,
      normalMap: new THREE.Texture(),
      time,
      pool: { ...FLAT_POOL, sparkle: 0.2 },
    });
    const s = shader();
    material.onBeforeCompile!(s as never, {} as never);
    expect((s.uniforms.uWsRadius as { value: number }).value).toBe(0);
    expect((s.uniforms.uWsRipple as { value: number }).value).toBe(0);
    expect((s.uniforms.uWsSparkle as { value: number }).value).toBe(0.2);
    expect(s.fragmentShader).toContain('uWsRadius > 0.0 ? wsR / uWsRadius : 0.5');
    expect((patched(3).compiled.uniforms.uWsSparkle as { value: number }).value).toBe(0.45);
  });
});
