import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyGlassSurface,
  glassCacheKey,
  GLASS_SKY_TINT,
  type GlassShaderLike,
} from './glassSurface';

const STANDARD_TAIL =
  'vec3 totalSpecular = reflectedLight.indirectSpecular;\n#include <opaque_fragment>\n#include <premultiplied_alpha_fragment>';
const LAMBERT_TAIL = '#include <opaque_fragment>\n#include <premultiplied_alpha_fragment>';

function source(tail: string): GlassShaderLike {
  return { fragmentShader: `#include <common>\nvoid main() {\n${tail}\n}`, uniforms: {} };
}

function compile(material: THREE.Material, tail = STANDARD_TAIL): GlassShaderLike {
  const shader = source(tail);
  material.onBeforeCompile(
    shader as unknown as THREE.WebGLProgramParametersWithUniforms,
    {} as THREE.WebGLRenderer,
  );
  return shader;
}

describe('glass surface', () => {
  it('keeps the reflection of transparent glass and fades only its body', () => {
    const material = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.12 });
    applyGlassSurface(material, { transparent: true, sky: null });
    expect(material.premultipliedAlpha).toBe(true);
    expect(material.depthWrite).toBe(false);
    const shader = compile(material);
    expect(shader.fragmentShader).toContain('#define GS_TRANSPARENT');
    expect(shader.fragmentShader).not.toContain('#define GS_SKY');
    expect(shader.fragmentShader).toContain('vec3 gsSpecular = totalSpecular;');
    expect(shader.fragmentShader).toContain(
      '( outgoingLight - gsSpecular ) * gsAlpha + gsSpecular',
    );
    // The patch runs after three's own output and before its premultiply.
    const patch = shader.fragmentShader.indexOf('gsOut');
    expect(patch).toBeGreaterThan(shader.fragmentShader.indexOf('#include <opaque_fragment>'));
    expect(patch).toBeLessThan(
      shader.fragmentShader.indexOf('#include <premultiplied_alpha_fragment>'),
    );
  });

  it('gives Lambert glass (Low) a Fresnel sky tint instead of a specular term', () => {
    const material = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.2 });
    const sky = applyGlassSurface(material, { transparent: true, sky: GLASS_SKY_TINT });
    const shader = compile(material, LAMBERT_TAIL);
    expect(shader.fragmentShader).toContain('#define GS_SKY');
    expect(shader.fragmentShader).toContain('vec3 gsSpecular = vec3( 0.0 );');
    expect(shader.uniforms.uGsSky).toBe(sky);
    expect(sky.value.getHexString()).toBe(new THREE.Color(GLASS_SKY_TINT).getHexString());
  });

  it('leaves opaque windows opaque and only adds the tint where there is no environment', () => {
    const material = new THREE.MeshStandardMaterial();
    applyGlassSurface(material, { transparent: false, sky: null });
    expect(material.transparent).toBe(false);
    expect(material.premultipliedAlpha).toBe(false);
    const shader = compile(material);
    expect(shader.fragmentShader).not.toContain('#define GS_TRANSPARENT');
    expect(shader.fragmentShader).toContain('gl_FragColor.rgb += gsSky;');
  });

  it('keys one program per variant', () => {
    const keys = new Set([
      glassCacheKey({ transparent: true, sky: null }),
      glassCacheKey({ transparent: true, sky: GLASS_SKY_TINT }),
      glassCacheKey({ transparent: false, sky: null }),
      glassCacheKey({ transparent: false, sky: GLASS_SKY_TINT }),
    ]);
    expect(keys.size).toBe(4);
    const material = new THREE.MeshStandardMaterial();
    applyGlassSurface(material, { transparent: false, sky: GLASS_SKY_TINT });
    expect(material.customProgramCacheKey()).toBe(
      glassCacheKey({ transparent: false, sky: '#000000' }),
    );
  });
});
