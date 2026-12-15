import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DetailLevel } from '../settings/GraphicsConfig';
import { PartBuilder, roundness } from '../scene/mall/geometryKit';

/**
 * Small modelling toolkit for worn accessories: everything is built in body metres
 * (+Y up, +Z in front of the character), merged per material slot, and cached by the
 * caller. Detail (segment counts, stitching, hardware) scales with the graphics tier.
 */

export const MODEL_SLOTS = [
  'primary',
  'secondary',
  'trim',
  'metal',
  'stitch',
  'dark',
  'lens',
] as const;
export type ModelSlot = (typeof MODEL_SLOTS)[number];

/** Texture tiles per metre for surface grain and weave. */
export const UV_PER_METRE = 28;

export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** 0 (low) to 3 (ultra). */
export function detailRank(detail: DetailLevel): number {
  return detail === 'low' ? 0 : detail === 'medium' ? 1 : detail === 'high' ? 2 : 3;
}

/** Stitching and small hardware only appear from High up. */
export function hasFineDetail(detail: DetailLevel): boolean {
  return detailRank(detail) >= 2;
}

export class ModelBuilder extends PartBuilder<ModelSlot> {
  /** Accessory parts are scaled to the rig after building; radii are not metres. */
  protected override readonly adaptiveTessellation = false;
  readonly rank: number;
  /** Circular segment count for small round parts. */
  readonly sides: number;
  /** Samples along a curve. */
  readonly along: number;

  constructor(detail: DetailLevel) {
    super(detail);
    this.rank = detailRank(detail);
    this.sides = roundness(detail).sides;
    this.along = [10, 18, 30, 44][this.rank]!;
  }

  /** A round cord or tube through the points. */
  tube(slot: ModelSlot, points: THREE.Vector3[], radius: number, closed = false): this {
    const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
    const radial = Math.max(5, Math.round(this.sides / 3));
    return this.add(slot, new THREE.TubeGeometry(curve, this.along, radius, radial, closed));
  }

  /** A flat strap (rectangular section) following the points; `outward` orients its face. */
  ribbon(
    slot: ModelSlot,
    points: THREE.Vector3[],
    width: number,
    thickness: number,
    outward: (point: THREE.Vector3) => THREE.Vector3,
  ): this {
    return this.add(slot, ribbonGeometry(points, width, thickness, this.along * 2, outward));
  }

  /** A ring of given radius and tube radius in the XY plane (faces +Z). */
  ring(slot: ModelSlot, radius: number, tube: number, at: Parameters<PartBuilder['add']>[2] = {}) {
    const radial = Math.max(5, Math.round(this.sides / 3));
    return this.add(slot, new THREE.TorusGeometry(radius, tube, radial, this.sides * 2), at);
  }

  /** Metre-based box-projected UVs, so grain and weave have the same size on every part. */
  override build(): Partial<Record<ModelSlot, THREE.BufferGeometry>> {
    const slots = super.build();
    for (const geometry of Object.values(slots)) {
      if (geometry) worldUvs(geometry, UV_PER_METRE);
    }
    return slots;
  }

  /** Stitching along a curved path (for example on a rounded surface). */
  stitchPath(points: THREE.Vector3[], dashes: number): this {
    if (!hasFineDetail(this.level)) return this;
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const samples = curve.getSpacedPoints(dashes * 2);
    for (let index = 0; index < dashes; index += 1) {
      const from = samples[index * 2]!;
      const to = samples[index * 2 + 1]!;
      const direction = to.clone().sub(from);
      const length = direction.length();
      if (length < 1e-6) continue;
      const geometry = new THREE.BoxGeometry(length * 1.05, 0.0016, 0.0016);
      geometry.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(1, 0, 0),
          direction.normalize(),
        ),
      );
      const centre = from.clone().lerp(to, 0.5);
      geometry.translate(centre.x, centre.y, centre.z);
      this.add('stitch', geometry);
    }
    return this;
  }

  /** A stitched seam: short dashes along a line, lying on the surface `lift` above it. */
  stitch(from: THREE.Vector3, to: THREE.Vector3, count: number): this {
    if (!hasFineDetail(this.level)) return this;
    const direction = to.clone().sub(from);
    const length = direction.length();
    const dash = (length / count) * 0.55;
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      direction.clone().normalize(),
    );
    for (let index = 0; index < count; index += 1) {
      const centre = from.clone().lerp(to, (index + 0.5) / count);
      const geometry = new THREE.BoxGeometry(dash, 0.0016, 0.0016);
      geometry.applyQuaternion(quat);
      geometry.translate(centre.x, centre.y, centre.z);
      this.add('stitch', geometry);
    }
    return this;
  }

  /** Stitching around a rectangle lying in a plane of constant z, facing `side` (+1 or -1). */
  stitchRect(centre: THREE.Vector3, width: number, height: number, inset: number, perDash = 0.012) {
    const hx = width / 2 - inset;
    const hy = height / 2 - inset;
    const corner = (sx: number, sy: number) => v3(centre.x + sx * hx, centre.y + sy * hy, centre.z);
    const dashes = (length: number) => Math.max(3, Math.round(length / perDash));
    this.stitch(corner(-1, 1), corner(1, 1), dashes(hx * 2));
    this.stitch(corner(-1, -1), corner(1, -1), dashes(hx * 2));
    this.stitch(corner(-1, -1), corner(-1, 1), dashes(hy * 2));
    this.stitch(corner(1, -1), corner(1, 1), dashes(hy * 2));
    return this;
  }
}

/**
 * Rectangular-section strap along a smooth path. Faces are flat shaded per segment,
 * which reads as a stitched webbing edge and keeps the geometry non-indexed.
 */
export function ribbonGeometry(
  points: THREE.Vector3[],
  width: number,
  thickness: number,
  samples: number,
  outward: (point: THREE.Vector3) => THREE.Vector3,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const centres = curve.getSpacedPoints(samples);
  const rings: THREE.Vector3[][] = [];
  const along: number[] = [];
  let travelled = 0;
  centres.forEach((point, index) => {
    if (index > 0) travelled += point.distanceTo(centres[index - 1]!);
    along.push(travelled);
    const tangent = curve.getTangentAt(index / samples).normalize();
    const normal = outward(point).clone();
    normal.addScaledVector(tangent, -normal.dot(tangent));
    if (normal.lengthSq() < 1e-8) normal.set(0, 0, 1);
    normal.normalize();
    const side = new THREE.Vector3().crossVectors(tangent, normal).normalize();
    const hw = width / 2;
    const ht = thickness / 2;
    rings.push([
      point.clone().addScaledVector(side, -hw).addScaledVector(normal, ht),
      point.clone().addScaledVector(side, hw).addScaledVector(normal, ht),
      point.clone().addScaledVector(side, hw).addScaledVector(normal, -ht),
      point.clone().addScaledVector(side, -hw).addScaledVector(normal, -ht),
    ]);
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const push = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    v0: number,
    v1: number,
  ) => {
    for (const [p, u, v] of [
      [a, 0, v0],
      [b, 1, v0],
      [c, 1, v1],
      [a, 0, v0],
      [c, 1, v1],
      [d, 0, v1],
    ] as const) {
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  };
  for (let index = 0; index < rings.length - 1; index += 1) {
    const a = rings[index]!;
    const b = rings[index + 1]!;
    const v0 = along[index]! / 0.05;
    const v1 = along[index + 1]! / 0.05;
    // Four faces: outer, right, inner, left.
    push(a[0]!, a[1]!, b[1]!, b[0]!, v0, v1);
    push(a[1]!, a[2]!, b[2]!, b[1]!, v0, v1);
    push(a[2]!, a[3]!, b[3]!, b[2]!, v0, v1);
    push(a[3]!, a[0]!, b[0]!, b[3]!, v0, v1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  // Winding may face either way depending on the path direction: make the outer face agree.
  const first = rings[0]!;
  const probe = new THREE.Vector3()
    .subVectors(first[1]!, first[0]!)
    .cross(new THREE.Vector3().subVectors(rings[1]![0]!, first[0]!));
  const expected = outward(centres[0]!);
  if (probe.dot(expected) < 0) flipWinding(geometry);
  return geometry;
}

function flipWinding(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let index = 0; index < position.count; index += 3) {
    for (const attribute of [position, uv]) {
      const size = attribute.itemSize;
      for (let k = 0; k < size; k += 1) {
        const a = attribute.getComponent(index + 1, k);
        attribute.setComponent(index + 1, k, attribute.getComponent(index + 2, k));
        attribute.setComponent(index + 2, k, a);
      }
    }
  }
  geometry.computeVertexNormals();
}

/** Bends a geometry in place: `offset(x, y, z)` returns the new y for each vertex. */
export function displaceY(
  geometry: THREE.BufferGeometry,
  offset: (x: number, y: number, z: number) => number,
): void {
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    position.setY(index, offset(x, y, z));
  }
  position.needsUpdate = true;
}

/** Smooth normals after deforming a lathe or sphere: welds the seam first. */
export function resmooth(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const welded = mergeVertices(geometry, 1e-5);
  welded.computeVertexNormals();
  // Planar UVs keep the surface textures from vanishing after the weld.
  const position = welded.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    uv[index * 2] =
      (Math.atan2(position.getX(index), position.getZ(index)) / (Math.PI * 2) + 0.5) * 6;
    uv[index * 2 + 1] = position.getY(index) * 12;
  }
  welded.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.dispose();
  return welded;
}

/**
 * Replaces UVs with box-projected world coordinates: each vertex uses the plane facing
 * its normal. Surface detail then has the same physical size on every part and no
 * stretching on extruded or deformed shapes.
 */
export function worldUvs(geometry: THREE.BufferGeometry, perMetre: number): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const nx = Math.abs(normal.getX(index));
    const ny = Math.abs(normal.getY(index));
    const nz = Math.abs(normal.getZ(index));
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    let u: number;
    let v: number;
    if (nx >= ny && nx >= nz) {
      u = z;
      v = y;
    } else if (ny >= nz) {
      u = x;
      v = z;
    } else {
      u = x;
      v = y;
    }
    uv[index * 2] = u * perMetre;
    uv[index * 2 + 1] = v * perMetre;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
