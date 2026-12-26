/**
 * Surface of a mass of leaves (TASK-083), for materials on Medium and above.
 *
 * Hedges, shrubs and crowns are solid shapes: balls, boxes, lumps of a model. This patch covers
 * them with the leaf mat (`leafMat.ts`), laid in metres from the side that each part faces, so it
 * neither stretches nor pinches whatever the shape is:
 *
 * - every leaf is lit on its own, and the gaps between them are dark,
 * - at the outline the gaps are holes, so a ball ends in leaves and not in a circle,
 * - light gets a little through them (`subsurface.ts`).
 *
 * It reads one texture where the old material read three.
 */
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import type { GraphicsSetting } from '../../settings/GraphicsConfig';
import { setNodePatch } from '../nodePatches';
import { LEAF_SUBSURFACE, withSubsurface } from '../subsurface';
import { leafMatTexture } from './leafMat';
import { LEAF_MAT_MEAN, LEAF_MAT_METRES } from './leafMatSize';

export interface LeafSurfaceOptions {
  /** 1 is a common shrub; blossom and small-leaved plants use less. */
  readonly leafScale: number;
}

const COMMON_LEAVES: LeafSurfaceOptions = { leafScale: 1 };

const VERTEX_HEADER = /* glsl */ `
varying vec3 vLfPosition;
varying vec3 vLfNormal;
`;

const VERTEX_WORLD = /* glsl */ `
#ifdef USE_INSTANCING
	mat4 lfModel = modelMatrix * instanceMatrix;
#else
	mat4 lfModel = modelMatrix;
#endif
vLfPosition = ( lfModel * vec4( transformed, 1.0 ) ).xyz;
// Divided twice by the scale of each axis: a squashed ball keeps its true normal.
mat3 lfTurn = mat3( lfModel );
vec3 lfScale = vec3( dot( lfTurn[ 0 ], lfTurn[ 0 ] ), dot( lfTurn[ 1 ], lfTurn[ 1 ] ), dot( lfTurn[ 2 ], lfTurn[ 2 ] ) );
vLfNormal = lfTurn * ( objectNormal / lfScale );
`;

const FRAGMENT_HEADER = /* glsl */ `
uniform sampler2D uLfMat;
uniform float uLfTile;
varying vec3 vLfPosition;
varying vec3 vLfNormal;
`;

const glFloat = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value));

/** The mat from the side the surface faces; the noise breaks the line where the side changes. */
const FRAGMENT_LEAVES = /* glsl */ `
vec3 lfNormal = normalize( vLfNormal );
vec3 lfSide = abs( lfNormal ) + 0.1 * sin( vLfPosition.yzx * 23.0 );
vec3 lfAcross;
vec3 lfUp;
if ( lfSide.y > max( lfSide.x, lfSide.z ) ) {
	lfAcross = vec3( 1.0, 0.0, 0.0 );
	lfUp = vec3( 0.0, 0.0, 1.0 );
} else {
	lfAcross = lfSide.x > lfSide.z ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
	lfUp = vec3( 0.0, 1.0, 0.0 );
}
vec3 lfLeaf = texture2D( uLfMat, vec2( dot( vLfPosition, lfAcross ), dot( vLfPosition, lfUp ) ) * uLfTile ).rgb;
float lfFacing = abs( ( viewMatrix * vec4( lfNormal, 0.0 ) ).z );
if ( lfLeaf.r < 0.5 - lfFacing * 1.5 ) discard;
diffuseColor.rgb *= lfLeaf.r * ${glFloat(1 / LEAF_MAT_MEAN)};
// No two leaves are of one age: some are yellower, some bluer.
diffuseColor.rgb *= mix( vec3( 1.22, 1.04, 0.72 ), vec3( 0.86, 0.96, 1.02 ), lfLeaf.g );
`;

const FRAGMENT_NORMAL = /* glsl */ `
vec2 lfLean = lfLeaf.gb * 2.0 - 1.0;
normal = normalize( ( viewMatrix * vec4( lfNormal + lfAcross * lfLean.x + lfUp * lfLean.y, 0.0 ) ).xyz );
`;

export const LEAF_SURFACE_KEY = 'leaf-surface';

/** Pure text, so it can be tested without a GPU. */
export function patchLeafShader(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_WORLD}`);
  shader.fragmentShader = withSubsurface(shader.fragmentShader, LEAF_SUBSURFACE)
    .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
    .replace('#include <map_fragment>', FRAGMENT_LEAVES)
    .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL);
}

/** Turns a material that the caller owns into foliage. Its colour is the colour of the leaves. */
export function applyLeafSurface(
  material: THREE.MeshStandardMaterial,
  { leafScale }: LeafSurfaceOptions = COMMON_LEAVES,
): void {
  const uniforms = {
    uLfMat: { value: leafMatTexture() },
    uLfTile: { value: 1 / (LEAF_MAT_METRES * leafScale) },
  };
  material.map = null;
  material.normalMap = null;
  material.roughnessMap = null;
  material.roughness = 0.62;
  material.metalness = 0;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    patchLeafShader(shader);
  };
  material.customProgramCacheKey = () => LEAF_SURFACE_KEY;
  setNodePatch(material, 'leaves', uniforms);
  material.needsUpdate = true;
}

export const LEAF_CARD_KEY = 'leaf-card';

/** Keeps the normal of the geometry on both faces of a card: loose leaves have no dark back. */
export function patchLeafCardShader(shader: { fragmentShader: string }): void {
  shader.fragmentShader = withSubsurface(shader.fragmentShader, LEAF_SUBSURFACE).replace(
    '#include <lights_physical_fragment>',
    'normal = normalize( mix( normal, normalize( vNormal ), 0.8 ) );\n#include <lights_physical_fragment>',
  );
}

/** For alpha-cut cards of loose leaves, which keep their own maps. The caller owns `material`. */
export function applyLeafCard(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = patchLeafCardShader;
  material.customProgramCacheKey = () => LEAF_CARD_KEY;
  material.needsUpdate = true;
}

/** A copy of `base` covered in leaves, owned by the caller; on Low, `base` itself. */
export function useLeafSurface(
  base: THREE.MeshStandardMaterial,
  graphics: GraphicsSetting,
  options: LeafSurfaceOptions = COMMON_LEAVES,
): THREE.MeshStandardMaterial {
  const { leafScale } = options;
  const covered = useMemo(() => {
    if (graphics === 'low') return null;
    const clone = base.clone();
    applyLeafSurface(clone, { leafScale });
    return clone;
  }, [base, graphics, leafScale]);
  useEffect(() => () => covered?.dispose(), [covered]);
  return covered ?? base;
}

/** The same for cards whose material somebody else loads: a copy, or nothing until it is there. */
export function useLeafCard(
  base: THREE.MeshStandardMaterial | null,
  graphics: GraphicsSetting,
): THREE.MeshStandardMaterial | null {
  const lit = useMemo(() => {
    if (!base || graphics === 'low') return null;
    const clone = base.clone();
    applyLeafCard(clone);
    return clone;
  }, [base, graphics]);
  useEffect(() => () => lit?.dispose(), [lit]);
  return lit ?? base;
}
