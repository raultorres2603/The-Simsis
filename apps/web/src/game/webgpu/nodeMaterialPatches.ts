/**
 * TSL ports of the water (TASK-039/058) and planar reflection (TASK-058) GLSL
 * patches, for the WebGPU renderer (`docs/specs/webgpu-live-effects.md`). The
 * other ports live in `surfaceNodePatches.ts`.
 *
 * `WebGPURenderer` converts every classic material to a node material when it
 * builds it and ignores `onBeforeCompile`. `installNodeMaterialPatches` wraps
 * that conversion: when the source material carries a descriptor from
 * `scene/nodePatches.ts`, the converted copy gets the equivalent nodes. Every
 * uniform is read by reference from the holders the GLSL path already writes,
 * so the scene code keeps one per-frame write for both back ends.
 *
 * The GLSL sources stay the reference: each block below names the GLSL step it
 * mirrors in `waterSurface.ts` and `reflections/planarReflection.ts`.
 */
import * as THREE from 'three/webgpu';
import {
  TBNViewMatrix,
  cameraViewMatrix,
  cameraWorldMatrix,
  clearcoatRoughness,
  cos,
  exp,
  float,
  fwidth,
  materialEmissive,
  max,
  min,
  mix,
  normalView,
  normalViewGeometry,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  reference,
  refract,
  roughness,
  select,
  smoothstep,
  texture,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  getNodePatches,
  type NodePatches,
  type PlanarNodePatch,
  type WaterNodePatch,
} from '../scene/nodePatches';
import type { WaterUniforms } from '../scene/waterSurface';
import { lightFromEnvironment } from './lambertEnvironment';
import {
  applyBuildingNodes,
  applyGlassNodes,
  applyHairNodes,
  applyLeafCardNodes,
  applyLeavesNodes,
  applySprayNodes,
  applySubsurfaceNodes,
} from './surfaceNodePatches';

type FloatNode = THREE.Node<'float'>;
type Vec2Node = THREE.Node<'vec2'>;
type Vec3Node = THREE.Node<'vec3'>;

/** @types/three 0.187 declares it as an untyped `Node`; at runtime it is a mat3. */
const tangentFrameView = TBNViewMatrix as THREE.Node<'mat3'>;

/** Reads `holder.value` every time the node is used. */
function valueOf<const T extends 'float' | 'color' | 'vec3' | 'mat4'>(
  holder: { value: unknown },
  type: T,
) {
  return reference('value', type, holder);
}

/** Tangent-space normal and the values the colour, alpha and emissive steps share. */
interface WaterShading {
  readonly normal: Vec3Node;
  readonly mapX: FloatNode;
  readonly radius: FloatNode;
  readonly rel: FloatNode;
  readonly depth: FloatNode;
  readonly fresnel: FloatNode;
}

const SWELL_A = vec2(0.83, 0.55);
const SWELL_B = vec2(-0.42, 0.91);
const SWELL_C = vec2(0.97, -0.24);

/** Mirrors `fragmentNormalAndColor`: scrolling layers, swell, ripples, depth and Fresnel. */
function waterShading(patch: WaterNodePatch, material: THREE.Material): WaterShading {
  const { level, uniforms, normalMap } = patch;
  const time = valueOf(uniforms.uWsTime, 'float');
  normalMap.updateMatrix();
  const mapUv = reference('matrix', 'mat3', normalMap).mul(vec3(uv(), 1)).xy;
  const sample = (at: Vec2Node) => texture(normalMap, at).xyz.mul(2).sub(1);

  let xy: Vec2Node = sample(mapUv.add(vec2(time.mul(0.021), time.mul(0.013)))).xy;
  if (level >= 1) {
    const uvB = vec2(
      mapUv.y.mul(1.63).sub(time.mul(0.017)),
      mapUv.x.mul(1.63).add(time.mul(0.024)),
    );
    xy = xy.add(sample(uvB).xy).mul(0.7071);
  }
  if (level >= 3) {
    const uvC = mapUv.mul(3.1).add(vec2(time.mul(0.011), time.mul(-0.019)));
    xy = xy.add(sample(uvC).xy.mul(0.35));
  }
  xy = xy.mul(reference('normalScale', 'vec2', material));

  const local = positionLocal.xy;
  const radius = local.length();
  const poolRadius = valueOf(uniforms.uWsRadius, 'float');
  const rel = select(poolRadius.greaterThan(0), radius.div(poolRadius), float(0.5));

  if (level >= 2) {
    xy = xy.add(SWELL_A.mul(cos(local.dot(SWELL_A).mul(2.3).add(time.mul(1.1))).mul(0.035)));
    xy = xy.add(SWELL_B.mul(cos(local.dot(SWELL_B).mul(3.4).sub(time.mul(1.45))).mul(0.022)));
    if (level >= 3) {
      xy = xy.add(SWELL_C.mul(cos(local.dot(SWELL_C).mul(5.9).add(time.mul(1.9))).mul(0.012)));
    }
  }

  const ripple = valueOf(uniforms.uWsRipple, 'float');
  const rippleOrigin = valueOf(uniforms.uWsRippleOrigin, 'float');
  if (level >= 1) {
    const d = radius.sub(rippleOrigin);
    const band = smoothstep(-0.05, 0.18, d).mul(exp(max(d, 0).mul(-2.4)));
    const wave = cos(d.mul(17).sub(time.mul(2.7))).mul(band);
    const push = local.div(max(radius, 0.001)).mul(wave).mul(ripple).mul(0.6);
    xy = select(ripple.greaterThan(0), xy.add(push), xy);
  }

  const z = max(float(1).sub(xy.dot(xy)), 0.05).sqrt();
  // GLSL `tbn`: the surface's own tangent frame (derived from UVs, as the
  // geometry has no tangents). Fountain discs lie in their local XY plane, but
  // the mall pool is a box top facing local +Y, so local axes are not a frame.
  const normal = tangentFrameView.mul(vec3(xy, z)).normalize();
  const fresnel = pow(float(1).sub(normal.dot(positionViewDirection).saturate()), 4);
  const depth = smoothstep(1, 0.3, rel);
  return { normal, mapX: xy.x, radius, rel, depth, fresnel };
}

/** GLSL `wsFloorAt`: small tiles, their joints and how each differs. */
function poolFloor(at: Vec2Node, uniforms: WaterUniforms): Vec3Node {
  const grid = at.div(0.17);
  const blur = fwidth(grid);
  const joint = grid.fract().sub(0.5).abs();
  const edge = smoothstep(vec2(0.44).sub(blur), vec2(0.47).add(blur), joint);
  const fade = float(1).sub(smoothstep(0.25, 0.7, max(blur.x, blur.y)));
  const line = max(edge.x, edge.y).mul(fade);
  const shade = grid.floor().dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract();
  return valueOf(uniforms.uWsFloor, 'color')
    .mul(mix(0.82, 1.12, shade))
    .mul(float(1).sub(line.mul(0.3)));
}

/** GLSL `wsBody`: the bent line of sight, the lit bottom and what the water takes and scatters. */
function waterBody(patch: WaterNodePatch, normal: Vec3Node, rel: FloatNode): Vec3Node {
  const { level, uniforms, normalMap } = patch;
  const time = valueOf(uniforms.uWsTime, 'float');
  const up = cameraWorldMatrix.mul(vec4(normal, 0)).xyz.normalize();
  const view = cameraWorldMatrix.mul(vec4(positionViewDirection, 0)).xyz.normalize();
  const below = refract(view.negate(), up, float(1 / 1.33));
  const round = valueOf(uniforms.uWsRadius, 'float').greaterThan(0);
  const depth = valueOf(uniforms.uWsDepth, 'float').mul(
    select(round, smoothstep(1.02, 0.8, rel), float(1)),
  );
  const path = depth.div(max(below.y.negate(), 0.25));
  const at = positionWorld.xz.add(below.xz.mul(path));

  const mapUv = at.div(1.9);
  let net: FloatNode = texture(normalMap, mapUv.add(vec2(0.021, 0.014).mul(time))).a;
  if (level >= 2) {
    const turned = vec2(mapUv.y, mapUv.x.negate()).mul(1.17).sub(vec2(0.017, 0.023).mul(time));
    net = min(net, texture(normalMap, turned).a).mul(1.5);
  }
  const lit = poolFloor(at, uniforms).mul(net.mul(smoothstep(0, 0.2, depth)).add(0.72));
  const through = exp(vec3(1.5, 0.34, 0.2).mul(path.add(depth)).negate());
  const body = mix(valueOf(uniforms.uWsScatter, 'color'), lit, through);
  return mix(vec3(0.82, 0.91, 0.95), body, smoothstep(0.35, 0.8, up.y));
}

function applyWaterNodes(
  material: THREE.MeshStandardNodeMaterial,
  patch: WaterNodePatch,
): THREE.Node {
  const { level, uniforms } = patch;
  const shading = waterShading(patch, material);
  const { normal, depth, fresnel, radius, rel } = shading;

  const sky = valueOf(uniforms.uWsSky, 'color');
  let color: Vec3Node;
  let alpha: FloatNode;
  if (level === 0) {
    const tint = mix(
      valueOf(uniforms.uWsShallow, 'color'),
      valueOf(uniforms.uWsDeep, 'color'),
      depth,
    );
    color = mix(tint, sky, fresnel.mul(0.35));
    alpha = reference('opacity', 'float', material)
      .mul(mix(0.8, 1.08, depth))
      .add(fresnel.mul(0.5))
      .clamp(0, 1);
  } else {
    color = mix(waterBody(patch, normal, rel), sky, fresnel.mul(0.12));
    alpha = float(1);
  }
  let emissive: Vec3Node = materialEmissive;

  if (level >= 2) {
    const sunView = cameraViewMatrix.mul(vec4(valueOf(uniforms.uWsSun, 'vec3'), 0)).xyz.normalize();
    const upView = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.normalize();
    const half = mix(upView, sunView.add(positionViewDirection).normalize(), 0.3).normalize();
    const nh = normal.dot(half).saturate();
    let spark: FloatNode = pow(nh, 520);
    if (level >= 3) spark = spark.add(pow(nh, 1400).mul(1.6));
    emissive = emissive.add(
      vec3(1, 0.97, 0.9).mul(spark).mul(valueOf(uniforms.uWsSparkle, 'float')),
    );

    const ripple = valueOf(uniforms.uWsRipple, 'float');
    const rippleOrigin = valueOf(uniforms.uWsRippleOrigin, 'float');
    const rim = smoothstep(0.9, 0.995, rel);
    const impact = exp(radius.sub(rippleOrigin).abs().mul(-11)).mul(0.8);
    const band = select(ripple.greaterThan(0), max(rim, impact), rim);
    const foam = band.mul(float(0.55).add(shading.mapX.mul(1.8)).clamp(0, 1));
    color = mix(color, vec3(0.93, 0.98, 1), foam.mul(0.5));
  }

  material.normalNode = normal;
  material.colorNode = vec4(color, 1);
  material.opacityNode = alpha;
  material.emissiveNode = emissive;
  return normal;
}

/** 1×1 stand-in until the reflector has rendered; `uPrActive` keeps it unused. */
const EMPTY_REFLECTION = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
EMPTY_REFLECTION.needsUpdate = true;

/**
 * A texture node whose texture is read from `current` whenever three asks for
 * it. Sampled copies (`.sample()`, `.level()`) resolve `value` through this
 * base node, so every bind group sees the live reflection target when it is
 * validated before a draw. A per-render update callback is not enough: three
 * runs it only for builds drawn in that render and dedupes it by texture, so a
 * material build could keep binding a retired (destroyed) target.
 */
export function liveTexture(current: () => THREE.Texture): THREE.TextureNode {
  const node = texture(current());
  Object.defineProperty(node, 'value', {
    configurable: true,
    get: current,
    set: () => {},
  });
  return node;
}

type LightingHooks = Pick<THREE.NodeMaterial, 'setupLightingModel' | 'setupLighting'>;

/**
 * Converts the bottom-up UV of the GLSL reference (projected clip space) to the
 * top-down UV that node materials use for render targets. Without it the
 * reflection is upside down. three flips it back on its own WebGL 2 back end.
 */
function renderTargetUv(bottomUp: Vec2Node): Vec2Node {
  return vec2(bottomUp.x, float(1).sub(bottomUp.y));
}

/** Mirrors `FRAGMENT_MIX` (indirect specular) and `FRAGMENT_MIRROR` (outgoing light). */
function applyPlanarNodes(material: THREE.NodeMaterial, patch: PlanarNodePatch): THREE.Node {
  const { shared, own } = patch;
  const active = valueOf(shared.uPrActive, 'float');
  const maxLod = valueOf(shared.uPrMaxLod, 'float');
  const strength = valueOf(own.uPrStrength, 'float');
  const distortion = valueOf(own.uPrDistortion, 'float');
  const mirror = valueOf(own.uPrMirror, 'float');
  const projected = varying(valueOf(shared.uPrMatrix, 'mat4').mul(vec4(positionWorld, 1)));

  const map = liveTexture(() => shared.uPrMap.value ?? EMPTY_REFLECTION);

  const enabled = active.greaterThan(0.5).and(strength.greaterThan(0));
  // Only the weight depends on `enabled`. A `select` between two colours writes the nodes of a colour
  // into both branches: the whole lighting of a floor twice, 9 ms per frame on an Intel GPU.
  const strengthNow = select(enabled, strength, 0);
  const mirrorNow = select(enabled, mirror, 0);
  const sampleAt = (surfaceRoughness: FloatNode) => {
    const at = projected.xy
      .div(projected.w)
      .add(normalView.xy.sub(normalViewGeometry.xy).mul(distortion));
    return map.sample(renderTargetUv(at)).level(surfaceRoughness.clamp(0, 1).mul(maxLod).mul(0.85));
  };

  const base: LightingHooks = {
    setupLightingModel: material.setupLightingModel.bind(material),
    setupLighting: material.setupLighting.bind(material),
  };

  material.setupLightingModel = () => {
    const model = base.setupLightingModel();
    const indirectSpecular = model.indirectSpecular.bind(model);
    model.indirectSpecular = (lightingBuilder) => {
      const context = lightingBuilder.context as { radiance: Vec3Node };
      const reflected = sampleAt(roughness);
      context.radiance.assign(mix(context.radiance, reflected.rgb, reflected.a.mul(strengthNow)));
      const coat = (model as { clearcoatRadiance?: Vec3Node | null }).clearcoatRadiance;
      if (coat) {
        const coatSample = sampleAt(clearcoatRoughness);
        coat.assign(mix(coat, coatSample.rgb, coatSample.a.mul(strengthNow)));
      }
      indirectSpecular(lightingBuilder);
    };
    return model;
  };

  material.setupLighting = (builder) => {
    const outgoing = base.setupLighting(builder) as Vec3Node;
    const reflected = sampleAt(roughness);
    return mix(outgoing, reflected.rgb, reflected.a.mul(mirrorNow));
  };
  return map;
}

/**
 * three re-uploads per-object uniforms and re-validates texture bind groups on
 * every render only for materials it sees as node-driven: any node-valued
 * property on the material the scene holds, not on the converted copy.
 * Without a marker, a static mesh keeps its first water time (frozen water)
 * and its first bind group, which points at the destroyed reflection target
 * once that target is resized.
 */
function markNodeDriven(material: THREE.Material, key: string, node: THREE.Node): void {
  Object.assign(material, { [key]: node });
}

/**
 * Gives every mesh with this material its own node build. three otherwise
 * shares one build between materials with the same cache key (see
 * `drawnMaterial.ts`), and the water and reflection nodes read uniform holders
 * and a live reflection target that belong to one material: the plaza
 * fountain and the mall pool would share one pool radius and one reflection.
 * Only a few meshes carry these effects, so the extra builds are cheap; the
 * GPU pipeline is still shared because the shader code is the same.
 */
function buildPerObject(material: THREE.NodeMaterial): void {
  const setup = material.setup.bind(material);
  material.setup = (builder) => {
    // three 0.187 reads this flag; @types/three does not declare it.
    (builder as THREE.NodeBuilder & { objectSpecific: boolean }).objectSpecific = true;
    return setup(builder);
  };
}

/** Ports that need the nodes of a physically based material. */
function applyStandardPatches(
  source: THREE.Material,
  converted: THREE.MeshStandardNodeMaterial,
  { water, building, leaves }: Readonly<NodePatches>,
): void {
  if (water) markNodeDriven(source, 'waterSurfaceNode', applyWaterNodes(converted, water));
  if (building) applyBuildingNodes(converted, building);
  if (leaves) applyLeavesNodes(converted, leaves);
}

function applyPatches(
  source: THREE.Material,
  converted: THREE.NodeMaterial,
  patches: Readonly<NodePatches>,
): void {
  if (converted instanceof THREE.MeshStandardNodeMaterial) {
    applyStandardPatches(source, converted, patches);
  }
  const { water, planar, glass, hair, subsurface, leafCard, spray } = patches;
  if (planar) markNodeDriven(source, 'planarReflectionNode', applyPlanarNodes(converted, planar));
  if (water || planar) buildPerObject(converted);
  if (glass) applyGlassNodes(converted, glass);
  if (hair) applyHairNodes(converted, hair);
  if (subsurface) applySubsurfaceNodes(converted, subsurface);
  if (leafCard) applyLeafCardNodes(converted);
  if (spray) {
    applySprayNodes(converted, spray);
    // Its clock moves on every frame.
    markNodeDriven(source, 'sprayNode', converted.opacityNode!);
  }
}

/**
 * Wraps the renderer's classic-to-node conversion. Must run before the first
 * frame; materials without a descriptor convert unchanged.
 */
export function installNodeMaterialPatches(renderer: THREE.WebGPURenderer): void {
  const library = renderer.library;
  const convert = library.fromMaterial.bind(library);
  library.fromMaterial = (material) => {
    const converted = convert(material);
    if (!converted || converted === material) return converted;
    if (converted instanceof THREE.MeshLambertNodeMaterial) lightFromEnvironment(converted);
    const patches = getNodePatches(material);
    if (patches && converted instanceof THREE.NodeMaterial) {
      applyPatches(material, converted, patches);
    }
    return converted;
  };
}
