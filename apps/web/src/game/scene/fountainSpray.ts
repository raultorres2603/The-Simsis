/**
 * Water in the air (TASK-083): jets and drops of the plaza fountain. A stream leaves the nozzle
 * whole and breaks up on the way down. The tubes do not move, so what moves is where they can be
 * seen: gaps that run along them, more of them towards the end.
 */
import { MeshStandardMaterial } from 'three';
import { patchShader } from './nodePatches';
import type { WaterClock, WaterSurfaceLevel } from './waterSurface';

const VERTEX_HEADER = /* glsl */ `
varying float vSpPhase;
`;
const VERTEX_PHASE = /* glsl */ `
vSpPhase = position.x * 3.1 + position.z * 2.3;
`;
const FRAGMENT_HEADER = /* glsl */ `
uniform float uSpTime;
varying float vSpPhase;
`;
const FRAGMENT_GAPS = /* glsl */ `
float spRun = vUv.x * 30.0 + vSpPhase - uSpTime * 9.0;
float spWhole = smoothstep( 0.15, 0.7, 0.5 + 0.35 * sin( spRun ) + 0.25 * sin( spRun * 0.37 + 1.7 ) );
diffuseColor.a *= mix( 1.0, 0.12 + 0.88 * spWhole, smoothstep( 0.1, 0.65, vUv.x ) );
`;

function patchSprayShader(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_HEADER}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_PHASE}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_HEADER}`)
    .replace('#include <map_fragment>', FRAGMENT_GAPS);
}

/** One translucent material for everything that falls; on Low it stays whole and still. */
export function createSprayMaterial(
  level: WaterSurfaceLevel,
  time: WaterClock,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: '#e6f7ff',
    emissive: '#7fc4de',
    emissiveIntensity: 0.12,
    roughness: 0.1,
    metalness: 0,
    envMapIntensity: level === 0 ? 0 : 1,
    transparent: true,
    opacity: 0.7,
  });
  if (level === 0) return material;
  material.defines = { ...material.defines, USE_UV: '' };
  patchShader(material, {
    key: 'fountain-spray',
    glsl: (shader) => {
      shader.uniforms.uSpTime = time;
      patchSprayShader(shader);
    },
    nodes: { spray: { time } },
  });
  return material;
}
