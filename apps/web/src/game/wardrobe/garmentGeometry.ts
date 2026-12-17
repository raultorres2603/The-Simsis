import * as THREE from 'three';

/**
 * TASK-059 garment geometry primitives (pure, no materials).
 *
 * - `MeshBuilder` accumulates a skinned, multi-material BufferGeometry.
 * - `WeightDonor` copies skin weights from the nearest source vertices.
 * - `fitRings` measures the body (or an original garment) around a bone path,
 *   one radius per angle bin, so a loft hugs the real silhouette.
 * - `emitLoft` stitches rings into a tube with metre UVs, hem turn-backs and
 *   per-vertex shade (seams, ribbing).
 *
 * Everything works in the shared bind space of the character meshes.
 */

export const SLOT = {
  /** Fabric on the original garment surface (original UVs and baked normal map). */
  base: 0,
  /** Fabric on generated surfaces (metre UVs, fabric normal map). */
  loft: 1,
  /** Skin fill where a garment no longer covers the body. */
  skin: 2,
  /** Metal and plastic hardware: zips, buttons, buckles, aglets. */
  hardware: 3,
  /** Second fabric: ribbing, belts, soles, linings. */
  accent: 4,
} as const;

export type Slot = (typeof SLOT)[keyof typeof SLOT];
export const SLOT_COUNT = 5;

export interface SkinSample {
  readonly index: readonly [number, number, number, number];
  readonly weight: readonly [number, number, number, number];
}

export class MeshBuilder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly skinIndex: number[] = [];
  readonly skinWeight: number[] = [];
  private readonly indices: number[][] = Array.from({ length: SLOT_COUNT }, () => []);
  /** Vertex ranges whose normals the builder recomputes (lofts, boxes). */
  private readonly computeRanges: [number, number][] = [];
  /** Pairs of vertices that must share a normal (UV seams of lofts). */
  private readonly weldPairs: [number, number][] = [];

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  addVertex(
    position: THREE.Vector3,
    normal: THREE.Vector3,
    u: number,
    v: number,
    shade: number,
    skin: SkinSample,
  ): number {
    this.positions.push(position.x, position.y, position.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.uvs.push(u, v);
    this.colors.push(shade, shade, shade);
    this.skinIndex.push(...skin.index);
    this.skinWeight.push(...skin.weight);
    return this.vertexCount - 1;
  }

  positionOf(vertex: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.fromArray(this.positions, vertex * 3);
  }

  triangle(slot: Slot, a: number, b: number, c: number): void {
    this.indices[slot]!.push(a, b, c);
  }

  recomputeNormals(start: number, end: number): void {
    if (end > start) this.computeRanges.push([start, end]);
  }

  weld(a: number, b: number): void {
    this.weldPairs.push([a, b]);
  }

  triangleCount(slot?: Slot): number {
    if (slot !== undefined) return this.indices[slot]!.length / 3;
    return this.indices.reduce((sum, list) => sum + list.length / 3, 0);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    const count = this.vertexCount;
    const positions = new Float32Array(this.positions);
    const normals = new Float32Array(this.normals);
    this.computeNormals(positions, normals);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uvs), 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setAttribute(
      'skinIndex',
      new THREE.BufferAttribute(new Uint16Array(this.skinIndex), 4),
    );
    geometry.setAttribute(
      'skinWeight',
      new THREE.BufferAttribute(new Float32Array(this.skinWeight), 4),
    );
    const all: number[] = [];
    this.indices.forEach((list, slot) => {
      if (list.length === 0) return;
      geometry.addGroup(all.length, list.length, slot);
      for (const value of list) all.push(value);
    });
    geometry.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(all, 1) : all);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }

  private computeNormals(positions: Float32Array, normals: Float32Array): void {
    if (this.computeRanges.length === 0) return;
    const inRange = new Uint8Array(this.vertexCount);
    for (const [start, end] of this.computeRanges) inRange.fill(1, start, end);
    const accum = new Float32Array(positions.length);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (const list of this.indices) {
      for (let i = 0; i < list.length; i += 3) {
        const ia = list[i]!;
        const ib = list[i + 1]!;
        const ic = list[i + 2]!;
        if (!inRange[ia] && !inRange[ib] && !inRange[ic]) continue;
        a.fromArray(positions, ia * 3);
        b.fromArray(positions, ib * 3);
        c.fromArray(positions, ic * 3);
        n.subVectors(c, b).cross(a.clone().sub(b));
        for (const index of [ia, ib, ic]) {
          accum[index * 3] = accum[index * 3]! + n.x;
          accum[index * 3 + 1] = accum[index * 3 + 1]! + n.y;
          accum[index * 3 + 2] = accum[index * 3 + 2]! + n.z;
        }
      }
    }
    for (const [x, y] of this.weldPairs) {
      for (let k = 0; k < 3; k += 1) {
        const sum = accum[x * 3 + k]! + accum[y * 3 + k]!;
        accum[x * 3 + k] = sum;
        accum[y * 3 + k] = sum;
      }
    }
    for (let i = 0; i < this.vertexCount; i += 1) {
      if (!inRange[i]) continue;
      n.fromArray(accum, i * 3);
      if (n.lengthSq() < 1e-20) continue;
      n.normalize().toArray(normals, i * 3);
    }
  }
}

/**
 * Nearest-vertex skin weights. A uniform grid hash over the donor vertices;
 * the three nearest donors are blended by inverse distance.
 */
export class WeightDonor {
  private readonly cell: number;
  private readonly grid = new Map<string, number[]>();
  private readonly points: Float32Array;
  private readonly index: Uint16Array;
  private readonly weight: Float32Array;

  constructor(
    sources: readonly { geometry: THREE.BufferGeometry; accept?: (vertex: number) => boolean }[],
    cell: number,
  ) {
    this.cell = cell;
    const points: number[] = [];
    const index: number[] = [];
    const weight: number[] = [];
    for (const { geometry, accept } of sources) {
      const position = geometry.getAttribute('position');
      const skinIndex = geometry.getAttribute('skinIndex');
      const skinWeight = geometry.getAttribute('skinWeight');
      for (let i = 0; i < position.count; i += 1) {
        if (accept && !accept(i)) continue;
        points.push(position.getX(i), position.getY(i), position.getZ(i));
        for (let k = 0; k < 4; k += 1) {
          index.push(skinIndex.getComponent(i, k));
          weight.push(skinWeight.getComponent(i, k));
        }
      }
    }
    this.points = new Float32Array(points);
    this.index = new Uint16Array(index);
    this.weight = new Float32Array(weight);
    for (let i = 0; i < this.points.length / 3; i += 1) {
      const key = this.key(this.points[i * 3]!, this.points[i * 3 + 1]!, this.points[i * 3 + 2]!);
      let bucket = this.grid.get(key);
      if (!bucket) {
        bucket = [];
        this.grid.set(key, bucket);
      }
      bucket.push(i);
    }
  }

  get size(): number {
    return this.points.length / 3;
  }

  private key(x: number, y: number, z: number): string {
    return `${Math.floor(x / this.cell)},${Math.floor(y / this.cell)},${Math.floor(z / this.cell)}`;
  }

  /** Blended weights of the nearest donors (searching outward up to `maxRings` cells). */
  sample(point: THREE.Vector3, maxRings = 4): SkinSample {
    const cx = Math.floor(point.x / this.cell);
    const cy = Math.floor(point.y / this.cell);
    const cz = Math.floor(point.z / this.cell);
    const best: { i: number; d: number }[] = [];
    for (let ring = 1; ring <= maxRings; ring += 1) {
      best.length = 0;
      for (let x = cx - ring; x <= cx + ring; x += 1) {
        for (let y = cy - ring; y <= cy + ring; y += 1) {
          for (let z = cz - ring; z <= cz + ring; z += 1) {
            const bucket = this.grid.get(`${x},${y},${z}`);
            if (!bucket) continue;
            for (const i of bucket) {
              const dx = this.points[i * 3]! - point.x;
              const dy = this.points[i * 3 + 1]! - point.y;
              const dz = this.points[i * 3 + 2]! - point.z;
              best.push({ i, d: dx * dx + dy * dy + dz * dz });
            }
          }
        }
      }
      if (best.length >= 3) break;
    }
    if (best.length === 0) return { index: [0, 0, 0, 0], weight: [1, 0, 0, 0] };
    best.sort((p, q) => p.d - q.d || p.i - q.i);
    const merged = new Map<number, number>();
    for (const { i, d } of best.slice(0, 3)) {
      const blend = 1 / (Math.sqrt(d) + this.cell * 0.05);
      for (let k = 0; k < 4; k += 1) {
        const w = this.weight[i * 4 + k]!;
        if (w <= 0) continue;
        const bone = this.index[i * 4 + k]!;
        merged.set(bone, (merged.get(bone) ?? 0) + w * blend);
      }
    }
    const top = [...merged].sort((p, q) => q[1] - p[1] || p[0] - q[0]).slice(0, 4);
    const total = top.reduce((sum, [, w]) => sum + w, 0) || 1;
    const index = [0, 0, 0, 0] as [number, number, number, number];
    const weight = [0, 0, 0, 0] as [number, number, number, number];
    top.forEach(([bone, w], k) => {
      index[k] = bone;
      weight[k] = w / total;
    });
    return { index, weight };
  }
}

// ---------------------------------------------------------------------------
// Ring fitting
// ---------------------------------------------------------------------------

export interface RingFrame {
  readonly center: THREE.Vector3;
  readonly tangent: THREE.Vector3;
  /** Front-facing axis (angle 0). */
  readonly u: THREE.Vector3;
  /** Angle +pi/2 axis. */
  readonly v: THREE.Vector3;
}

export function ringFrame(center: THREE.Vector3, tangent: THREE.Vector3): RingFrame {
  const t = tangent.clone().normalize();
  const front = new THREE.Vector3(0, 0, 1);
  if (Math.abs(t.dot(front)) > 0.95) front.set(0, 1, 0);
  const u = front.sub(t.clone().multiplyScalar(t.dot(front))).normalize();
  const v = new THREE.Vector3().crossVectors(t, u).normalize();
  return { center: center.clone(), tangent: t, u, v };
}

/** Point on a ring at `angle` and `radius`. */
export function ringPoint(
  frame: RingFrame,
  angle: number,
  radius: number,
  out = new THREE.Vector3(),
) {
  return out
    .copy(frame.center)
    .addScaledVector(frame.u, Math.cos(angle) * radius)
    .addScaledVector(frame.v, Math.sin(angle) * radius);
}

/** Points along a polyline at even spacing (bind units), from `from` to `to` arc fractions. */
export function samplePath(
  path: readonly THREE.Vector3[],
  rings: number,
): { point: THREE.Vector3; tangent: THREE.Vector3; arc: number }[] {
  const lengths = [0];
  for (let i = 1; i < path.length; i += 1) {
    lengths.push(lengths[i - 1]! + path[i]!.distanceTo(path[i - 1]!));
  }
  const total = lengths[lengths.length - 1]!;
  const out: { point: THREE.Vector3; tangent: THREE.Vector3; arc: number }[] = [];
  for (let r = 0; r < rings; r += 1) {
    const arc = rings === 1 ? 0 : (r / (rings - 1)) * total;
    let segment = 0;
    while (segment + 2 < path.length && lengths[segment + 1]! < arc) segment += 1;
    const a = path[segment]!;
    const b = path[segment + 1]!;
    const span = lengths[segment + 1]! - lengths[segment]!;
    const t = span > 0 ? (arc - lengths[segment]!) / span : 0;
    const point = a.clone().lerp(b, t);
    // Blend tangents near joints so rings do not fold through each other.
    const tangent = b.clone().sub(a).normalize();
    const blend = 0.35;
    if (t < blend && segment > 0) {
      const previous = a
        .clone()
        .sub(path[segment - 1]!)
        .normalize();
      tangent.lerp(previous, 0.5 * (1 - t / blend)).normalize();
    } else if (t > 1 - blend && segment + 2 < path.length) {
      const next = path[segment + 2]!.clone().sub(b).normalize();
      tangent.lerp(next, 0.5 * ((t - (1 - blend)) / blend)).normalize();
    }
    out.push({ point, tangent, arc });
  }
  return out;
}

export interface FittedRing {
  readonly frame: RingFrame;
  /** Radius per angle bin (bind units). */
  readonly radii: Float32Array;
  /** Arc length from the loft start, in bind units. */
  readonly arc: number;
}

/**
 * Measures the sample cloud around each ring: the largest radius per angle bin
 * within a slab around the ring plane. Empty bins are interpolated around the
 * ring; rings with no samples copy the nearest measured ring (or `fallback`).
 * The ring centre moves to the middle of the measured extent, so off-centre
 * bones (forearm, thigh) still get a hugging tube.
 */
export function fitRings(
  stations: readonly { point: THREE.Vector3; tangent: THREE.Vector3; arc: number }[],
  samples: Float32Array,
  segments: number,
  slab: number,
  fallback: number,
  recentre = true,
): FittedRing[] {
  const offset = new THREE.Vector3();
  const rings: { frame: RingFrame; radii: Float32Array; arc: number; measured: boolean }[] = [];
  for (const station of stations) {
    let frame = ringFrame(station.point, station.tangent);
    for (let pass = 0; pass < (recentre ? 2 : 1); pass += 1) {
      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;
      let found = 0;
      for (let i = 0; i < samples.length; i += 3) {
        offset.set(samples[i]!, samples[i + 1]!, samples[i + 2]!).sub(frame.center);
        if (Math.abs(offset.dot(frame.tangent)) > slab) continue;
        const u = offset.dot(frame.u);
        const v = offset.dot(frame.v);
        if (u * u + v * v > fallback * fallback * 9) continue;
        minU = Math.min(minU, u);
        maxU = Math.max(maxU, u);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
        found += 1;
      }
      if (pass === 0 && recentre && found >= 6) {
        const center = frame.center
          .clone()
          .addScaledVector(frame.u, (minU + maxU) / 2)
          .addScaledVector(frame.v, (minV + maxV) / 2);
        frame = { ...frame, center };
      }
    }

    const radii = new Float32Array(segments).fill(-1);
    for (let i = 0; i < samples.length; i += 3) {
      offset.set(samples[i]!, samples[i + 1]!, samples[i + 2]!).sub(frame.center);
      if (Math.abs(offset.dot(frame.tangent)) > slab) continue;
      const u = offset.dot(frame.u);
      const v = offset.dot(frame.v);
      const radius = Math.hypot(u, v);
      if (radius > fallback * 3) continue;
      let angle = Math.atan2(v, u);
      if (angle < 0) angle += Math.PI * 2;
      const bin = Math.min(segments - 1, Math.floor((angle / (Math.PI * 2)) * segments));
      if (radius > radii[bin]!) radii[bin] = radius;
    }
    const measured = fillCircular(radii);
    rings.push({ frame, radii, arc: station.arc, measured });
  }

  // Unmeasured rings copy the nearest measured one.
  const measuredIndex = rings.map((ring, i) => (ring.measured ? i : -1)).filter((i) => i >= 0);
  for (let i = 0; i < rings.length; i += 1) {
    if (rings[i]!.measured) continue;
    if (measuredIndex.length === 0) {
      rings[i]!.radii.fill(fallback);
      continue;
    }
    const nearest = measuredIndex.reduce((best, j) =>
      Math.abs(j - i) < Math.abs(best - i) ? j : best,
    );
    rings[i]!.radii.set(rings[nearest]!.radii);
  }

  // Smooth along and around.
  for (let pass = 0; pass < 2; pass += 1) {
    const copy = rings.map((ring) => Float32Array.from(ring.radii));
    for (let i = 0; i < rings.length; i += 1) {
      for (let s = 0; s < segments; s += 1) {
        const around =
          (copy[i]![(s + segments - 1) % segments]! +
            copy[i]![s]! * 2 +
            copy[i]![(s + 1) % segments]!) /
          4;
        const along =
          i > 0 && i + 1 < rings.length
            ? (copy[i - 1]![s]! + copy[i]![s]! * 2 + copy[i + 1]![s]!) / 4
            : copy[i]![s]!;
        // Keep the larger: smoothing must never cut into the body.
        rings[i]!.radii[s] = Math.max(copy[i]![s]! * 0.92, (around + along) / 2);
      }
    }
  }
  return rings.map(({ frame, radii, arc }) => ({ frame, radii, arc }));
}

/** Fills empty (-1) bins by circular interpolation. Returns false when nothing was measured. */
function fillCircular(radii: Float32Array): boolean {
  const n = radii.length;
  const known: number[] = [];
  for (let i = 0; i < n; i += 1) if (radii[i]! >= 0) known.push(i);
  if (known.length === 0) return false;
  if (known.length === 1) {
    radii.fill(radii[known[0]!]!);
    return true;
  }
  for (let k = 0; k < known.length; k += 1) {
    const a = known[k]!;
    const b = known[(k + 1) % known.length]!;
    const gap = (b - a + n) % n;
    for (let step = 1; step < gap; step += 1) {
      const t = step / gap;
      radii[(a + step) % n] = radii[a]! * (1 - t) + radii[b]! * t;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Loft
// ---------------------------------------------------------------------------

export interface LoftRing {
  readonly frame: RingFrame;
  readonly radii: Float32Array;
  /** Arc position in metres (v texture coordinate). */
  readonly v: number;
  /** Vertex shade multiplier (ribbing, cuffs). */
  readonly shade: number;
}

export interface LoftOptions {
  readonly slot: Slot;
  readonly unitsPerMetre: number;
  /** Angles (radians) of seams: darker and pulled in slightly. */
  readonly seams?: readonly number[];
  /** Seam depth in bind units. */
  readonly seamDepth?: number;
  /** Open angular span centred at `openAngle` (a jacket front), radians. 0 = closed tube. */
  readonly openWidth?: number;
  readonly openAngle?: number;
}

/**
 * Stitches rings into a tube. Vertices get metre UVs (u around the girth, v
 * along the path), a seam shade and nearest-donor skin weights.
 */
export function emitLoft(
  builder: MeshBuilder,
  rings: readonly LoftRing[],
  donor: WeightDonor,
  options: LoftOptions,
): void {
  if (rings.length < 2) return;
  const segments = rings[0]!.radii.length;
  const start = builder.vertexCount;
  const seams = options.seams ?? [];
  const seamDepth = options.seamDepth ?? 0;
  const point = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const openWidth = options.openWidth ?? 0;
  const openAngle = options.openAngle ?? 0;
  const angleFor = (s: number) => {
    if (openWidth <= 0) return (s / segments) * Math.PI * 2;
    // Spread the segments over the closed part only.
    const span = Math.PI * 2 - openWidth;
    return openAngle + openWidth / 2 + (s / segments) * span;
  };
  const columns = segments + 1;

  for (const ring of rings) {
    let girth = 0;
    let previous: THREE.Vector3 | null = null;
    for (let s = 0; s <= segments; s += 1) {
      const angle = angleFor(s);
      const bin = Math.min(
        segments - 1,
        Math.floor(
          ((((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * segments,
        ),
      );
      let radius = ring.radii[bin]!;
      let shade = ring.shade;
      for (const seam of seams) {
        const delta = Math.atan2(Math.sin(angle - seam), Math.cos(angle - seam));
        const falloff = Math.exp(-((delta / 0.07) ** 2));
        radius -= seamDepth * falloff;
        shade *= 1 - 0.14 * falloff;
      }
      ringPoint(ring.frame, angle, radius, point);
      normal
        .copy(ring.frame.u)
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(ring.frame.v, Math.sin(angle));
      if (previous) girth += point.distanceTo(previous) / options.unitsPerMetre;
      previous = point.clone();
      builder.addVertex(point, normal, girth, ring.v, shade, donor.sample(point));
    }
    if (openWidth <= 0) builder.weld(builder.vertexCount - columns, builder.vertexCount - 1);
  }
  for (let r = 0; r + 1 < rings.length; r += 1) {
    for (let s = 0; s < segments; s += 1) {
      const a = start + r * columns + s;
      const b = a + 1;
      const c = a + columns;
      const d = c + 1;
      builder.triangle(options.slot, a, b, c);
      builder.triangle(options.slot, b, d, c);
    }
  }
  builder.recomputeNormals(start, builder.vertexCount);
}

/**
 * A rigid-looking box (pocket, zip pull, buckle) laid on a surface frame and
 * skinned with the donor weights at its centre so it moves with the cloth.
 */
export function emitBox(
  builder: MeshBuilder,
  slot: Slot,
  center: THREE.Vector3,
  axes: { x: THREE.Vector3; y: THREE.Vector3; z: THREE.Vector3 },
  size: { x: number; y: number; z: number },
  donor: WeightDonor,
  shade = 1,
): void {
  const skin = donor.sample(center);
  const corner = new THREE.Vector3();
  const { x, y, z } = axes;
  const nx = x.clone().negate();
  const ny = y.clone().negate();
  const nz = z.clone().negate();
  // [normal, a, b, half normal, half a, half b] with a x b = normal.
  const faces: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number, number, number][] = [
    [x, y, z, size.x / 2, size.y / 2, size.z / 2],
    [nx, y, nz, size.x / 2, size.y / 2, size.z / 2],
    [y, z, x, size.y / 2, size.z / 2, size.x / 2],
    [ny, z, nx, size.y / 2, size.z / 2, size.x / 2],
    [z, x, y, size.z / 2, size.x / 2, size.y / 2],
    [nz, x, ny, size.z / 2, size.x / 2, size.y / 2],
  ];
  for (const [n, a, b, hn, ha, hb] of faces) {
    const base = builder.vertexCount;
    for (const [sa, sb] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      corner
        .copy(center)
        .addScaledVector(n, hn)
        .addScaledVector(a, ha * sa)
        .addScaledVector(b, hb * sb);
      builder.addVertex(corner, n, (sa + 1) * 0.02, (sb + 1) * 0.02, shade, skin);
    }
    builder.triangle(slot, base, base + 1, base + 2);
    builder.triangle(slot, base, base + 2, base + 3);
  }
}

/** A small disc (button, rivet, aglet end) facing `normal`. */
export function emitDisc(
  builder: MeshBuilder,
  slot: Slot,
  center: THREE.Vector3,
  normal: THREE.Vector3,
  radius: number,
  thickness: number,
  donor: WeightDonor,
  segments = 10,
): void {
  const skin = donor.sample(center);
  const n = normal.clone().normalize();
  const a = new THREE.Vector3(0, 1, 0);
  if (Math.abs(a.dot(n)) > 0.9) a.set(1, 0, 0);
  const u = a.sub(n.clone().multiplyScalar(a.dot(n))).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const top = center.clone().addScaledVector(n, thickness);
  const hub = builder.addVertex(top, n, 0.5, 0.5, 1, skin);
  const rim: number[] = [];
  const side: number[] = [];
  const p = new THREE.Vector3();
  const radial = new THREE.Vector3();
  for (let s = 0; s < segments; s += 1) {
    const angle = (s / segments) * Math.PI * 2;
    radial.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle));
    p.copy(top).addScaledVector(radial, radius);
    rim.push(builder.addVertex(p, n, 0.5, 0.5, 1, skin));
    p.copy(center).addScaledVector(radial, radius);
    side.push(builder.addVertex(p, radial, 0.5, 0.5, 0.8, skin));
  }
  for (let s = 0; s < segments; s += 1) {
    const next = (s + 1) % segments;
    builder.triangle(slot, hub, rim[s]!, rim[next]!);
    builder.triangle(slot, rim[s]!, side[s]!, side[next]!);
    builder.triangle(slot, rim[s]!, side[next]!, rim[next]!);
  }
}
