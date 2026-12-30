import * as THREE from 'three';
import { jointOf, type BodyRig } from '../../wardrobe/bodyRig';
import type { IntimateZone } from './modesty';
import { VEIL_PATCHES } from './veilPicture';

/**
 * The veil over a zone of the body (TASK-094): the skin of that zone again, a little outside,
 * without its creases, and fading to nothing at the edge. It has the bones of the body, so it goes
 * with it in every pose.
 */

/** All in the units of the body files, which are centimetres of a body of 1.6 to 1.74 m. */
const FADE = 8;
/**
 * Beyond the underwear that `packSkin` of `scripts/makehuman/pack.mjs` paints, so its edge is never
 * in sight.
 */
const MARGIN = 1;
/**
 * The veil is these layers, from the skin outwards, how far each one is and how much of it there
 * is. What is behind loses its outline, as out of focus, and no second drawing of the scene is
 * needed. More of them are softer, but four dropped frames on Ultra with an integrated GPU.
 */
export const VEIL_LAYERS = [
  { lift: 1, opacity: 0.93 },
  { lift: 2.2, opacity: 0.6 },
] as const;
/** The one of the groin is outside the trousers, and what the hands do there is inside it. */
const GROIN = {
  from: 2.5,
  spread: 3.2,
  below: 11,
  halfWidth: 15,
  halfHeight: 15,
  fromSide: 4,
} as const;
/** Side of its picture over the body, so that a patch of it is 3. */
const PICTURE_SIDE = 3 * VEIL_PATCHES;

const SMOOTHING_ROUNDS = 30;
const FILLING_ROUNDS = 60;
const BENDING_ROUNDS = 10;
/**
 * The rest of what light it takes is of a plain cylinder: folds and curves are not told by their
 * shadows.
 */
const OWN_SHADING = 0.25;

const { smoothstep } = THREE.MathUtils;

/** From 0 to 1, how much of the veil there is at a point of the body as it is in its file. */
type VeilDensity = (at: THREE.Vector3) => number;

const band =
  (from: number, to: number): VeilDensity =>
  ({ y }) =>
    smoothstep(y, from - MARGIN - FADE, from - MARGIN) *
    (1 - smoothstep(y, to + MARGIN, to + MARGIN + FADE));

/** The pelvis and the chest are the bands of the painted underwear. */
function veilDensity(rig: BodyRig, zone: IntimateZone): VeilDensity {
  const hips = jointOf(rig, 'Hips');
  const leg = jointOf(rig, 'LeftUpLeg');
  switch (zone) {
    case 'pelvis':
      return band(leg.y - 13, hips.y + 7);
    case 'chest': {
      const chest = jointOf(rig, 'Spine2').y;
      return band(chest - 8, chest + (jointOf(rig, 'Neck').y - chest) * 0.12);
    }
    case 'groin':
      return ({ x, y, z }) => {
        const away = Math.hypot(
          x / GROIN.halfWidth,
          (y - (leg.y - GROIN.below)) / GROIN.halfHeight,
        );
        return (1 - smoothstep(away, 0.35, 1)) * smoothstep(z - hips.z, 0, GROIN.fromSide);
      };
  }
}

/**
 * The share of a point of the skin that moves with the arms: they hang beside the pelvis and are in
 * sight.
 */
function armShare(rig: BodyRig, geometry: THREE.BufferGeometry, vertex: number): number {
  const bones = geometry.getAttribute('skinIndex');
  const weights = geometry.getAttribute('skinWeight');
  let share = 0;
  for (let slot = 0; slot < 4; slot += 1) {
    if (/Arm|Hand/.test(rig.skeleton.bones[bones.getComponent(vertex, slot)]!.name))
      share += weights.getComponent(vertex, slot);
  }
  return share;
}

/** The points of the veil, each one once although the skin has it on two edges of its picture. */
interface Points {
  /** Of each one, where it is in the skin. */
  readonly source: number[];
  readonly at: THREE.Vector3[];
  readonly density: number[];
  readonly triangles: number[];
}

function pointsOf(rig: BodyRig, zone: IntimateZone): Points {
  const { geometry } = rig.parts.get('skin')!;
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!;
  const densityAt = veilDensity(rig, zone);
  const points: Points = { source: [], at: [], density: [], triangles: [] };
  const known = new Map<string, number>();
  const at = new THREE.Vector3();
  const pointAt = (vertex: number): number => {
    at.fromBufferAttribute(position, vertex);
    const key = `${at.x}|${at.y}|${at.z}`;
    const found = known.get(key);
    if (found !== undefined) return found;
    // Half on the arm is still painted.
    const density = densityAt(at) * (1 - smoothstep(armShare(rig, geometry, vertex), 0.55, 0.85));
    known.set(key, points.at.length);
    points.source.push(vertex);
    points.at.push(at.clone());
    return points.density.push(density) - 1;
  };
  const isNear = (vertex: number): boolean =>
    densityAt(at.fromBufferAttribute(position, vertex)) > 0;
  for (let corner = 0; corner < index.count; corner += 3) {
    const vertices = [0, 1, 2].map((next) => index.getX(corner + next));
    if (!vertices.some(isNear)) continue;
    const triangle = vertices.map(pointAt);
    if (triangle.some((point) => points.density[point]! > 0)) points.triangles.push(...triangle);
  }
  return points;
}

function withoutUnused({ source, at, density, triangles }: Points): Points {
  const used = [...new Set(triangles)];
  const place = new Map(used.map((point, index) => [point, index]));
  return {
    source: used.map((point) => source[point]!),
    at: used.map((point) => at[point]!),
    density: used.map((point) => density[point]!),
    triangles: triangles.map((point) => place.get(point)!),
  };
}

function neighbours({ at, triangles }: Points): readonly (readonly number[])[] {
  const beside = at.map(() => new Set<number>());
  for (let corner = 0; corner < triangles.length; corner += 3) {
    const [a, b, c] = triangles.slice(corner, corner + 3) as [number, number, number];
    beside[a]!.add(b).add(c);
    beside[b]!.add(a).add(c);
    beside[c]!.add(a).add(b);
  }
  return beside.map((around) => [...around]);
}

type Around = readonly (readonly number[])[];

/** Half way to the middle of the points beside `index`. */
function eased(at: readonly THREE.Vector3[], around: Around, index: number, out: THREE.Vector3) {
  out.set(0, 0, 0);
  for (const next of around[index]!) out.add(at[next]!);
  return out.divideScalar(around[index]!.length).lerp(at[index]!, 0.5);
}

/** Which way is outwards at each point, not minding the creases. */
function outwards({ at, triangles }: Points, around: Around): THREE.Vector3[] {
  let now = at;
  for (let round = 0; round < SMOOTHING_ROUNDS; round += 1) {
    const before = now;
    now = before.map((_, index) => eased(before, around, index, new THREE.Vector3()));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(now).setIndex(triangles);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  geometry.dispose();
  return at.map((_, index) => new THREE.Vector3().fromBufferAttribute(normals, index));
}

/**
 * The skin with its hollows filled: each point only moves outwards, so what is behind never comes
 * through.
 */
function filled({ at, density }: Points, around: Around, away: readonly THREE.Vector3[]) {
  const now = at.map((point) => point.clone());
  const goal = new THREE.Vector3();
  for (let round = 0; round < FILLING_ROUNDS; round += 1) {
    now.forEach((point, index) => {
      const out = eased(now, around, index, goal).sub(point).dot(away[index]!);
      const height = goal.copy(point).sub(at[index]!).dot(away[index]!) + out * density[index]!;
      point.copy(at[index]!).addScaledVector(away[index]!, Math.max(0, height));
    });
  }
  return now;
}

const made = new WeakMap<THREE.BufferGeometry, Map<IntimateZone, THREE.BufferGeometry>>();

/** One for each body and zone, for all who have that body. It goes with the file of the body. */
export function veilOf(rig: BodyRig, zone: IntimateZone): THREE.BufferGeometry {
  const zones = made.get(rig.reference.geometry) ?? new Map<IntimateZone, THREE.BufferGeometry>();
  made.set(rig.reference.geometry, zones);
  const veil = zones.get(zone) ?? buildVeil(rig, zone);
  zones.set(zone, veil);
  return veil;
}

export function buildVeil(rig: BodyRig, zone: IntimateZone): THREE.BufferGeometry {
  const points = withoutUnused(pointsOf(rig, zone));
  const around = neighbours(points);
  const geometry = layered(points, around, {
    ...(zone === 'groin' ? GROIN : { from: 0, spread: 1 }),
    middle: jointOf(rig, 'Hips').z,
  });
  const pulls = pullsOf(rig, points);
  const loose = loosened(pulls, around);
  // The first layer stays on the skin whatever the pose.
  hang(
    geometry,
    VEIL_LAYERS.flatMap((_, layer) => (layer === 0 ? pulls : loose)),
  );
  return geometry;
}

interface Layering {
  /** How far out the skin of the veil begins, and how many times farther its layers are. */
  readonly from: number;
  readonly spread: number;
  /** Where the body has its axis, from back to front. */
  readonly middle: number;
}

function layered(points: Points, around: Around, { from, spread, middle }: Layering) {
  const away = outwards(points, around);
  const base = filled(points, around, away);
  const [position, normal, uv, color, index]: number[][] = [[], [], [], [], []];
  const [at, light] = [new THREE.Vector3(), new THREE.Vector3()];
  // They are drawn in this order, from the skin outwards.
  VEIL_LAYERS.forEach(({ lift, opacity }, layer) => {
    points.at.forEach((skin, point) => {
      const density = points.density[point]!;
      at.copy(base[point]!).addScaledVector(away[point]!, (from + lift * spread) * density);
      light
        .set(skin.x, 0, skin.z - middle)
        .normalize()
        .lerp(away[point]!, OWN_SHADING);
      position!.push(...at);
      normal!.push(...light);
      uv!.push((skin.x + skin.z) / PICTURE_SIDE, skin.y / PICTURE_SIDE);
      color!.push(1, 1, 1, opacity * density ** 2);
    });
    for (const point of points.triangles) index!.push(point + layer * points.at.length);
  });
  return new THREE.BufferGeometry()
    .setIndex(index!)
    .setAttribute('position', new THREE.Float32BufferAttribute(position!, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normal!, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv!, 2))
    .setAttribute('color', new THREE.Float32BufferAttribute(color!, 4));
}

/** How much each bone pulls from a point. */
type Pull = ReadonlyMap<number, number>;

function pullsOf(rig: BodyRig, { source }: Points): Pull[] {
  const { skinIndex, skinWeight } = rig.parts.get('skin')!.geometry.attributes;
  return source.map((vertex) => {
    const pull = new Map<number, number>();
    for (let slot = 0; slot < 4; slot += 1) {
      const weight = skinWeight!.getComponent(vertex, slot);
      if (weight > 0) pull.set(skinIndex!.getComponent(vertex, slot), weight);
    }
    return pull;
  });
}

/** Each point pulled as those around it, so a joint bends in a curve and not in a fold. */
function loosened(pulls: readonly Pull[], around: Around): readonly Pull[] {
  let now = pulls;
  for (let round = 0; round < BENDING_ROUNDS; round += 1) {
    const before = now;
    now = before.map((own, index) => {
      const sum = new Map(own);
      for (const next of around[index]!)
        for (const [bone, weight] of before[next]!) sum.set(bone, (sum.get(bone) ?? 0) + weight);
      const share = around[index]!.length + 1;
      return new Map([...sum].map(([bone, weight]) => [bone, weight / share]));
    });
  }
  return now;
}

/** Ties each point to the four bones that pull most from it. */
function hang(geometry: THREE.BufferGeometry, pulls: readonly Pull[]): void {
  const [bones, weights] = [new Uint16Array(pulls.length * 4), new Float32Array(pulls.length * 4)];
  pulls.forEach((pull, point) => {
    const strongest = [...pull].sort(([, a], [, b]) => b - a).slice(0, 4);
    const all = strongest.reduce((sum, [, weight]) => sum + weight, 0);
    strongest.forEach(([bone, weight], slot) => {
      bones[point * 4 + slot] = bone;
      weights[point * 4 + slot] = weight / all;
    });
  });
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
}
