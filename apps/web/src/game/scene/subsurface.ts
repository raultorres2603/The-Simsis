/**
 * Light that goes into a surface and comes out next to where it went in: skin, leaves, thin cloth
 * (TASK-083).
 *
 * Real scattering needs a blur of the lit picture or a map of thickness. At the size a person has
 * on this screen what can be seen of it is that the edge of the shade is soft and coloured, so
 * that is all this does: light reaches a little past the edge, in the colour of what is under the
 * surface. It replaces one function of three.js, which is called with the light already in shadow
 * or not, so nothing glows behind a wall. It costs a few sums per light and no texture, and
 * nothing at all on Low, which is the only tier with hard (`BASIC`) shadows.
 */
import type { Material } from 'three';
import { glFloat } from '../glsl';
import { patchShader } from './nodePatches';

export interface SubsurfaceLook {
  /** How far past the edge of the shade light gets, as a cosine. */
  readonly wrap: number;
  /** Colour of the light that comes out, which may be over 1. */
  readonly tint: readonly [number, number, number];
}

/** Blood under the skin: a warm edge, close to the light. */
export const SKIN_SUBSURFACE: SubsurfaceLook = { wrap: 0.35, tint: [0.95, 0.34, 0.2] };
/** A leaf lets yellow green through. */
export const LEAF_SUBSURFACE: SubsurfaceLook = { wrap: 0.6, tint: [0.95, 1.05, 0.35] };

/** Key of the program of skin; every tone shares it. */
export const SKIN_KEY = 'skin-subsurface';

const LIGHTS_CHUNK = '#include <lights_physical_pars_fragment>';

/** Adds the scattered light to a physically based fragment shader; others stay as they are. */
export function withSubsurface(fragmentShader: string, { wrap, tint }: SubsurfaceLook): string {
  return fragmentShader.replace(
    LIGHTS_CHUNK,
    /* glsl */ `${LIGHTS_CHUNK}
#ifndef SHADOWMAP_TYPE_BASIC
void RE_Direct_Subsurface( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	float ssNdL = dot( geometryNormal, directLight.direction );
	float ssWrapped = saturate( ( ssNdL + ${glFloat(wrap)} ) / ${glFloat((1 + wrap) ** 2)} );
	float ssExtra = max( 0.0, ssWrapped - saturate( ssNdL ) );
	reflectedLight.directDiffuse += ssExtra * vec3( ${tint.map(glFloat).join(', ')} ) * directLight.color * BRDF_Lambert( material.diffuseContribution );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Subsurface
#endif`,
  );
}

/** Makes a material that the caller owns scatter light like skin. */
export function applySkinSurface(material: Material): void {
  patchShader(material, {
    key: SKIN_KEY,
    glsl: (shader) => {
      shader.fragmentShader = withSubsurface(shader.fragmentShader, SKIN_SUBSURFACE);
    },
    nodes: { subsurface: SKIN_SUBSURFACE },
  });
}
