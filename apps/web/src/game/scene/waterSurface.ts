/**
 * Light custom water shading for the plaza fountain (TASK-039).
 *
 * The fountain water is a few small `circleGeometry` discs. They were a single
 * flat blue `MeshStandardMaterial`. This module patches that material (no
 * planar reflection or refraction pass, no extra render target) so it:
 *
 * - blends two scrolling layers of the shared procedural normal map
 *   (Medium and above; Low keeps a single layer, Ultra adds a third fine one),
 * - tints from shallow at the rim to deep at the centre (all tiers),
 * - adds a cheap sky-coloured fresnel tint, while the real HDRI reflection
 *   comes from the scene environment on Medium and above (Low has none),
 * - emits soft sun sparkle (High and Ultra),
 * - spreads outward ripple rings from where the water falls (Medium and above),
 * - fades a thin foam band along the rim (High and Ultra).
 *
 * TASK-058 extends it (same program per level, no extra pass):
 * - the view direction is orthographic-aware, so Fresnel, alpha and sparkle
 *   follow the game camera instead of the fragment's offset from it,
 * - High and Ultra add two (Ultra three) analytic swell waves under the
 *   scrolling normals and impact foam where the falling water lands,
 * - a pool with `radius <= 0` has constant depth (rectangular basins such as
 *   the mall fountain), with no rim foam,
 * - High and Ultra can sample a selective planar reflection on top (see
 *   `reflections/planarReflection.ts`), chained after this patch.
 *
 * Everything animates from one shared `uWsTime` uniform that `useFrame` writes;
 * no React state changes per frame. Every material of one level shares one
 * compiled program, keyed by `customProgramCacheKey`, because only the uniform
 * values differ per pool.
 *
 * `Material.clone()` does not copy `onBeforeCompile`, so the patch is applied
 * to the material instance that owns the uniforms.
 */

import * as THREE from 'three';
import type { GraphicsSetting } from '../settings/GraphicsConfig';
import { setNodePatch } from './nodePatches';

/** 0 = Low, 1 = Medium, 2 = High, 3 = Ultra. */
export type WaterSurfaceLevel = 0 | 1 | 2 | 3;

export function waterSurfaceLevel(setting: GraphicsSetting): WaterSurfaceLevel {
  if (setting === 'low') return 0;
  if (setting === 'medium') return 1;
  if (setting === 'high') return 2;
  return 3;
}

/** Warm sun direction from `Lighting.tsx` (`[14, 22, 10]`), normalised at use. */
export const WATER_SUN_DIRECTION: readonly [number, number, number] = [14, 22, 10];

export interface WaterPoolSpec {
  /** Disc radius in metres; drives the shallow-to-deep tint and rim foam. */
  readonly radius: number;
  /** Radius where falling water lands and ripples start; negative disables ripples. */
  readonly rippleOrigin: number;
  /** Ripple slope strength; 0 disables ripples on this pool. */
  readonly rippleStrength: number;
  /** Sun sparkle strength on High and Ultra (default 0.45; indoor pools use less). */
  readonly sparkle?: number;
}

/** Rectangular basins: constant mid depth, no ripples, no rim foam. */
export const FLAT_POOL: WaterPoolSpec = { radius: 0, rippleOrigin: -1, rippleStrength: 0 };

export interface WaterUniforms {
  uWsTime: WaterClock;
  uWsShallow: { value: THREE.Color };
  uWsDeep: { value: THREE.Color };
  uWsSky: { value: THREE.Color };
  uWsRadius: { value: number };
  uWsRippleOrigin: { value: number };
  uWsRipple: { value: number };
  uWsSun: { value: THREE.Vector3 };
  uWsSparkle: { value: number };
}

/** Shared uniform holder; `set` is the single per-frame write. */
export interface WaterClock {
  value: number;
  set(seconds: number): void;
}

export function createWaterClock(): WaterClock {
  return {
    value: 0,
    set(seconds) {
      this.value = seconds;
    },
  };
}

export function waterSurfaceCacheKey(level: WaterSurfaceLevel): string {
  return `water-surface:${level}`;
}

const VERTEX_HEADER = /* glsl */ `
varying vec2 wsLocal;
`;

const VERTEX_LOCAL = /* glsl */ `
wsLocal = position.xy;
`;

function fragmentHeader(level: WaterSurfaceLevel): string {
  return /* glsl */ `
#define WS_LEVEL ${level}
uniform float uWsTime;
uniform vec3 uWsShallow;
uniform vec3 uWsDeep;
uniform vec3 uWsSky;
uniform float uWsRadius;
uniform float uWsRippleOrigin;
uniform float uWsRipple;
uniform vec3 uWsSun;
uniform float uWsSparkle;
varying vec2 wsLocal;
`;
}

/**
 * Replaces `normal_fragment_maps`. It needs `tbn`, `normal`, `diffuseColor`,
 * and `totalEmissiveRadiance` from the standard fragment prologue, which all
 * exist before this chunk in three r187.
 */
function fragmentNormalAndColor(): string {
  return /* glsl */ `
#ifdef USE_NORMALMAP_TANGENTSPACE
	vec2 wsUvA = vNormalMapUv + vec2( uWsTime * 0.021, uWsTime * 0.013 );
	vec3 wsMapN = texture2D( normalMap, wsUvA ).xyz * 2.0 - 1.0;
	#if WS_LEVEL >= 1
		vec2 wsUvB = vec2( vNormalMapUv.y * 1.63 - uWsTime * 0.017, vNormalMapUv.x * 1.63 + uWsTime * 0.024 );
		vec3 wsMapB = texture2D( normalMap, wsUvB ).xyz * 2.0 - 1.0;
		wsMapN.xy = ( wsMapN.xy + wsMapB.xy ) * 0.7071;
	#endif
	#if WS_LEVEL >= 3
		vec2 wsUvC = vNormalMapUv * 3.1 + vec2( uWsTime * 0.011, - uWsTime * 0.019 );
		wsMapN.xy += ( texture2D( normalMap, wsUvC ).xy * 2.0 - 1.0 ) * 0.35;
	#endif
	wsMapN.xy *= normalScale;

	float wsR = length( wsLocal );
	// radius <= 0: constant depth (0.5 keeps the depth tint mid-way and the rim foam off).
	float wsRel = uWsRadius > 0.0 ? wsR / uWsRadius : 0.5;

	#if WS_LEVEL >= 2
		// Analytic swell under the scrolling detail: long, slow, crossing waves.
		const vec2 wsDirA = vec2( 0.83, 0.55 );
		const vec2 wsDirB = vec2( -0.42, 0.91 );
		wsMapN.xy += wsDirA * cos( dot( wsLocal, wsDirA ) * 2.3 + uWsTime * 1.1 ) * 0.035;
		wsMapN.xy += wsDirB * cos( dot( wsLocal, wsDirB ) * 3.4 - uWsTime * 1.45 ) * 0.022;
		#if WS_LEVEL >= 3
			const vec2 wsDirC = vec2( 0.97, -0.24 );
			wsMapN.xy += wsDirC * cos( dot( wsLocal, wsDirC ) * 5.9 + uWsTime * 1.9 ) * 0.012;
		#endif
	#endif

	#if WS_LEVEL >= 1
		if ( uWsRipple > 0.0 ) {
			float wsD = wsR - uWsRippleOrigin;
			float wsBand = smoothstep( - 0.05, 0.18, wsD ) * exp( - max( wsD, 0.0 ) * 2.4 );
			float wsWave = cos( wsD * 17.0 - uWsTime * 2.7 ) * wsBand;
			wsMapN.xy += ( wsLocal / max( wsR, 0.001 ) ) * wsWave * uWsRipple * 0.6;
		}
	#endif

	wsMapN.z = sqrt( max( 1.0 - dot( wsMapN.xy, wsMapN.xy ), 0.05 ) );
	normal = normalize( tbn * wsMapN );

	float wsDepth = smoothstep( 1.0, 0.3, wsRel );
	vec3 wsViewDir = isOrthographic ? vec3( 0.0, 0.0, 1.0 ) : normalize( vViewPosition );
	float wsFres = pow( 1.0 - saturate( dot( normal, wsViewDir ) ), 4.0 );

	vec3 wsColor = mix( uWsShallow, uWsDeep, wsDepth );
	#if WS_LEVEL == 0
		wsColor = mix( wsColor, uWsSky, wsFres * 0.35 );
	#else
		wsColor = mix( wsColor, uWsSky, wsFres * 0.12 );
	#endif
	diffuseColor.rgb = wsColor;
	diffuseColor.a = clamp( diffuseColor.a * mix( 0.8, 1.08, wsDepth ) + wsFres * 0.5, 0.0, 1.0 );

	#if WS_LEVEL >= 2
		vec3 wsSunView = normalize( mat3( viewMatrix ) * uWsSun );
		vec3 wsHalf = normalize( wsSunView + wsViewDir );
		float wsNh = saturate( dot( normal, wsHalf ) );
		float wsSpark = pow( wsNh, 520.0 );
		#if WS_LEVEL >= 3
			wsSpark += pow( wsNh, 1400.0 ) * 1.6;
		#endif
		totalEmissiveRadiance += vec3( 1.0, 0.97, 0.9 ) * wsSpark * uWsSparkle;

		float wsFoamBand = smoothstep( 0.9, 0.995, wsRel );
		// Impact foam where the falling water lands (pools with ripples only).
		if ( uWsRipple > 0.0 ) {
			wsFoamBand = max( wsFoamBand, exp( - abs( wsR - uWsRippleOrigin ) * 11.0 ) * 0.8 );
		}
		float wsFoamNoise = 0.55 + 0.45 * wsMapN.x * 4.0;
		float wsFoam = wsFoamBand * clamp( wsFoamNoise, 0.0, 1.0 );
		diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.93, 0.98, 1.0 ), wsFoam * 0.5 );
		diffuseColor.a = clamp( diffuseColor.a + wsFoam * 0.2, 0.0, 1.0 );
	#endif
#endif
`;
}

export interface WaterShaderLike {
  vertexShader: string;
  fragmentShader: string;
  uniforms: Record<string, { value: unknown }>;
}

/** Pure string transform so the patch can be tested without a GL context. */
export function patchWaterShaderSource(
  shader: WaterShaderLike,
  level: WaterSurfaceLevel,
  uniforms: WaterUniforms,
): void {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_LOCAL}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${fragmentHeader(level)}`)
    .replace('#include <normal_fragment_maps>', fragmentNormalAndColor());
}

export interface WaterMaterialOptions {
  readonly level: WaterSurfaceLevel;
  readonly normalMap: THREE.Texture;
  /** Shared by every water material; `useFrame` writes `.value` once per frame. */
  readonly time: WaterClock;
  readonly pool: WaterPoolSpec;
}

const SHALLOW = '#8fd9ea';
const DEEP = '#1f7aa4';
const SKY = '#cfeaf8';

/**
 * Creates one patched water material. Only the uniform values differ between
 * pools; the program is shared per level.
 */
export function createWaterMaterial(options: WaterMaterialOptions): THREE.MeshStandardMaterial {
  const { level, normalMap, time, pool } = options;
  const uniforms: WaterUniforms = {
    uWsTime: time,
    uWsShallow: { value: new THREE.Color(SHALLOW) },
    uWsDeep: { value: new THREE.Color(DEEP) },
    uWsSky: { value: new THREE.Color(SKY) },
    uWsRadius: { value: pool.radius },
    uWsRippleOrigin: { value: pool.rippleOrigin },
    uWsRipple: { value: level >= 1 ? pool.rippleStrength : 0 },
    uWsSun: { value: new THREE.Vector3(...WATER_SUN_DIRECTION).normalize() },
    uWsSparkle: { value: level >= 2 ? (pool.sparkle ?? 0.45) : 0 },
  };
  const material = new THREE.MeshStandardMaterial({
    color: '#66c4e6',
    emissive: '#2a7f9e',
    emissiveIntensity: level === 0 ? 0.14 : 0.08,
    roughness: level === 0 ? 0.34 : 0.12,
    metalness: 0,
    normalMap,
    normalScale: new THREE.Vector2(level === 0 ? 0.1 : 0.15, level === 0 ? 0.1 : 0.15),
    // Low has no HDRI, so the environment term is zero there anyway.
    envMapIntensity: level === 0 ? 0 : 1.25,
    transparent: true,
    opacity: 0.8,
  });
  material.onBeforeCompile = (shader) => patchWaterShaderSource(shader, level, uniforms);
  material.customProgramCacheKey = () => waterSurfaceCacheKey(level);
  setNodePatch(material, 'water', { level, uniforms, normalMap });
  material.needsUpdate = true;
  return material;
}
