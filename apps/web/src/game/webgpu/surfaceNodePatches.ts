/**
 * TSL ports of the GLSL patches of glass, buildings, hair, leaves, skin and
 * falling water, for the WebGPU renderer (`docs/specs/webgpu-live-effects.md`). `nodeMaterialPatches.ts` applies them
 * when a classic material with a descriptor converts to a node material.
 *
 * The GLSL sources stay the reference: each function names the GLSL step it
 * mirrors in `scene/`.
 *
 * Materials with the same GLSL cache key share one node build, so every
 * colour, texture and uniform is read from the material being drawn
 * (`drawnMaterial.ts`), never from the material that happened to build first.
 * None of these values change while a material is in use, so the scene
 * material is not marked node-driven (that would refresh its uniforms on
 * every draw).
 */
import * as THREE from 'three/webgpu';
import {
  abs,
  cameraViewMatrix,
  cross,
  diffuseColor,
  dFdx,
  dFdy,
  faceDirection,
  float,
  floor,
  fract,
  max,
  mix,
  normalView,
  normalViewGeometry,
  normalWorldGeometry,
  positionGeometry,
  positionView,
  positionViewDirection,
  positionWorld,
  pow,
  property,
  select,
  smoothstep,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { BUILDING_SURFACE_KINDS, type BuildingSurfaceOptions } from '../scene/buildingSurface';
import { LEAF_MAT_MEAN } from '../scene/foliageSurface/leafMatSize';
import { GLASS_F0 } from '../scene/glassSurface';
import type { SubsurfaceLook } from '../scene/subsurface';
import type { WaterClock } from '../scene/waterSurface';
import type {
  GlassNodePatch,
  HairNodePatch,
  LeavesNodePatch,
  NodePatches,
} from '../scene/nodePatches';
import { drawnProperty, drawnReference, drawnTexture, patchTexture } from './drawnMaterial';

type FloatNode = THREE.Node<'float'>;
type Vec2Node = THREE.Node<'vec2'>;
type Vec3Node = THREE.Node<'vec3'>;
type Vec4Node = THREE.Node<'vec4'>;

/** Share of the glass sky tint that is visible head-on (GLSL `SKY_FLOOR`). */
const SKY_FLOOR = 0.16;

/** three's lighting total; the lighting step assigns it before the output step reads it. */
const totalSpecular = property('vec3', 'totalSpecular') as Vec3Node;

type OutputHook = (builder: THREE.NodeBuilder, output: Vec4Node) => Vec4Node;

/** Mirrors the glass block after `opaque_fragment`: premultiplied body, kept specular, sky tint. */
export function applyGlassNodes(material: THREE.NodeMaterial, patch: GlassNodePatch): void {
  const { options, sky } = patch;
  const base = (material.setupOutput as OutputHook).bind(material);

  const hook: OutputHook = (builder, output) => {
    const ndv = abs(normalViewGeometry.dot(positionViewDirection)).clamp(0, 1);
    const fresnel = float(GLASS_F0).add(pow(float(1).sub(ndv), 5).mul(1 - GLASS_F0));
    const skyTint: Vec3Node =
      options.sky === null
        ? vec3(0)
        : drawnReference('value', 'color', sky, (patches) => patches.glass?.sky).mul(
            mix(SKY_FLOOR, 1, fresnel),
          );

    if (!options.transparent) return base(builder, vec4(output.rgb.add(skyTint), output.a));

    const alpha = output.a;
    const shown = alpha.add(fresnel.mul(float(1).sub(alpha)));
    const premultiplied = output.rgb.sub(totalSpecular).mul(alpha).add(totalSpecular).add(skyTint);
    // `premultipliedAlpha` multiplies by alpha again in three's output step.
    return base(builder, vec4(premultiplied.div(max(shown, 1e-4)), shown));
  };
  material.setupOutput = hook as THREE.NodeMaterial['setupOutput'];
}

type StandardMap = 'map' | 'roughnessMap' | 'normalMap';

/** A map of the drawn material (the scene material shares its textures with the converted copy). */
function mapOf(material: THREE.Material, name: StandardMap): THREE.Texture | null | undefined {
  return (material as Partial<Record<StandardMap, THREE.Texture | null>>)[name];
}

/** GLSL `bsHash`. */
function hash(at: Vec2Node): FloatNode {
  const p = fract(at.mul(vec2(123.34, 456.21)));
  const q = p.add(p.dot(p.add(45.32)));
  return fract(q.x.mul(q.y));
}

/** GLSL `bsNoise`: smooth value noise. */
function noise(at: Vec2Node): FloatNode {
  const i = floor(at);
  const f = fract(at);
  const s = f.mul(f).mul(f.mul(-2).add(3));
  return mix(
    mix(hash(i), hash(i.add(vec2(1, 0))), s.x),
    mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), s.x),
    s.y,
  );
}

/** GLSL `bsPlanar`: slope-aligned frame for roofs, dominant-axis box projection otherwise. */
function planar(p: Vec3Node, n: Vec3Node, roof: boolean): Vec2Node {
  if (roof) {
    const t = cross(vec3(0, 1, 0), n);
    const length = t.length();
    const tangent = select(length.greaterThan(0.001), t.div(length), vec3(1, 0, 0));
    const bitangent = cross(n, tangent);
    return vec2(p.dot(tangent), p.dot(bitangent));
  }
  const a = abs(n);
  return select(a.y.greaterThan(0.6), p.xz, select(a.x.greaterThan(a.z), p.zy, p.xy));
}

/**
 * GLSL `perturbNormal2Arb` with the world-space UVs: the tangent frame comes
 * from screen-space derivatives of the view position and of `at`.
 */
function perturbedNormal(at: Vec2Node, mapNormal: Vec3Node): Vec3Node {
  const n = normalViewGeometry.mul(faceDirection);
  const q0 = dFdx(positionView);
  const q1 = dFdy(positionView);
  const st0 = dFdx(at);
  const st1 = dFdy(at);
  const q1perp = cross(q1, n);
  const q0perp = cross(n, q0);
  const t = q1perp.mul(st0.x).add(q0perp.mul(st1.x));
  const b = q1perp.mul(st0.y).add(q0perp.mul(st1.y));
  const det = max(t.dot(t), b.dot(b));
  const scale = select(det.equal(0), float(0), det.inverseSqrt());
  return t
    .mul(mapNormal.x.mul(scale))
    .add(b.mul(mapNormal.y.mul(scale)))
    .add(n.mul(mapNormal.z))
    .normalize();
}

/**
 * Mirrors `patchBuildingShaderSource`: metre-based world-space UVs for the
 * albedo, normal and roughness maps, plus tint, grime and rain streaks by level.
 */
export function applyBuildingNodes(
  material: THREE.MeshStandardNodeMaterial,
  { kind, level }: BuildingSurfaceOptions,
): void {
  const spec = BUILDING_SURFACE_KINDS[kind];
  const world = positionWorld;
  const flat = cross(dFdx(world), dFdy(world)).normalize();
  const faceN = select(flat.dot(normalWorldGeometry).lessThan(0), flat.negate(), flat).toVar();
  const metres = planar(world, faceN, spec.roof);
  const at = metres.div(spec.tileMetres).toVar();

  // Which maps exist is part of the shared cache key; which textures they are is not.
  let color: Vec4Node = vec4(drawnProperty('color', 'color'), 1);
  if (material.map)
    color = color.mul(drawnTexture(material.map, at, (drawn) => mapOf(drawn, 'map')));

  let roughnessValue: FloatNode = drawnProperty('roughness', 'float');
  if (material.roughnessMap) {
    const map = drawnTexture(material.roughnessMap, at, (drawn) => mapOf(drawn, 'roughnessMap'));
    roughnessValue = roughnessValue.mul(map.g);
  }

  if (level >= 1) {
    const low = noise(metres.mul(0.22))
      .mul(0.6)
      .add(noise(metres.mul(0.61).add(7.3)).mul(0.4));
    const mid = noise(metres.mul(1.7).add(3.1));
    const wall = float(1).sub(smoothstep(0.35, 0.65, abs(faceN.y)));
    let rgb: Vec3Node = color.rgb.mul(
      mix(vec3(spec.tintLow, spec.tintLow + 0.01, spec.tintLow + 0.04), vec3(1.04, 1.03, 1), low),
    );
    let dirt: FloatNode = float(0);
    if (spec.grime > 0) {
      dirt = float(1)
        .sub(smoothstep(0, 1.8, world.y))
        .mul(mid.mul(0.9).add(0.45))
        .mul(wall);
      rgb = rgb.mul(float(1).sub(dirt.mul(spec.grime)));
    }
    if (level >= 2 && spec.streaks > 0) {
      const streak = smoothstep(
        0.55,
        0.9,
        noise(vec2(world.x.add(world.z).mul(9), world.y.mul(0.45))),
      );
      rgb = rgb.mul(float(1).sub(streak.mul(wall).mul(low.mul(0.6).add(0.4)).mul(spec.streaks)));
    }
    color = vec4(rgb, color.a);
    roughnessValue = roughnessValue.mul(mid.mul(0.2).add(0.9)).add(dirt.mul(0.05)).clamp(0.04, 1);
  }

  material.colorNode = color;
  material.roughnessNode = roughnessValue;
  if (material.normalMap) {
    const map = drawnTexture(material.normalMap, at, (drawn) => mapOf(drawn, 'normalMap'));
    const sampled = map.xyz.mul(2).sub(1);
    const scaled = vec3(sampled.xy.mul(drawnProperty('normalScale', 'vec2')), sampled.z);
    material.normalNode = perturbedNormal(at, scaled);
  }
}

/** Mirrors `tintNativeHair`: texture luminance shades the dye, texture alpha keeps the cutout. */
export function applyHairNodes(material: THREE.NodeMaterial, { map }: HairNodePatch): void {
  map.updateMatrix();
  const drawnMap = (patches: Readonly<NodePatches>) => {
    const drawn = patches.hair?.map;
    if (drawn?.matrixAutoUpdate) drawn.updateMatrix();
    return drawn;
  };
  const at = drawnReference('matrix', 'mat3', map, drawnMap).mul(vec3(uv(map.channel), 1)).xy;
  const authored = drawnTexture(map, at, patchTexture(drawnMap));
  const strandLight = authored.rgb.dot(vec3(0.2126, 0.7152, 0.0722));
  const shade = strandLight.mul(1.65).add(0.65).clamp(0.65, 1.22);
  material.colorNode = vec4(drawnProperty('color', 'color').mul(shade), authored.a);
}

/**
 * Mirrors `patchLeafShader`: the leaf mat from the side the surface faces, its gaps at the outline
 * and the lean of every leaf.
 */
export function applyLeavesNodes(
  material: THREE.MeshStandardNodeMaterial,
  { uLfMat, uLfTile }: LeavesNodePatch,
): void {
  const n = normalWorldGeometry.normalize();
  const side = abs(n).add(positionWorld.yzx.mul(23).sin().mul(0.1));
  const level = side.y.greaterThan(max(side.x, side.z));
  const alongX = side.z.greaterThanEqual(side.x);
  const across = select(level.or(alongX), vec3(1, 0, 0), vec3(0, 0, 1));
  const up = select(level, vec3(0, 0, 1), vec3(0, 1, 0));
  const tile = drawnReference('value', 'float', uLfTile, (patches) => patches.leaves?.uLfTile);
  const at = vec2(positionWorld.dot(across), positionWorld.dot(up)).mul(tile);
  const leaf = drawnTexture(
    uLfMat.value,
    at,
    patchTexture((patches) => patches.leaves?.uLfMat.value),
  );
  const facing = abs(normalViewGeometry.z);
  const age = mix(vec3(1.22, 1.04, 0.72), vec3(0.86, 0.96, 1.02), leaf.g);
  const solid = select(leaf.r.lessThan(float(0.5).sub(facing.mul(1.5))), float(0), float(1));

  material.colorNode = vec4(
    drawnProperty('color', 'color').mul(leaf.r.div(LEAF_MAT_MEAN)).mul(age),
    solid,
  );
  material.alphaTest = 0.5;
  const lean = leaf.gb.mul(2).sub(1);
  const leaned = n.add(across.mul(lean.x)).add(up.mul(lean.y));
  material.normalNode = cameraViewMatrix.mul(vec4(leaned, 0)).xyz.normalize();
}

/** What a light hands to the lighting model of a material. */
interface DirectLight {
  readonly lightDirection: Vec3Node;
  /** Already in shadow or not. */
  readonly lightColor: Vec3Node;
  readonly reflectedLight: { readonly directDiffuse: Vec3Node };
}

/**
 * Mirrors `withSubsurface`: light reaches a little past the edge of the shade, in the colour of what
 * is under the surface. As there, it does nothing with the hard shadows of Low.
 */
export function applySubsurfaceNodes(
  material: THREE.NodeMaterial,
  { wrap, tint }: SubsurfaceLook,
): void {
  const base = material.setupLightingModel.bind(material);
  material.setupLightingModel = () => {
    const model = base();
    const direct = model.direct.bind(model);
    model.direct = (light, lightBuilder) => {
      direct(light, lightBuilder);
      if (lightBuilder.renderer.shadowMap.type === THREE.BasicShadowMap) return;
      const { lightDirection, lightColor, reflectedLight } = light as unknown as DirectLight;
      const cosine = normalView.dot(lightDirection);
      const wrapped = cosine
        .add(wrap)
        .div((1 + wrap) ** 2)
        .saturate();
      const extra = max(0, wrapped.sub(cosine.saturate()));
      // Neither skin nor leaves are metal, so all of their colour is diffuse.
      const lambert = diffuseColor.rgb.div(Math.PI);
      reflectedLight.directDiffuse.addAssign(
        vec3(...tint)
          .mul(extra)
          .mul(lightColor)
          .mul(lambert),
      );
    };
    return model;
  };
}

/** Mirrors `patchLeafCardShader`: loose leaves have no dark back. */
export function applyLeafCardNodes(material: THREE.NodeMaterial): void {
  const base = material.setupNormal.bind(material);
  material.setupNormal = () => mix(base() as Vec3Node, normalViewGeometry, 0.8).normalize();
}

/** Mirrors `patchSprayShader`: gaps that run along the falling water, more of them near its end. */
export function applySprayNodes(
  material: THREE.NodeMaterial,
  { time }: { readonly time: WaterClock },
): void {
  const phase = varying(positionGeometry.x.mul(3.1).add(positionGeometry.z.mul(2.3)));
  const along = uv().x;
  const clock = drawnReference('value', 'float', time, (patches) => patches.spray?.time);
  const run = along.mul(30).add(phase).sub(clock.mul(9));
  const waves = run.sin().mul(0.35).add(run.mul(0.37).add(1.7).sin().mul(0.25)).add(0.5);
  const whole = smoothstep(0.15, 0.7, waves);
  const seen = mix(1, whole.mul(0.88).add(0.12), smoothstep(0.1, 0.65, along));
  material.opacityNode = drawnProperty('opacity', 'float').mul(seen);
}
