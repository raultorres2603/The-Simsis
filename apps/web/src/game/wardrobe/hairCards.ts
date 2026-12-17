import * as THREE from 'three';
import type { AttachmentFrame } from '../cosmetics/applyCosmetics';
import { jointOf, type BodyRig } from './bodyRig';
import { SpringBoneSystem, type SphereCollider, type SpringChainInput } from './springBones';
import type { WardrobeQuality } from './wardrobeQuality';

/**
 * TASK-059 hair cards.
 *
 * Hair is a layer of alpha-tested strand cards grown over a scalp fitted to the
 * character's own head, plus an opaque scalp cap so no skin shows between the
 * cards. Each style is a deterministic recipe (root hairline, length, curl,
 * volume, where strands are combed to). Long hair and ponytails are skinned to
 * small bone chains under the head that run spring-bone secondary motion; short
 * styles are rigid with the head. Card count scales with the graphics tier.
 *
 * All positions are in the head-anchor frame: body metres, origin at the head
 * bone, +Y up, +Z forward (the same frame as the cosmetic accessories).
 */

export type HairStyleId =
  'short' | 'native' | 'ponytail' | 'bun' | 'long' | 'crop' | 'quiff' | 'topknot';

/** Styles grown as hair cards (everything but the preset's own cut). */
export type CardHairStyleId = Exclude<HairStyleId, 'native'>;

/**
 * Appearance `hairStyle` index → style (order of `HAIR_STYLE_LABELS`). Index 1,
 * the default every existing player has, is the preset's own GLB haircut, so
 * Remy and Kate keep their identity unless a player picks another style.
 */
export const APPEARANCE_HAIR_STYLES: readonly HairStyleId[] = [
  'short',
  'native',
  'ponytail',
  'bun',
  'long',
];

const BARBER_STYLES: Readonly<Record<string, HairStyleId>> = {
  'hairStyle.barber.crop': 'crop',
  'hairStyle.barber.quiff': 'quiff',
  'hairStyle.barber.bun': 'topknot',
};

/** The style shown: a worn barber cut wins over the creator style. */
export function resolveHairStyle(
  appearanceStyle: number,
  barberItem: string | null | undefined,
): HairStyleId {
  const barber = barberItem ? BARBER_STYLES[barberItem] : undefined;
  if (barber) return barber;
  const index = Math.min(
    APPEARANCE_HAIR_STYLES.length - 1,
    // A missing or broken value keeps the model's own hair (index 1).
    Math.max(0, Number.isFinite(appearanceStyle) ? Math.trunc(appearanceStyle) : 1),
  );
  return APPEARANCE_HAIR_STYLES[index]!;
}

export function isBarberHairStyle(itemId: string | null | undefined): boolean {
  return Boolean(itemId && BARBER_STYLES[itemId]);
}

// ---------------------------------------------------------------------------
// Head measurement
// ---------------------------------------------------------------------------

export interface HeadShape {
  readonly center: THREE.Vector3;
  readonly radii: THREE.Vector3;
  /** The model's own hair reaches below the jaw (Kate). */
  readonly nativeLong: boolean;
}

const headCache = new WeakMap<THREE.BufferGeometry, HeadShape>();

/** Fits an axis-aligned ellipsoid to the head-weighted skin vertices. */
export function measureHead(rig: BodyRig): HeadShape {
  const skin = rig.parts.get('skin');
  const cached = skin ? headCache.get(skin.geometry) : undefined;
  if (cached) return cached;
  const head = jointOf(rig, 'Head');
  const headIndex = rig.boneIndex.get('Head') ?? -1;
  const box = new THREE.Box3();
  const point = new THREE.Vector3();
  if (skin) {
    const position = skin.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      if (skin.dominant[i] !== headIndex) continue;
      point.fromBufferAttribute(position, i).sub(head).divideScalar(rig.unitsPerMetre);
      box.expandByPoint(point);
    }
  }
  if (box.isEmpty()) box.set(new THREE.Vector3(-0.08, 0, -0.1), new THREE.Vector3(0.08, 0.23, 0.1));
  const center = box.getCenter(new THREE.Vector3());
  const radii = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  // The jaw widens the box downward; the skull centre sits a little higher.
  center.y += radii.y * 0.12;
  radii.y *= 0.9;
  let nativeLong = false;
  const hair = rig.parts.get('hair');
  if (hair) {
    hair.geometry.computeBoundingBox();
    const minY = (hair.geometry.boundingBox!.min.y - head.y) / rig.unitsPerMetre;
    nativeLong = minY < center.y - radii.y - 0.05;
  }
  const shape = { center, radii, nativeLong };
  if (skin) headCache.set(skin.geometry, shape);
  return shape;
}

// ---------------------------------------------------------------------------
// Style recipes
// ---------------------------------------------------------------------------

interface StyleRecipe {
  /** Roots per head at density 1. */
  readonly roots: number;
  readonly length: number;
  readonly lengthJitter: number;
  readonly cardWidth: number;
  /** Lift of the hair surface over the scalp, metres. */
  readonly volume: number;
  readonly curl: number;
  readonly curlWaves: number;
  /** Elevation of the hairline (radians) at the front, side and nape. */
  readonly hairline: readonly [number, number, number];
  /** Strands are combed toward this point (relative to the head centre, in radii). */
  readonly gather?: readonly [number, number, number];
  readonly tail?: { readonly length: number; readonly roots: number; readonly width: number };
  readonly bun?: { readonly radius: number; readonly cards: number };
  readonly quiff?: boolean;
  /** Long strands follow spring chains below this drop (metres under the chain start). */
  readonly springs: boolean;
}

function recipe(style: CardHairStyleId, nativeLong: boolean): StyleRecipe {
  const base = {
    roots: 300,
    lengthJitter: 0.25,
    cardWidth: 0.032,
    volume: 0.012,
    curl: 0,
    curlWaves: 0,
    hairline: [0.42, -0.08, -0.5] as const,
    springs: false,
  };
  switch (style) {
    case 'short':
      return { ...base, length: 0.065 };
    case 'crop':
      return {
        ...base,
        length: 0.035,
        volume: 0.006,
        cardWidth: 0.026,
        hairline: [0.45, 0.02, -0.45],
      };
    case 'quiff':
      return {
        ...base,
        length: 0.04,
        volume: 0.007,
        cardWidth: 0.026,
        hairline: [0.45, 0.02, -0.45],
        quiff: true,
      };
    case 'long':
      return {
        ...base,
        roots: 360,
        length: nativeLong ? 0.56 : 0.48,
        volume: 0.011,
        cardWidth: 0.036,
        hairline: [0.4, -0.2, -0.6],
        springs: true,
      };
    case 'ponytail':
      return {
        ...base,
        length: 0.16,
        lengthJitter: 0.1,
        volume: 0.008,
        hairline: [0.4, -0.12, -0.55],
        gather: [0, -0.15, -1.02],
        tail: { length: nativeLong ? 0.34 : 0.26, roots: 70, width: 0.03 },
        springs: true,
      };
    case 'bun':
      return {
        ...base,
        length: 0.16,
        lengthJitter: 0.1,
        volume: 0.008,
        hairline: [0.4, -0.12, -0.55],
        gather: [0, 0.35, -0.95],
        bun: { radius: 0.045, cards: 70 },
      };
    case 'topknot':
      return {
        ...base,
        length: 0.14,
        lengthJitter: 0.1,
        volume: 0.007,
        hairline: [0.42, -0.02, -0.5],
        gather: [0, 0.98, -0.25],
        bun: { radius: 0.036, cards: 55 },
      };
  }
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Chain {
  readonly start: THREE.Vector3;
  readonly azimuth: number;
  readonly segment: number;
  readonly joints: number;
  /** Index of its first bone in the skeleton (0 is the rigid root). */
  readonly firstBone: number;
}

class CardWriter {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly skinIndex: number[] = [];
  readonly skinWeight: number[] = [];
  readonly indices: number[] = [];

  constructor(private readonly head: HeadShape) {}

  /** Skin weights by drop under the chain start (rigid root above it). */
  private weights(point: THREE.Vector3, chain: Chain | null): [number, number, number, number] {
    if (!chain) return [0, 0, 1, 0];
    const below = chain.start.y - point.y;
    if (below <= 0) return [0, 0, 1, 0];
    const t = below / chain.segment;
    const j = Math.min(chain.joints - 1, Math.floor(t));
    const next = Math.min(chain.joints - 1, j + 1);
    const frac = j === next ? 0 : t - j;
    if (j === 0 && t < 0.35) {
      // Blend from the rigid root into the first joint so the scalp does not crease.
      const w = t / 0.35;
      return [0, chain.firstBone, 1 - w, w];
    }
    return [chain.firstBone + j, chain.firstBone + next, 1 - frac, frac];
  }

  /** A ribbon along `path` lying on the head surface. */
  ribbon(
    path: readonly THREE.Vector3[],
    width: number,
    chain: Chain | null,
    uOffset: number,
    flip: boolean,
  ): void {
    const base = this.positions.length / 3;
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const outward = new THREE.Vector3();
    const left = new THREE.Vector3();
    const right = new THREE.Vector3();
    const n = path.length;
    for (let i = 0; i < n; i += 1) {
      const p = path[i]!;
      dir.subVectors(path[Math.min(n - 1, i + 1)]!, path[Math.max(0, i - 1)]!).normalize();
      outward.subVectors(p, this.head.center).divide(this.head.radii).normalize();
      side.crossVectors(dir, outward);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      const s = i / (n - 1);
      const w = width * (1 - 0.55 * s * s) * 0.5;
      left.copy(p).addScaledVector(side, -w);
      right.copy(p).addScaledVector(side, w);
      // Roots are darker: ambient occlusion inside the hair volume.
      const shade = 0.7 + 0.3 * Math.min(1, s * 3);
      const u0 = flip ? 1 : 0;
      for (const [point, u] of [
        [left, u0],
        [right, 1 - u0],
      ] as const) {
        this.positions.push(point.x, point.y, point.z);
        // Normals point away from the head so the cards light as one volume.
        const normal = outward
          .clone()
          .lerp(side.clone().multiplyScalar(u - 0.5), 0.25)
          .normalize();
        this.normals.push(normal.x, normal.y, normal.z);
        this.uvs.push(uOffset + u * 0.25, s);
        this.colors.push(shade, shade, shade);
        const [a, b, wa, wb] = this.weights(point, chain);
        this.skinIndex.push(a, b, 0, 0);
        this.skinWeight.push(wa, wb, 0, 0);
      }
    }
    for (let i = 0; i + 1 < n; i += 1) {
      const a = base + i * 2;
      this.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndex, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeight, 4));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function surfacePoint(
  head: HeadShape,
  azimuth: number,
  elevation: number,
  lift: number,
): THREE.Vector3 {
  const r = head.radii;
  return new THREE.Vector3(
    (r.x + lift) * Math.sin(azimuth) * Math.cos(elevation),
    (r.y + lift) * Math.sin(elevation),
    (r.z + lift) * Math.cos(azimuth) * Math.cos(elevation),
  ).add(head.center);
}

/** Pushes `point` out of the head ellipsoid inflated by `lift`. */
function keepOutside(head: HeadShape, point: THREE.Vector3, lift: number): void {
  const r = head.radii;
  const local = point.clone().sub(head.center);
  const scaled = new THREE.Vector3(
    local.x / (r.x + lift),
    local.y / (r.y + lift),
    local.z / (r.z + lift),
  );
  const length = scaled.length();
  if (length < 1 && length > 1e-6) point.copy(head.center).add(local.multiplyScalar(1 / length));
}

function hairlineAt(recipe: StyleRecipe, azimuth: number): number {
  const front = (1 + Math.cos(azimuth)) / 2;
  const [f, s, n] = recipe.hairline;
  const outline =
    front >= 0.5 ? s + (f - s) * ((front - 0.5) * 2) ** 1.5 : n + (s - n) * (front * 2) ** 0.8;
  const temple = 0.085 * Math.exp(-(((Math.abs(azimuth) - 0.85) / 0.32) ** 2));
  return outline + temple + 0.018 * Math.sin(azimuth * 11) + 0.012 * Math.sin(azimuth * 17);
}

export interface HairGeometry {
  readonly cards: THREE.BufferGeometry;
  readonly cap: THREE.BufferGeometry;
  readonly chains: readonly Chain[];
  readonly cardCount: number;
}

const geometryCache = new Map<string, HairGeometry>();

export function hairCacheKey(
  rigKey: string,
  style: CardHairStyleId,
  hat: boolean,
  quality: WardrobeQuality,
): string {
  return `${rigKey}|${style}|${hat ? 'hat' : '-'}|${quality.hairCardDensity}|${quality.hairCardSegments}`;
}

/** Builds (or reuses) the card and cap geometry of one style on one head. */
export function buildHairGeometry(
  rigKey: string,
  head: HeadShape,
  style: CardHairStyleId,
  hat: boolean,
  quality: WardrobeQuality,
): HairGeometry {
  const key = hairCacheKey(rigKey, style, hat, quality);
  const cached = geometryCache.get(key);
  if (cached) return cached;
  const built = growHair(head, recipe(style, head.nativeLong), hat, quality);
  geometryCache.set(key, built);
  return built;
}

export function clearHairCache(): void {
  for (const entry of geometryCache.values()) {
    entry.cards.dispose();
    entry.cap.dispose();
  }
  geometryCache.clear();
}

/**
 * Keeps long loose strands out of the face: in front of the ears and below
 * the brow, a strand is pushed out to the side of the face.
 */
function clearFace(head: HeadShape, point: THREE.Vector3, side: number): void {
  const fx = (point.x - head.center.x) / head.radii.x;
  const fz = (point.z - head.center.z) / head.radii.z;
  const fy = (point.y - head.center.y) / head.radii.y;
  if (fz > -0.15 && fy < 0.35 && Math.abs(fx) < 0.92) {
    // Tucked behind the cheek: beside the head and back from the face plane.
    point.x = head.center.x + side * 0.92 * head.radii.x;
    point.z = Math.min(point.z, head.center.z - 0.2 * head.radii.z);
  }
}

/** A short fringe ends at the brow instead of covering the eyes. */
function pastBrow(head: HeadShape, point: THREE.Vector3): boolean {
  const fz = (point.z - head.center.z) / head.radii.z;
  const fy = (point.y - head.center.y) / head.radii.y;
  const fx = (point.x - head.center.x) / head.radii.x;
  return fz > 0.35 && fy < 0.38 && Math.abs(fx) < 0.75;
}

/** Under a hat only the hair below the brim is kept. */
const HAT_BRIM_ELEVATION = 0.12;

function growHair(
  head: HeadShape,
  style: StyleRecipe,
  hat: boolean,
  quality: WardrobeQuality,
): HairGeometry {
  const random = mulberry32(0x5157 + Math.round(style.length * 1000) + style.roots);
  const segments = quality.hairCardSegments * (style.length > 0.15 ? 2 : 1);

  // Spring chains: around the back and sides for long hair, one for a ponytail.
  const chains: Chain[] = [];
  let nextBone = 1;
  const addChain = (start: THREE.Vector3, azimuth: number, length: number) => {
    const joints = length > 0.3 ? 4 : 3;
    chains.push({ start, azimuth, segment: length / joints, joints, firstBone: nextBone });
    nextBone += joints;
  };
  const gather = style.gather
    ? new THREE.Vector3(
        style.gather[0] * head.radii.x,
        style.gather[1] * head.radii.y,
        style.gather[2] * head.radii.z,
      ).add(head.center)
    : null;
  if (style.springs && style.tail && gather) {
    addChain(gather.clone().add(new THREE.Vector3(0, -0.01, -0.02)), Math.PI, style.tail.length);
  } else if (style.springs) {
    const startElevation = -0.35;
    for (const azimuth of [Math.PI, 2.45, -2.45, 1.75, -1.75]) {
      const start = surfacePoint(head, azimuth, startElevation, style.volume + 0.01);
      addChain(start, azimuth, Math.max(0.12, style.length - 0.1));
    }
  }
  const chainFor = (azimuth: number): Chain | null => {
    if (chains.length === 0 || style.tail) return null;
    let best: Chain | null = null;
    let bestDistance = Infinity;
    for (const chain of chains) {
      const d = Math.abs(
        Math.atan2(Math.sin(azimuth - chain.azimuth), Math.cos(azimuth - chain.azimuth)),
      );
      if (d < bestDistance) {
        bestDistance = d;
        best = chain;
      }
    }
    // Front strands (face framing) stay with the nearest side chain.
    return best;
  };

  const writer = new CardWriter(head);
  const count = Math.max(40, Math.round(style.roots * quality.hairCardDensity));
  const golden = Math.PI * (3 - Math.sqrt(5));
  let cards = 0;
  const lift = (layer: number) => style.volume * (0.35 + 0.65 * layer);
  const longLoose = !gather && !style.quiff && style.length > 0.12;

  for (let i = 0; i < count * 2; i += 1) {
    if (cards >= count) break;
    // Fibonacci points over the upper part of the head.
    const y = 1 - (i / (count * 2 - 1)) * 1.7;
    const elevation = Math.asin(Math.max(-1, Math.min(1, y)));
    const azimuth = ((i * golden) % (Math.PI * 2)) - Math.PI;
    if (elevation < hairlineAt(style, azimuth)) continue;
    if (hat && elevation > HAT_BRIM_ELEVATION) continue;
    cards += 1;
    const layer = random();
    const strandLift = lift(layer);
    const root = surfacePoint(head, azimuth, elevation, strandLift * 0.4);
    const length = style.length * (1 - style.lengthJitter * random());
    const path: THREE.Vector3[] = [root.clone()];
    const outward = root.clone().sub(head.center).divide(head.radii).normalize();
    // Combing: down the head for loose styles, toward the gather point otherwise.
    const dir = new THREE.Vector3();
    if (gather) dir.subVectors(gather, root).normalize().addScaledVector(outward, 0.25).normalize();
    else if (style.quiff && Math.abs(azimuth) < 0.7 && elevation > 0.3)
      dir.set(0, 0.9, 0.55).normalize();
    else {
      const down = new THREE.Vector3(0, -1, 0).addScaledVector(outward, 0.35);
      // Part slightly off centre: the front falls to the sides. Long hair is
      // swept back from the face so it frames it instead of covering it.
      const front = Math.max(0, Math.cos(azimuth));
      const sweep = longLoose ? 1.1 : 0.35;
      down.x += Math.sign(root.x - head.center.x + 0.01) * sweep * front;
      if (longLoose) {
        // Long hair is combed from a centre part down the scalp meridian
        // (sideways and back at the front), hugging the head instead of
        // flaring out into a dome.
        const rx = root.x - head.center.x;
        const comb = new THREE.Vector3(
          Math.sign(rx + 1e-4) * (Math.abs(rx) / head.radii.x + 0.6 * front),
          0,
          (root.z - head.center.z) / head.radii.z - 1.2 * front,
        );
        if (comb.lengthSq() < 1e-6) comb.set(0, 0, -1);
        comb.normalize();
        dir
          .copy(comb)
          .multiplyScalar(Math.max(0.2, Math.sin(elevation)))
          .add(new THREE.Vector3(0, -Math.cos(elevation), 0));
        dir.addScaledVector(outward, -dir.dot(outward)).addScaledVector(outward, 0.05).normalize();
      } else dir.copy(down).normalize().lerp(outward, 0.35).normalize();
    }
    const strandLength = style.quiff && Math.abs(azimuth) < 0.7 && elevation > 0.3 ? 0.085 : length;
    const step = strandLength / segments;
    const point = root.clone();
    const side = new THREE.Vector3().crossVectors(dir, outward).normalize();
    for (let s = 1; s <= segments; s += 1) {
      point.addScaledVector(dir, step);
      if (gather && point.distanceTo(gather) < step * 1.2) {
        point.copy(gather);
        path.push(point.clone());
        break;
      }
      keepOutside(head, point, strandLift);
      if (longLoose) clearFace(head, point, root.x >= head.center.x ? 1 : -1);
      else if (!gather && pastBrow(head, point)) break;
      if (gather) {
        dir.lerp(new THREE.Vector3().subVectors(gather, point).normalize(), 0.5).normalize();
      } else if (style.quiff && Math.abs(azimuth) < 0.7 && elevation > 0.3) {
        dir.lerp(new THREE.Vector3(0, 0.15, -1), 0.3).normalize();
      } else {
        dir.y -= 0.18 + 0.4 * (s / segments);
        // Below the ears gravity wins: loose hair stops flaring out and falls,
        // long hair behind the shoulders.
        const fy = (point.y - head.center.y) / head.radii.y;
        if (fy < 0) {
          dir.x *= 0.7;
          dir.z = dir.z * 0.7 - (longLoose ? 0.12 : 0);
        }
        dir.normalize();
      }
      const shown = point.clone();
      if (style.curl > 0) {
        const phase = (s / segments) * style.curlWaves * Math.PI * 2 + layer * 6;
        shown.addScaledVector(side, Math.sin(phase) * style.curl);
        shown.addScaledVector(outward, (Math.cos(phase) * 0.5 + 0.5) * style.curl * 0.6);
      }
      path.push(shown);
    }
    if (path.length < 2) continue;
    writer.ribbon(
      path,
      style.cardWidth,
      chainFor(azimuth),
      Math.floor(random() * 4) * 0.25,
      random() < 0.5,
    );
  }

  // Ponytail: a bundle of strands falling from the gather point.
  if (style.tail && gather) {
    const chain = chains[0] ?? null;
    const tailCount = Math.max(16, Math.round(style.tail.roots * quality.hairCardDensity));
    for (let i = 0; i < tailCount; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 0.012 * Math.sqrt(random());
      const start = gather
        .clone()
        .add(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, -0.01));
      const path: THREE.Vector3[] = [start.clone()];
      const dir = new THREE.Vector3(Math.cos(angle) * 0.25, -0.25, -1).normalize();
      const length = style.tail.length * (0.75 + 0.25 * random());
      const tailSegments = segments + 2;
      const point = start.clone();
      for (let s = 1; s <= tailSegments; s += 1) {
        point.addScaledVector(dir, length / tailSegments);
        // Fan out then taper to a point.
        const t = s / tailSegments;
        dir.y -= 0.45;
        dir.x += Math.cos(angle) * 0.05 * (1 - t);
        dir.normalize();
        keepOutside(head, point, 0.02);
        path.push(point.clone());
      }
      writer.ribbon(path, style.tail.width, chain, Math.floor(random() * 4) * 0.25, random() < 0.5);
      cards += 1;
    }
  }

  // Bun: arcs wrapped around a sphere at the gather point.
  if (style.bun && gather) {
    const bunCount = Math.max(14, Math.round(style.bun.cards * quality.hairCardDensity));
    const center = gather.clone().add(
      gather
        .clone()
        .sub(head.center)
        .normalize()
        .multiplyScalar(style.bun.radius * 0.7),
    );
    for (let i = 0; i < bunCount; i += 1) {
      const axis = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
      const start = new THREE.Vector3(1, 0, 0);
      if (Math.abs(axis.x) > 0.9) start.set(0, 1, 0);
      start.cross(axis).normalize();
      const r = style.bun.radius * (0.8 + 0.25 * random());
      const sweep = Math.PI * (0.9 + 0.6 * random());
      const steps = quality.hairCardSegments + 2;
      const path: THREE.Vector3[] = [];
      for (let s = 0; s <= steps; s += 1) {
        const p = start
          .clone()
          .applyAxisAngle(axis, (sweep * s) / steps)
          .multiplyScalar(r)
          .add(center);
        path.push(p);
      }
      writer.ribbon(path, style.cardWidth * 1.1, null, Math.floor(random() * 4) * 0.25, false);
      cards += 1;
    }
  }

  return { cards: writer.build(), cap: buildCap(head, style, hat), chains, cardCount: cards };
}

/** The opaque scalp layer under the cards. */
function buildCap(head: HeadShape, style: StyleRecipe, hat: boolean): THREE.BufferGeometry {
  const columns = 28;
  const rows = 14;
  const positions: number[] = [];
  const normals: number[] = [];
  const columnIndex = new Int16Array(columns + 1).fill(-1);
  const top = hat ? HAT_BRIM_ELEVATION : Math.PI / 2;
  for (let c = 0; c <= columns; c += 1) {
    const azimuth = -Math.PI + (c / columns) * Math.PI * 2;
    const edge = hairlineAt(style, azimuth) + 0.065;
    if (edge >= top) continue;
    columnIndex[c] = positions.length / 3;
    for (let r = 0; r <= rows; r += 1) {
      const t = r / rows;
      const elevation = THREE.MathUtils.lerp(edge, top, t);
      // Seat the hairline close to the skin and give its coverage layer volume
      // gradually toward the crown, under the more irregular card silhouette.
      const lift = 0.0007 + (style.volume * 0.3 + 0.0013) * Math.min(1, t * 5);
      const p = surfacePoint(head, azimuth, elevation, lift);
      positions.push(p.x, p.y, p.z);
      const n = p.clone().sub(head.center).divide(head.radii).normalize();
      normals.push(n.x, n.y, n.z);
    }
  }
  const indices: number[] = [];
  for (let c = 0; c < columns; c += 1) {
    const first = columnIndex[c]!;
    const second = columnIndex[c + 1]!;
    if (first < 0 || second < 0) continue;
    for (let r = 0; r < rows; r += 1) {
      const a = first + r;
      const b = second + r;
      indices.push(a, b, a + 1);
      if (hat || r < rows - 1) indices.push(b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------

const strandTextures = new Map<boolean, THREE.DataTexture>();

/**
 * Four columns of strand clumps (one per card variant), each a few dozen
 * hairs with soft edges and a tapering alpha toward the tip.
 */
export function getStrandTexture(facial = false): THREE.DataTexture {
  const cached = strandTextures.get(facial);
  if (cached) return cached;
  const width = 256;
  const height = 128;
  const data = new Uint8Array(width * height * 4);
  const random = mulberry32(0x4a1e);
  const alpha = new Float32Array(width * height);
  const tone = new Float32Array(width * height).fill(1);
  for (let variant = 0; variant < 4; variant += 1) {
    const x0 = variant * 64;
    const strands = facial ? 9 : 34;
    for (let h = 0; h < strands; h += 1) {
      const cx = x0 + 6 + random() * 52;
      const thickness = facial ? 1 + random() * 0.7 : 0.8 + random() * 1.3;
      const length = 0.7 + random() * 0.3;
      const drift = (random() - 0.5) * 6;
      const shade = 0.72 + random() * 0.28;
      for (let y = 0; y < height; y += 1) {
        const t = y / (height - 1);
        if (t > length) break;
        const x = cx + drift * t;
        const taper = 1 - Math.max(0, (t - length * 0.7) / (length * 0.3));
        for (let dx = -3; dx <= 3; dx += 1) {
          const px = Math.round(x) + dx;
          if (px < x0 || px >= x0 + 64) continue;
          const falloff = Math.max(0, 1 - Math.abs(px - x) / (thickness * taper + 0.2));
          const index = y * width + px;
          if (falloff > alpha[index]!) {
            alpha[index] = falloff;
            tone[index] = shade;
          }
        }
      }
    }
  }
  for (let i = 0; i < width * height; i += 1) {
    const value = Math.round(255 * tone[i]!);
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = Math.round(255 * Math.min(1, alpha[i]! * 1.4));
  }
  const strandTexture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  strandTexture.colorSpace = THREE.SRGBColorSpace;
  strandTexture.magFilter = THREE.LinearFilter;
  strandTexture.minFilter = THREE.LinearMipmapLinearFilter;
  strandTexture.generateMipmaps = true;
  strandTexture.needsUpdate = true;
  strandTextures.set(facial, strandTexture);
  return strandTexture;
}

const cardMaterials = new Map<string, THREE.MeshStandardMaterial>();
const capMaterials = new Map<string, THREE.MeshStandardMaterial>();

export function hairCardMaterial(
  color: string,
  physical: boolean,
  facial = false,
): THREE.MeshStandardMaterial {
  const key = `${color}|${physical}|${facial}`;
  const cached = cardMaterials.get(key);
  if (cached) return cached;
  const parameters: THREE.MeshStandardMaterialParameters = {
    color,
    map: getStrandTexture(facial),
    alphaTest: facial ? 0.3 : 0.42,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0,
    // Many overlapping cards seen edge-on catch a lot of Fresnel reflection,
    // which washed dark hair out to grey; keep the reflections weak.
    envMapIntensity: 0.5,
    vertexColors: true,
  };
  const material = physical
    ? new THREE.MeshPhysicalMaterial({
        ...parameters,
        // A tinted sheen (not white) keeps dark hair dark: a white sheen washed
        // brown cards out to beige under the sun.
        specularIntensity: 0.3,
        sheen: 0.35,
        sheenRoughness: 0.45,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.15),
      })
    : new THREE.MeshStandardMaterial(parameters);
  material.name = 'hair-cards';
  cardMaterials.set(key, material);
  return material;
}

export function hairCapMaterial(color: string): THREE.MeshStandardMaterial {
  const cached = capMaterials.get(color);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(0.75),
    roughness: 0.8,
    metalness: 0,
  });
  material.name = 'hair-cap';
  capMaterials.set(color, material);
  return material;
}

// ---------------------------------------------------------------------------
// Instance
// ---------------------------------------------------------------------------

export interface HairInstance {
  readonly group: THREE.Group;
  readonly springs: SpringBoneSystem | null;
  readonly cardCount: number;
  readonly triangles: number;
  dispose(): void;
}

export interface HairOptions {
  readonly rig: BodyRig;
  readonly head: AttachmentFrame;
  /** Upper-back anchor for the shoulder colliders (optional). */
  readonly back?: AttachmentFrame;
  readonly fitScale: number;
  readonly style: CardHairStyleId;
  readonly color: string;
  readonly hat: boolean;
  readonly quality: WardrobeQuality;
  readonly castShadow: boolean;
}

function anchorGroup(frame: AttachmentFrame, fitScale: number, name: string): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.quaternion.copy(frame.restQuaternion).invert();
  group.scale.setScalar(1 / (frame.restScale * fitScale));
  frame.bone.add(group);
  return group;
}

/** Attaches a hairstyle to the head bone. `dispose()` removes it again. */
export function createHair(options: HairOptions): HairInstance {
  const head = measureHead(options.rig);
  const geometry = buildHairGeometry(
    options.rig.key,
    head,
    options.style,
    options.hat,
    options.quality,
  );
  const group = anchorGroup(options.head, options.fitScale, 'wardrobe-hair');
  const cardMaterial = hairCardMaterial(options.color, options.quality.physicalFabric);
  const cap = new THREE.Mesh(geometry.cap, hairCapMaterial(options.color));
  cap.name = 'hair-cap';
  cap.castShadow = false;
  cap.receiveShadow = true;
  group.add(cap);

  let cards: THREE.Mesh;
  let springs: SpringBoneSystem | null = null;
  let backGroup: THREE.Group | null = null;
  if (geometry.chains.length > 0) {
    const root = new THREE.Bone();
    root.name = 'hair-root';
    group.add(root);
    const bones: THREE.Bone[] = [root];
    const chainInputs: SpringChainInput[] = [];
    for (const chain of geometry.chains) {
      const chainBones: THREE.Bone[] = [];
      let parent: THREE.Object3D = root;
      for (let j = 0; j < chain.joints; j += 1) {
        const bone = new THREE.Bone();
        bone.name = `hair-chain-${chain.firstBone}-${j}`;
        if (j === 0) bone.position.copy(chain.start);
        else bone.position.set(0, -chain.segment, 0);
        parent.add(bone);
        parent = bone;
        chainBones.push(bone);
        bones.push(bone);
      }
      chainInputs.push({
        bones: chainBones,
        tipOffset: new THREE.Vector3(0, -chain.segment, 0),
        settings: {
          stiffness: options.style === 'ponytail' ? 0.9 : 1.4,
          drag: options.style === 'ponytail' ? 0.25 : 0.4,
          gravity: 1.6,
          hitRadius: 0.025,
          maxAngle: 1.3,
        },
      });
    }
    // Bone inverses in the mesh frame: the mesh and the root share the anchor group.
    group.updateMatrixWorld(true);
    const groupInverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const inverses = bones.map((bone) =>
      new THREE.Matrix4().multiplyMatrices(groupInverse, bone.matrixWorld).invert(),
    );
    const skeleton = new THREE.Skeleton(bones, inverses);
    const skinned = new THREE.SkinnedMesh(geometry.cards, cardMaterial);
    skinned.bind(skeleton, new THREE.Matrix4());
    cards = skinned;

    const colliders: SphereCollider[] = [
      {
        object: group,
        offset: head.center.clone(),
        radius: Math.max(head.radii.x, head.radii.z) * 1.02,
      },
    ];
    if (options.back) {
      backGroup = anchorGroup(options.back, options.fitScale, 'wardrobe-hair-colliders');
      colliders.push(
        { object: backGroup, offset: new THREE.Vector3(0, 0.02, -0.06), radius: 0.12 },
        { object: backGroup, offset: new THREE.Vector3(0.13, 0.08, -0.02), radius: 0.07 },
        { object: backGroup, offset: new THREE.Vector3(-0.13, 0.08, -0.02), radius: 0.07 },
      );
    }
    springs = new SpringBoneSystem(chainInputs, colliders, options.quality.springHz);
  } else {
    cards = new THREE.Mesh(geometry.cards, cardMaterial);
  }
  cards.name = 'hair-cards';
  cards.frustumCulled = false;
  cards.castShadow = options.castShadow;
  cards.receiveShadow = true;
  group.add(cards);

  const index = geometry.cards.getIndex();
  return {
    group,
    springs,
    cardCount: geometry.cardCount,
    triangles: (index ? index.count : 0) / 3 + (geometry.cap.getIndex()?.count ?? 0) / 3,
    dispose: () => {
      springs?.dispose();
      if (cards instanceof THREE.SkinnedMesh) cards.skeleton.dispose();
      group.removeFromParent();
      group.clear();
      backGroup?.removeFromParent();
    },
  };
}
