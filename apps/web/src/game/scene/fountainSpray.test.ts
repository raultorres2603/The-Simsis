import { ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { createSprayMaterial } from './fountainSpray';
import { createWaterClock } from './waterSurface';

const compile = (level: 0 | 1) => {
  const time = createWaterClock();
  const material = createSprayMaterial(level, time);
  const shader = { ...ShaderLib.physical, uniforms: {} as Record<string, unknown> };
  material.onBeforeCompile(
    shader as unknown as WebGLProgramParametersWithUniforms,
    {} as WebGLRenderer,
  );
  return { material, shader, time };
};

describe('createSprayMaterial', () => {
  it('breaks the streams with the clock of the pools', () => {
    const { material, shader, time } = compile(1);
    expect(shader.uniforms.uSpTime).toBe(time);
    expect(shader.fragmentShader).toContain('diffuseColor.a *= mix(');
    expect(shader.vertexShader).toContain('vSpPhase = position.x');
    // The gaps run along the tubes, which needs their UVs without any texture.
    expect(material.defines).toHaveProperty('USE_UV');
  });

  it('is left alone on Low', () => {
    const { material, shader } = compile(0);
    expect(shader.fragmentShader).toBe(ShaderLib.physical.fragmentShader);
    expect(material.envMapIntensity).toBe(0);
  });
});
