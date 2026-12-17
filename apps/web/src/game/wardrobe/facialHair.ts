import * as THREE from 'three';
import { jointOf, type BodyRig, type PartSource } from './bodyRig';
import { hairCardMaterial, mulberry32 } from './hairCards';
import type { WardrobeQuality } from './wardrobeQuality';

/**
 * TASK-060 facial hair, grown on the character's own face.
 *
 * The lower face is found on each model from its nose tip and chin. Stubble is a
 * thin dotted shell over those skin triangles; a moustache or beard adds short
 * hair cards rooted on them. Both copy the skin weights under them, so they
 * follow the head in every clip without extra bones or per-frame work.
 *
 * Geometry is in bind space (like the garments) and cached per model, style and
 * card density.
 */

export type FacialHairStyleId = 'stubble' | 'moustache' | 'beard';

/** Appearance `facialHair` index → style (order of `FACIAL_HAIR_LABELS`). */
export function facialHairStyle(index: number | undefined): FacialHairStyleId | null {
  return index === 1 ? 'stubble' : index === 2 ? 'moustache' : index === 3 ? 'beard' : null;
}

/** Face landmarks in metres from the head bone (+Y up, +Z forward). */
export interface FaceShape {
  readonly noseY: number;
  readonly noseZ: number;
  readonly chinY: number;
}

interface FacePoints {
  readonly skin: PartSource;
  readonly face: FaceShape;
  /** Vertex positions in head metres. */
  readonly points: readonly THREE.Vector3[];
  /** 1 where the vertex belongs to the head or neck. */
  readonly onHead: Uint8Array;
}

function facePoints(rig: BodyRig): FacePoints | null {
  const skin = rig.parts.get('skin');
  if (!skin) return null;
  const head = jointOf(rig, 'Head');
  const headIndex = rig.boneIndex.get('Head');
  const neckIndex = rig.boneIndex.get('Neck');
  const position = skin.geometry.getAttribute('position');
  const points: THREE.Vector3[] = [];
  const onHead = new Uint8Array(position.count);
  let noseY = 0;
  let noseZ = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    const point = new THREE.Vector3()
      .fromBufferAttribute(position, i)
      .sub(head)
      .divideScalar(rig.unitsPerMetre);
    points.push(point);
    const bone = skin.dominant[i];
    if (bone === headIndex || bone === neckIndex) onHead[i] = 1;
    // The nose tip is the front-most point of the face's centre line.
    if (bone === headIndex && Math.abs(point.x) < 0.012 && point.y >= 0 && point.y <= 0.12) {
      if (point.z > noseZ) {
        noseZ = point.z;
        noseY = point.y;
      }
    }
  }
  if (noseZ === -Infinity) return null;
  // The chin is the lowest point of the centre line that is still near the front.
  let chinY = noseY;
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]!;
    if (skin.dominant[i] !== headIndex || Math.abs(point.x) >= 0.012) continue;
    if (point.z >= noseZ - 0.06 && point.y < chinY) chinY = point.y;
  }
  if (noseY - chinY < 0.03) return null;
  return { skin, face: { noseY, noseZ, chinY }, points, onHead };
}

/** The face landmarks of one model, or `null` when they cannot be found. */
export function measureFace(rig: BodyRig): FaceShape | null {
  return facePoints(rig)?.face ?? null;
}

const smooth = (edge0: number, edge1: number, value: number): number =>
  THREE.MathUtils.smoothstep(value, edge0, edge1);

/**
 * How much hair a point of the face carries (0..1). `u` runs from the nose tip
 * (0) down to the chin (1).
 */
export function facialCoverage(
  style: FacialHairStyleId,
  face: FaceShape,
  point: THREE.Vector3,
): number {
  const u = (face.noseY - point.y) / (face.noseY - face.chinY);
  const x = Math.abs(point.x);
  // Nothing behind the ears, and nothing down the neck: below the chin line only
  // the front of the jaw carries hair.
  if (point.z < face.noseZ - 0.115) return 0;
  const belowChin = 1 - smooth(face.chinY - 0.012, face.chinY + 0.002, point.y);
  const neck =
    (1 - smooth(face.chinY + 0.006, face.chinY + 0.018, point.y)) *
    (1 - smooth(face.noseZ - 0.07, face.noseZ - 0.05, point.z));
  const keep = (1 - belowChin) * (1 - neck);

  const moustache =
    smooth(0.16, 0.26, u) *
    (1 - smooth(0.37, 0.46, u)) *
    (1 - smooth(0.024, 0.034, x)) *
    smooth(face.noseZ - 0.047, face.noseZ - 0.038, point.z);
  if (style === 'moustache') return moustache;

  // Upper edge of the beard: under the lower lip, past the mouth corners, then
  // up the cheek to the sideburn.
  const edge =
    x < 0.024
      ? 0.68
      : x < 0.038
        ? THREE.MathUtils.lerp(0.68, 0.46, (x - 0.024) / 0.014)
        : THREE.MathUtils.lerp(0.46, -0.1, Math.min(1, (x - 0.038) / 0.035));
  const jaw = smooth(edge, edge + 0.14, u);
  // Taper the sideburn behind the jaw so growth does not spread onto the ear.
  const behindSideburn =
    smooth(0.048, 0.071, x) * (1 - smooth(face.noseZ - 0.094, face.noseZ - 0.069, point.z));
  return Math.max(jaw * (1 - behindSideburn), moustache) * keep;
}

export interface FacialHairGeometry {
  readonly shell: THREE.BufferGeometry;
  /** `null` for stubble. */
  readonly cards: THREE.BufferGeometry | null;
  readonly cardCount: number;
}

const cache = new Map<string, FacialHairGeometry | null>();

export function clearFacialHairCache(): void {
  for (const entry of cache.values()) {
    entry?.shell.dispose();
    entry?.cards?.dispose();
  }
  cache.clear();
}

interface SkinBuffers {
  readonly positions: number[];
  readonly normals: number[];
  readonly uvs: number[];
  readonly colors: number[];
  readonly skinIndex: number[];
  readonly skinWeight: number[];
  readonly indices: number[];
}

const emptyBuffers = (): SkinBuffers => ({
  positions: [],
  normals: [],
  uvs: [],
  colors: [],
  skinIndex: [],
  skinWeight: [],
  indices: [],
});

function toGeometry(buffers: SkinBuffers, colorSize: 3 | 4): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.colors, colorSize));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(buffers.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(buffers.skinWeight, 4));
  geometry.setIndex(buffers.indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function copySkin(source: PartSource, vertex: number, out: SkinBuffers): void {
  const index = source.geometry.getAttribute('skinIndex');
  const weight = source.geometry.getAttribute('skinWeight');
  for (let k = 0; k < 4; k += 1) {
    out.skinIndex.push(index.getComponent(vertex, k));
    out.skinWeight.push(weight.getComponent(vertex, k));
  }
}

/** Front surface depth per 6 mm cell, to skip the mouth interior behind the lips. */
function frontDepth(data: FacePoints): (point: THREE.Vector3) => boolean {
  const cell = (p: THREE.Vector3) => `${Math.round(p.x / 0.006)},${Math.round(p.y / 0.006)}`;
  const front = new Map<string, number>();
  data.points.forEach((point, i) => {
    if (!data.onHead[i]) return;
    const key = cell(point);
    if (point.z > (front.get(key) ?? -Infinity)) front.set(key, point.z);
  });
  return (point) => Math.abs(point.x) > 0.03 || point.z >= (front.get(cell(point)) ?? 0) - 0.008;
}

const CARD_COUNTS: Record<FacialHairStyleId, number> = { stubble: 0, moustache: 220, beard: 1100 };
const CARD_SEGMENTS = 3;
const SHELL_LIFT = 0.0006;

function build(
  rig: BodyRig,
  style: FacialHairStyleId,
  quality: WardrobeQuality,
): FacialHairGeometry | null {
  const data = facePoints(rig);
  if (!data) return null;
  const { skin, face, points } = data;
  const index = skin.geometry.getIndex();
  const normal = skin.geometry.getAttribute('normal');
  if (!index || !normal) return null;
  const visible = frontDepth(data);
  const coverage = points.map((point, i) =>
    data.onHead[i] && visible(point) ? facialCoverage(style, face, point) : 0,
  );

  const head = jointOf(rig, 'Head');
  const units = rig.unitsPerMetre;
  const toBind = (metres: THREE.Vector3) => metres.clone().multiplyScalar(units).add(head);
  const normalAt = (i: number) => new THREE.Vector3().fromBufferAttribute(normal, i).normalize();

  const shell = emptyBuffers();
  const remap = new Map<number, number>();
  const triangles: { a: number; b: number; c: number; weight: number }[] = [];
  let totalWeight = 0;
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const vertex = (i: number): number => {
    let out = remap.get(i);
    if (out !== undefined) return out;
    out = remap.size;
    remap.set(i, out);
    const n = normalAt(i);
    const p = toBind(points[i]!.clone().addScaledVector(n, SHELL_LIFT));
    shell.positions.push(p.x, p.y, p.z);
    shell.normals.push(n.x, n.y, n.z);
    // Cylindrical unwrap so the dots keep their size on the cheeks: one tile is 2 cm.
    const q = points[i]!;
    shell.uvs.push((Math.atan2(q.x, q.z - face.noseZ + 0.09) * 0.09) / 0.02, q.y / 0.02);
    shell.colors.push(1, 1, 1, coverage[i]!);
    copySkin(skin, i, shell);
    return out;
  };
  for (let t = 0; t + 2 < index.count; t += 3) {
    const a = index.getX(t);
    const b = index.getX(t + 1);
    const c = index.getX(t + 2);
    const mean = (coverage[a]! + coverage[b]! + coverage[c]!) / 3;
    if (mean <= 0) continue;
    shell.indices.push(vertex(a), vertex(b), vertex(c));
    ab.subVectors(points[b]!, points[a]!);
    ac.subVectors(points[c]!, points[a]!);
    const weight = ab.cross(ac).length() * mean * mean;
    if (weight <= 0) continue;
    triangles.push({ a, b, c, weight });
    totalWeight += weight;
  }
  if (shell.indices.length === 0) return null;

  const count = Math.round(CARD_COUNTS[style] * quality.hairCardDensity);
  if (count === 0 || totalWeight <= 0) {
    return { shell: toGeometry(shell, 4), cards: null, cardCount: 0 };
  }

  const cards = emptyBuffers();
  const random = mulberry32(0xbea2d);
  let placed = 0;
  // Even spacing along the cumulative weighted area, jittered inside the triangle.
  const spacing = totalWeight / count;
  let next = spacing * 0.5;
  let walked = 0;
  for (const triangle of triangles) {
    walked += triangle.weight;
    while (next <= walked && placed < count) {
      next += spacing;
      placed += 1;
      const r1 = Math.sqrt(random());
      const r2 = random();
      const wa = 1 - r1;
      const wb = r1 * (1 - r2);
      const wc = r1 * r2;
      const corners = [triangle.a, triangle.b, triangle.c] as const;
      const root = new THREE.Vector3()
        .addScaledVector(points[corners[0]]!, wa)
        .addScaledVector(points[corners[1]]!, wb)
        .addScaledVector(points[corners[2]]!, wc);
      const outward = normalAt(corners[0])
        .multiplyScalar(wa)
        .addScaledVector(normalAt(corners[1]), wb)
        .addScaledVector(normalAt(corners[2]), wc)
        .normalize();
      const nearest = corners[wa >= wb && wa >= wc ? 0 : wb >= wc ? 1 : 2];
      const u = (face.noseY - root.y) / (face.noseY - face.chinY);
      const upperLip = u < 0.5 && Math.abs(root.x) < 0.032;
      const chin = u > 0.75 && Math.abs(root.x) < 0.035;
      const density = facialCoverage(style, face, root);
      if (density < 0.06 || !visible(root)) {
        placed -= 1;
        continue;
      }
      const length =
        (upperLip ? 0.005 : chin ? 0.011 : 0.007) *
        (0.58 + 0.54 * random()) *
        (0.45 + 0.55 * Math.sqrt(density));
      const rootWidth = 0.00055 + 0.0006 * random();
      // A moustache is combed away from the centre; a beard hangs.
      const dir = upperLip
        ? new THREE.Vector3(Math.sign(root.x || 1), -0.18, 0)
        : new THREE.Vector3(Math.sign(root.x || 1) * 0.1, -1, 0);
      // Project growth onto the local skin before letting the tips lift away.
      dir.x += (random() - 0.5) * 0.45;
      dir.addScaledVector(outward, -dir.dot(outward));
      dir
        .normalize()
        .addScaledVector(outward, upperLip ? 0.19 : 0.28)
        .normalize();
      const side = new THREE.Vector3().crossVectors(dir, outward);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
      side.normalize();
      const column = Math.floor(random() * 4) * 0.25;
      const base = cards.positions.length / 3;
      const point = root.clone().addScaledVector(outward, SHELL_LIFT);
      for (let s = 0; s <= CARD_SEGMENTS; s += 1) {
        const t = s / CARD_SEGMENTS;
        const half = rootWidth * (1 - 0.78 * t);
        for (const edge of [-1, 1]) {
          const p = toBind(point.clone().addScaledVector(side, half * edge));
          cards.positions.push(p.x, p.y, p.z);
          cards.normals.push(outward.x, outward.y, outward.z);
          cards.uvs.push(column + (edge < 0 ? 0 : 0.25), t);
          const shade = 0.75 + 0.25 * t;
          cards.colors.push(shade, shade, shade);
          copySkin(skin, nearest, cards);
        }
        point.addScaledVector(dir, length / CARD_SEGMENTS);
        dir.addScaledVector(outward, 0.13);
        dir.normalize();
      }
      for (let s = 0; s < CARD_SEGMENTS; s += 1) {
        const a = base + s * 2;
        cards.indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }

  return { shell: toGeometry(shell, 4), cards: toGeometry(cards, 3), cardCount: placed };
}

/** Builds (or reuses) one style's geometry on one model. */
export function buildFacialHairGeometry(
  rig: BodyRig,
  style: FacialHairStyleId,
  quality: WardrobeQuality,
): FacialHairGeometry | null {
  const key = `${rig.key}|${style}|${quality.hairCardDensity}`;
  let entry = cache.get(key);
  if (entry === undefined) {
    entry = build(rig, style, quality);
    cache.set(key, entry);
  }
  return entry;
}

let dotTexture: THREE.DataTexture | null = null;

/** A tiling field of short dark hairs seen end on. */
function getDotTexture(): THREE.DataTexture {
  if (dotTexture) return dotTexture;
  const size = 64;
  const alpha = new Float32Array(size * size);
  const random = mulberry32(0x57ab);
  for (let dot = 0; dot < 520; dot += 1) {
    const cx = random() * size;
    const cy = random() * size;
    const strength = 0.55 + random() * 0.45;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = Math.round(cx) + dx;
        const y = Math.round(cy) + dy;
        // Slightly taller than wide: the hairs point down.
        const falloff = 1 - Math.hypot((x - cx) / 1.2, (y - cy) / 2.2);
        const i = ((y + size) % size) * size + ((x + size) % size);
        alpha[i] = Math.max(alpha[i]!, falloff * strength);
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    data.set([255, 255, 255, Math.round(255 * Math.min(1, 0.18 + alpha[i]! * 1.5))], i * 4);
  }
  dotTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  dotTexture.wrapS = dotTexture.wrapT = THREE.RepeatWrapping;
  dotTexture.colorSpace = THREE.SRGBColorSpace;
  dotTexture.magFilter = THREE.LinearFilter;
  dotTexture.minFilter = THREE.LinearMipmapLinearFilter;
  dotTexture.generateMipmaps = true;
  dotTexture.needsUpdate = true;
  return dotTexture;
}

const shellMaterials = new Map<string, THREE.MeshLambertMaterial>();

/** Denser under a moustache or beard than as stubble on its own. */
function shellMaterial(color: string, dense: boolean): THREE.MeshLambertMaterial {
  const key = `${color}|${dense}`;
  let material = shellMaterials.get(key);
  if (!material) {
    // Lambert: any specular reflection greys the dots out against the skin.
    material = new THREE.MeshLambertMaterial({
      color: new THREE.Color(color).multiplyScalar(dense ? 0.55 : 0.35),
      map: getDotTexture(),
      transparent: true,
      opacity: dense ? 0.92 : 0.8,
      depthWrite: false,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    material.name = 'facial-hair-shell';
    shellMaterials.set(key, material);
  }
  return material;
}

/**
 * The meshes of one character's facial hair, bound to its skeleton. Geometry and
 * materials are shared and cached: removing the meshes is all the cleanup needed.
 */
export function createFacialHair(
  rig: BodyRig,
  style: FacialHairStyleId,
  color: string,
  quality: WardrobeQuality,
): { meshes: THREE.SkinnedMesh[]; triangles: number } {
  const geometry = buildFacialHairGeometry(rig, style, quality);
  if (!geometry) return { meshes: [], triangles: 0 };
  const parts: [THREE.BufferGeometry, THREE.Material, string][] = [
    [geometry.shell, shellMaterial(color, style !== 'stubble'), 'wardrobe-facial-shell'],
  ];
  if (geometry.cards) {
    parts.push([
      geometry.cards,
      hairCardMaterial(color, quality.physicalFabric, true),
      'wardrobe-facial-cards',
    ]);
  }
  let triangles = 0;
  const meshes = parts.map(([shape, material, name]) => {
    const mesh = new THREE.SkinnedMesh(shape, material);
    mesh.name = name;
    mesh.bind(rig.skeleton, rig.reference.bindMatrix);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    triangles += (shape.getIndex()?.count ?? 0) / 3;
    return mesh;
  });
  return { meshes, triangles };
}
