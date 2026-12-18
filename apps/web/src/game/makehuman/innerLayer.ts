import type * as THREE from 'three';
import { jointOf, type BodyRig } from '../wardrobe/bodyRig';
import { withoutTriangles } from './bodyCoverage';

const SECTORS = 24;
/** Samples per triangle side when the edge of the outer layer is measured. */
const EDGE_STEPS = 3;
/** Metres from the axis to the side of the skull. */
const SKULL_RADIUS = 0.095;

interface EdgeOptions {
  /** Vertical axis both layers surround, in bind space. */
  readonly axis: { readonly x: number; readonly z: number };
  /** Only vertices of the outer layer within this distance of the axis count. */
  readonly reach: number;
  /** The inner layer continues this far past the edge. */
  readonly margin: number;
  /** Nothing below this height is cut. */
  readonly floor?: number;
}

/**
 * The inner layer without what the outer layer covers. Around the axis, in `SECTORS`
 * directions, the lower edge of the outer layer is measured; inner triangles that
 * reach above that edge are dropped. Vertex buffers are shared with `inner`.
 */
function belowEdge(
  inner: THREE.BufferGeometry,
  edge: Float32Array,
  { axis, margin, floor = -Infinity }: EdgeOptions,
  /** Keep a triangle that only partly reaches under the outer layer. */
  keepPartial = false,
): THREE.BufferGeometry {
  const position = inner.getAttribute('position');
  const covered = new Uint8Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const limit = edge[sectorOf(position.getX(i) - axis.x, position.getZ(i) - axis.z)]! + margin;
    if (position.getY(i) > Math.max(limit, floor)) covered[i] = 1;
  }
  return withoutTriangles(inner, (a, b, c) => {
    const count = covered[a]! + covered[b]! + covered[c]!;
    return keepPartial ? count === 3 : count > 0;
  });
}

function sectorOf(x: number, z: number): number {
  const turn = (Math.atan2(x, z) + Math.PI) / (2 * Math.PI);
  return Math.min(SECTORS - 1, Math.floor(turn * SECTORS));
}

/**
 * Calls `visit` for points of the outer layer within the reach. Triangles are sampled,
 * not only their corners: a coarse hat can have a triangle that spans a whole sector.
 */
function sampleOuter(
  outer: THREE.BufferGeometry,
  { axis, reach }: EdgeOptions,
  visit: (sector: number, y: number, radius: number) => void,
): void {
  const position = outer.getAttribute('position');
  const index = outer.getIndex();
  const count = index ? index.count : position.count;
  const corner = (i: number) => (index ? index.getX(i) : i);
  for (let i = 0; i + 2 < count; i += 3) {
    const a = corner(i);
    const b = corner(i + 1);
    const c = corner(i + 2);
    for (let u = 0; u <= EDGE_STEPS; u += 1) {
      for (let v = 0; u + v <= EDGE_STEPS; v += 1) {
        const wa = u / EDGE_STEPS;
        const wb = v / EDGE_STEPS;
        const wc = 1 - wa - wb;
        const x = position.getX(a) * wa + position.getX(b) * wb + position.getX(c) * wc - axis.x;
        const z = position.getZ(a) * wa + position.getZ(b) * wb + position.getZ(c) * wc - axis.z;
        const radius = Math.hypot(x, z);
        if (radius > reach) continue;
        const y = position.getY(a) * wa + position.getY(b) * wb + position.getY(c) * wc;
        visit(sectorOf(x, z), y, radius);
      }
    }
  }
}

function lowerEdge(outer: THREE.BufferGeometry, options: EdgeOptions): Float32Array {
  const edge = new Float32Array(SECTORS).fill(Infinity);
  sampleOuter(outer, options, (sector, y) => {
    edge[sector] = Math.min(edge[sector]!, y);
  });
  return closeGaps(edge);
}

/** A direction in which the outer layer lies past the reach takes the nearest measured edge. */
function closeGaps(edge: Float32Array): Float32Array {
  return edge.map((value, sector) => {
    for (let step = 0; step <= SECTORS / 2; step += 1) {
      const near = Math.min(
        edge[(sector + step) % SECTORS]!,
        edge[(sector - step + SECTORS) % SECTORS]!,
      );
      if (Number.isFinite(near)) return near;
    }
    return value;
  });
}

/** The part of a hairstyle that shows below a hat, so nothing pokes through the crown. */
export function hairUnderHat(
  hair: THREE.BufferGeometry,
  hat: THREE.BufferGeometry,
  rig: BodyRig,
): THREE.BufferGeometry {
  const units = rig.unitsPerMetre;
  // A brim reaches far out; only what sits on the skull closes over the hair.
  const head = jointOf(rig, 'Head');
  // The joint sits behind the middle of the skull.
  const axis = { x: head.x, z: head.z + 0.02 * units };
  const options = { axis, reach: 0.135 * units, margin: 0.006 * units };
  const edge = lowerEdge(hat, options);
  // A headband or a tiara has no crown: hair may rise over it.
  const top = hat.boundingBox?.max.y ?? Infinity;
  if (top - Math.min(...edge) < 0.07 * units) return hair;
  return pressedByHat(belowEdge(hair, edge, options, true), hat, edge, options, units);
}

/**
 * A hat presses voluminous hair against the head: just under its edge the hair is no wider
 * than the hat, and it widens again further down. What is left of a triangle that reaches
 * under the hat ends at that edge. Positions are copied, not shared.
 */
function pressedByHat(
  hair: THREE.BufferGeometry,
  hat: THREE.BufferGeometry,
  edge: Float32Array,
  options: EdgeOptions,
  units: number,
): THREE.BufferGeometry {
  const { axis } = options;
  const width = new Float32Array(SECTORS).fill(-Infinity);
  sampleOuter(hat, options, (sector, y, radius) => {
    if (y < edge[sector]! + 0.012 * units) width[sector] = Math.max(width[sector]!, radius);
  });
  const position = hair.getAttribute('position').clone();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i) - axis.x;
    const z = position.getZ(i) - axis.z;
    const sector = sectorOf(x, z);
    if (!Number.isFinite(width[sector])) continue;
    const below = Math.max(0, edge[sector]! - position.getY(i));
    const allowed = width[sector]! - 0.003 * units + below * 0.7;
    const radius = Math.hypot(x, z);
    const limit = edge[sector]! + options.margin;
    const tucked = position.getY(i) > limit;
    if (tucked) position.setY(i, limit);
    // A corner from the top of the head moves out to the skull, or it would end inside it.
    const target = Math.min(allowed, tucked ? Math.max(radius, SKULL_RADIUS * units) : radius);
    if (radius < 1e-6 || target === radius) continue;
    position.setX(i, axis.x + (x * target) / radius);
    position.setZ(i, axis.z + (z * target) / radius);
  }
  hair.setAttribute('position', position);
  hair.userData.own = ['position'];
  return hair;
}

/** The hair that fits inside a raised hood: nothing that reaches past the skull or the neck. */
export function hairInHood(hair: THREE.BufferGeometry, rig: BodyRig): THREE.BufferGeometry {
  const units = rig.unitsPerMetre;
  const head = jointOf(rig, 'Head');
  const reach = 0.1 * units;
  const position = hair.getAttribute('position');
  const out = (i: number) =>
    position.getY(i) < head.y ||
    Math.hypot(position.getX(i) - head.x, position.getZ(i) - head.z - 0.02 * units) > reach;
  return withoutTriangles(hair, (a, b, c) => out(a) || out(b) || out(c));
}

/** Trousers or a skirt without the waistband, buckles and loops that a top lies over. */
export function waistUnderTop(
  bottom: THREE.BufferGeometry,
  top: THREE.BufferGeometry,
  rig: BodyRig,
): THREE.BufferGeometry {
  const units = rig.unitsPerMetre;
  const hips = jointOf(rig, 'Hips');
  // The reach leaves out the sleeves; below the floor a long coat may open and show the legs.
  const options = { axis: hips, reach: 0.27 * units, margin: 0.025 * units, floor: hips.y };
  return belowEdge(bottom, lowerEdge(top, options), options);
}
