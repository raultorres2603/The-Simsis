import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createWaterClock,
  createWaterMaterial,
  patchWaterShaderSource,
  waterSurfaceCacheKey,
  waterSurfaceLevel,
  type WaterShaderLike,
  type WaterSurfaceLevel,
} from './waterSurface';

const POOL = { radius: 3, rippleOrigin: 2, rippleStrength: 0.3 } as const;

function shader(): WaterShaderLike {
  return {
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <normal_fragment_maps>\n}',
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
});
