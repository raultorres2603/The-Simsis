/**
 * Architectural glass shading (TASK-058).
 *
 * three.js multiplies a transparent material's whole output by its opacity, so
 * a pane at opacity 0.12 also keeps only 12% of its reflection: the mall glass
 * read as a faint tint with no reflection at all. This patch keeps the
 * reflection and lets only the body (diffuse) part fade:
 *
 *   colour = body * opacity + specular        (premultiplied)
 *   alpha  = opacity + F * (1 - opacity)      (Schlick Fresnel, F0 = 0.04)
 *
 * so a pane stays clear head-on, turns more reflective at grazing angles and
 * never becomes a mirror. The specular term is three.js's own (environment
 * map plus lights, already Fresnel-weighted by the BRDF).
 *
 * Tiers without an environment map (Low) add a cheap Fresnel-weighted sky
 * tint instead, so glass still reads as glass. The patch reads only built-in
 * shader variables and one colour uniform; it has no texture reads.
 *
 * `Material.clone()` does not copy `onBeforeCompile`: patch the owned clone.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { setNodePatch } from './nodePatches';

export interface GlassSurfaceOptions {
  /** Body fades with opacity while the reflection is kept (premultiplied output). */
  readonly transparent: boolean;
  /** Fresnel sky tint for tiers without an environment map; null disables it. */
  readonly sky: THREE.ColorRepresentation | null;
}

export interface GlassShaderLike {
  fragmentShader: string;
  uniforms: Record<string, { value: unknown }>;
}

/** Reflectance of glass at normal incidence (IOR 1.5). */
export const GLASS_F0 = 0.04;
/** Share of the sky tint that is visible head-on (the rest rises with Fresnel). */
const SKY_FLOOR = 0.16;

export function glassCacheKey(options: GlassSurfaceOptions): string {
  return `glass:${options.transparent ? 't' : 'o'}:${options.sky === null ? 'env' : 'sky'}`;
}

function glFloat(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}

/** Pure string transform, testable without a GL context. */
function patchGlassShader(
  shader: GlassShaderLike,
  options: GlassSurfaceOptions,
  sky: { value: THREE.Color },
): void {
  // Lambert (the Low mall tier) has no specular term.
  const specular = shader.fragmentShader.includes('vec3 totalSpecular')
    ? 'totalSpecular'
    : 'vec3( 0.0 )';
  const defines = [
    options.transparent ? '#define GS_TRANSPARENT' : '',
    options.sky !== null ? '#define GS_SKY' : '',
  ]
    .filter(Boolean)
    .join('\n');
  shader.uniforms.uGsSky = sky;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${defines}\nuniform vec3 uGsSky;`)
    .replace(
      '#include <opaque_fragment>',
      /* glsl */ `#include <opaque_fragment>
	{
		float gsNdV = clamp( abs( dot( nonPerturbedNormal, geometryViewDir ) ), 0.0, 1.0 );
		float gsF = ${glFloat(GLASS_F0)} + ${glFloat(1 - GLASS_F0)} * pow( 1.0 - gsNdV, 5.0 );
		vec3 gsSpecular = ${specular};
		#ifdef GS_SKY
			vec3 gsSky = uGsSky * mix( ${glFloat(SKY_FLOOR)}, 1.0, gsF );
		#else
			vec3 gsSky = vec3( 0.0 );
		#endif
		#ifdef GS_TRANSPARENT
			float gsAlpha = diffuseColor.a;
			float gsOut = gsAlpha + gsF * ( 1.0 - gsAlpha );
			vec3 gsPremultiplied = ( outgoingLight - gsSpecular ) * gsAlpha + gsSpecular + gsSky;
			// premultiplied_alpha_fragment multiplies by alpha again after tone mapping.
			gl_FragColor = vec4( gsPremultiplied / max( gsOut, 1e-4 ), gsOut );
		#else
			gl_FragColor.rgb += gsSky;
		#endif
	}`,
    );
}

/** Patches `material` in place. Returns the sky uniform (tests and tuning). */
export function applyGlassSurface(
  material: THREE.Material,
  options: GlassSurfaceOptions,
): { value: THREE.Color } {
  const sky = { value: new THREE.Color(options.sky ?? '#000000') };
  if (options.transparent) {
    material.transparent = true;
    material.premultipliedAlpha = true;
    material.depthWrite = false;
  }
  material.onBeforeCompile = (shader) => patchGlassShader(shader, options, sky);
  material.customProgramCacheKey = () => glassCacheKey(options);
  material.needsUpdate = true;
  setNodePatch(material, 'glass', { options, sky });
  return sky;
}

/**
 * Window body colour of the plaza buildings: darker than the old #7aaabd so
 * the Fresnel reflection, not the albedo, carries the pane (real windows look
 * dark from outside). The warm emissive still reads as a lit interior.
 */
export const GLASS_TINT = '#4f7584';

/** Light of a room seen from the street in daylight: hardly any. More makes the panes look like card. */
export const GLASS_GLOW = 0.05;

/** Low-tier sky tint (no environment map); matches the plaza's clear sky. */
export const GLASS_SKY_TINT = '#5d7f94';

/** Owned, patched clone of a (possibly shared) glass material. */
export function useGlassSurface<T extends THREE.Material>(base: T, hasEnvironment: boolean): T {
  const material = useMemo(() => {
    const clone = base.clone() as T;
    applyGlassSurface(clone, {
      transparent: false,
      sky: hasEnvironment ? null : GLASS_SKY_TINT,
    });
    return clone;
  }, [base, hasEnvironment]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}
