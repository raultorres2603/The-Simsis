/**
 * World-space surface shading for the plaza buildings (TASK-038).
 *
 * The building meshes are plain boxes, rounded boxes, and cones whose own UVs
 * run 0..1 per face. A tiling texture on those UVs gets a different density on
 * every face (stretching) and a tile that is as large as the whole wall. This
 * module patches a per-consumer clone of a staged `MeshStandardMaterial` so
 * that:
 *
 * 1. Albedo, normal, and roughness maps are sampled with metre-based,
 *    world-space projected UVs (dominant-axis box projection for walls, a
 *    slope-aligned frame for roofs). One tile always spans `tileMetres`, and the
 *    texture density is identical on every face and every building.
 * 2. Medium and above add low-frequency tint variation, a ground-contact grime
 *    gradient, and roughness variation, so a wall is never one flat colour.
 * 3. High and Ultra add faint vertical rain streaks and a second dirt octave.
 *
 * The patch reads no extra textures and no uniforms, so every consumer of the
 * same (kind, level, tile) shares one compiled program. Low tier keeps only the
 * world-space UV projection (a few ALU ops per fragment).
 *
 * `Material.clone()` does not copy `onBeforeCompile`, so the patch must be
 * applied to the clone owned by the consumer, never to the shared staged base.
 */

import { ShaderChunk, type MeshStandardMaterial } from 'three';
import { useEffect, useMemo } from 'react';
import type { GraphicsSetting } from '../settings/GraphicsConfig';
import { setNodePatch } from './nodePatches';

export type BuildingSurfaceKind = 'wall' | 'plinth' | 'roof' | 'trim';

/** 0 = world UVs only, 1 = + tint/grime/roughness variation, 2 = + rain streaks. */
export type BuildingSurfaceLevel = 0 | 1 | 2;

interface KindSpec {
  /** Metres covered by one texture tile. */
  readonly tileMetres: number;
  /** Strength of the ground-contact grime (0 disables it). */
  readonly grime: number;
  /** Darkest multiplier of the low-frequency tint noise. */
  readonly tintLow: number;
  /** Rain streak strength (High and Ultra only; 0 disables it). */
  readonly streaks: number;
  readonly roof: boolean;
}

export const BUILDING_SURFACE_KINDS: Readonly<Record<BuildingSurfaceKind, KindSpec>> = {
  wall: { tileMetres: 2.2, grime: 0.3, tintLow: 0.86, streaks: 0.14, roof: false },
  plinth: { tileMetres: 1.6, grime: 0.4, tintLow: 0.84, streaks: 0.08, roof: false },
  roof: { tileMetres: 2.0, grime: 0, tintLow: 0.92, streaks: 0, roof: true },
  trim: { tileMetres: 1.6, grime: 0.16, tintLow: 0.92, streaks: 0, roof: false },
};

export function buildingSurfaceLevel(setting: GraphicsSetting): BuildingSurfaceLevel {
  if (setting === 'low') return 0;
  if (setting === 'medium') return 1;
  return 2;
}

const MAP_UV_NAMES = /\b(?:vMapUv|vNormalMapUv|vRoughnessMapUv)\b/g;

/** A built-in chunk with its UV varyings replaced by the world-space `bsUv`. */
function worldUvChunk(name: keyof typeof ShaderChunk): string {
  return ShaderChunk[name].replace(MAP_UV_NAMES, 'bsUv');
}

function glFloat(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : String(value);
}

const VERTEX_HEADER = /* glsl */ `
varying vec3 bsWorldPos;
varying vec3 bsWorldNormal;
`;

const VERTEX_WORLD = /* glsl */ `
bsWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
bsWorldNormal = normalize( mat3( modelMatrix ) * normal );
`;

const FRAGMENT_HEADER = /* glsl */ `
varying vec3 bsWorldPos;
varying vec3 bsWorldNormal;

vec2 bsPlanar( vec3 p, vec3 n ) {
#ifdef BS_ROOF
  vec3 t = cross( vec3( 0.0, 1.0, 0.0 ), n );
  float tl = length( t );
  t = tl > 0.001 ? t / tl : vec3( 1.0, 0.0, 0.0 );
  vec3 b = cross( n, t );
  return vec2( dot( p, t ), dot( p, b ) );
#else
  vec3 a = abs( n );
  if ( a.y > 0.6 ) return p.xz;
  if ( a.x > a.z ) return vec2( p.z, p.y );
  return vec2( p.x, p.y );
#endif
}

#if BS_LEVEL >= 1
float bsHash( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}

float bsNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( bsHash( i ), bsHash( i + vec2( 1.0, 0.0 ) ), f.x ),
    mix( bsHash( i + vec2( 0.0, 1.0 ) ), bsHash( i + vec2( 1.0, 1.0 ) ), f.x ),
    f.y
  );
}
#endif
`;

const FRAGMENT_FACE = /* glsl */ `
vec3 bsFaceN = normalize( cross( dFdx( bsWorldPos ), dFdy( bsWorldPos ) ) );
if ( dot( bsFaceN, bsWorldNormal ) < 0.0 ) bsFaceN = -bsFaceN;
vec2 bsUv = bsPlanar( bsWorldPos, bsFaceN ) / BS_TILE;
`;

const FRAGMENT_VARIATION = /* glsl */ `
#if BS_LEVEL >= 1
  vec2 bsW = bsPlanar( bsWorldPos, bsFaceN );
  float bsLo = bsNoise( bsW * 0.22 ) * 0.6 + bsNoise( bsW * 0.61 + 7.3 ) * 0.4;
  float bsMid = bsNoise( bsW * 1.7 + 3.1 );
  float bsWall = 1.0 - smoothstep( 0.35, 0.65, abs( bsFaceN.y ) );
  diffuseColor.rgb *= mix( vec3( BS_TINT_LOW, BS_TINT_LOW + 0.01, BS_TINT_LOW + 0.04 ), vec3( 1.04, 1.03, 1.0 ), bsLo );
  float bsDirt = 0.0;
  #ifdef BS_USE_GRIME
    bsDirt = ( 1.0 - smoothstep( 0.0, 1.8, bsWorldPos.y ) ) * ( 0.45 + 0.9 * bsMid ) * bsWall;
    diffuseColor.rgb *= 1.0 - BS_GRIME * bsDirt;
  #endif
  #if BS_LEVEL >= 2 && defined( BS_USE_STREAKS )
    float bsStreak = smoothstep( 0.55, 0.9, bsNoise( vec2( ( bsWorldPos.x + bsWorldPos.z ) * 9.0, bsWorldPos.y * 0.45 ) ) );
    diffuseColor.rgb *= 1.0 - BS_STREAKS * bsStreak * bsWall * ( 0.4 + 0.6 * bsLo );
  #endif
#endif
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
#if BS_LEVEL >= 1
  roughnessFactor = clamp( roughnessFactor * ( 0.9 + 0.2 * bsMid ) + 0.05 * bsDirt, 0.04, 1.0 );
#endif
`;

export interface BuildingSurfaceOptions {
  readonly kind: BuildingSurfaceKind;
  readonly level: BuildingSurfaceLevel;
}

/** Stable program-cache key: every consumer with the same options shares one program. */
export function buildingSurfaceCacheKey({ kind, level }: BuildingSurfaceOptions): string {
  return `building-surface:${kind}:${level}`;
}

/** Pure shader-source transform (exported for tests). */
export function patchBuildingShaderSource(
  shader: { vertexShader: string; fragmentShader: string },
  { kind, level }: BuildingSurfaceOptions,
): void {
  const spec = BUILDING_SURFACE_KINDS[kind];
  const defines = [
    `#define BS_LEVEL ${level}`,
    `#define BS_TILE ${glFloat(spec.tileMetres)}`,
    `#define BS_GRIME ${glFloat(spec.grime)}`,
    `#define BS_STREAKS ${glFloat(spec.streaks)}`,
    `#define BS_TINT_LOW ${glFloat(spec.tintLow)}`,
    spec.roof ? '#define BS_ROOF' : '',
    spec.grime > 0 ? '#define BS_USE_GRIME' : '',
    spec.streaks > 0 ? '#define BS_USE_STREAKS' : '',
  ].join('\n');

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_WORLD}`);

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `${defines}\n#include <common>\n${FRAGMENT_HEADER}`)
    .replace('void main() {', `void main() {\n${FRAGMENT_FACE}`)
    .replace('#include <map_fragment>', `${worldUvChunk('map_fragment')}\n${FRAGMENT_VARIATION}`)
    .replace(
      '#include <roughnessmap_fragment>',
      `${worldUvChunk('roughnessmap_fragment')}\n${FRAGMENT_ROUGHNESS}`,
    )
    .replace('#include <normal_fragment_begin>', worldUvChunk('normal_fragment_begin'))
    .replace('#include <normal_fragment_maps>', worldUvChunk('normal_fragment_maps'));
}

/** Installs the patch on a material that this consumer owns. */
export function applyBuildingSurface(
  material: MeshStandardMaterial,
  options: BuildingSurfaceOptions,
): void {
  material.onBeforeCompile = (shader) => patchBuildingShaderSource(shader, options);
  material.customProgramCacheKey = () => buildingSurfaceCacheKey(options);
  material.needsUpdate = true;
  setNodePatch(material, 'building', options);
}

/**
 * Returns an owned, patched clone of `base`. The clone shares `base`'s texture
 * objects (no texture clone, no URL transform change) and is disposed when the
 * base, kind, or level changes or when the consumer unmounts.
 */
export function useBuildingSurface(
  base: MeshStandardMaterial,
  kind: BuildingSurfaceKind,
  level: BuildingSurfaceLevel,
): MeshStandardMaterial {
  const material = useMemo(() => {
    const clone = base.clone();
    applyBuildingSurface(clone, { kind, level });
    return clone;
  }, [base, kind, level]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}
