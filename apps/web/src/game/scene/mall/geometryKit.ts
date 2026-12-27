import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DetailLevel } from '../../settings/GraphicsConfig';

/**
 * Material slots of the mall. Every procedural piece is built as one merged geometry per
 * slot, so a whole sofa, counter or garden costs a handful of draw calls and the material
 * (flat on Low, physically based on High) is chosen separately from the shape.
 */
export const MALL_SLOTS = [
  'fabric',
  'wood',
  'woodDark',
  'metal',
  'brass',
  'stone',
  'glass',
  'dark',
  'leaf',
  'leafLight',
  'leafCard',
  'soil',
  'lawn',
  'plaster',
  'light',
  'ceramic',
  'flowerA',
  'flowerB',
  'flowerC',
  'rug',
  'cloth1',
  'cloth2',
  'cloth3',
  'cloth4',
  'chrome',
  'water',
  'red',
  'taupe',
  'neon',
  'neonPink',
  // TASK-076: brushed steel of kitchens, which must not turn black without reflections.
  'steel',
] as const;
export type MallSlot = (typeof MALL_SLOTS)[number];
export type SlotGeometries = Partial<Record<MallSlot, THREE.BufferGeometry>>;

export { seededRandom } from './seededRandom';

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Rounded-box segment count and cylinder sides per detail level. */
export function roundness(detail: DetailLevel): { segments: number; sides: number } {
  switch (detail) {
    case 'low':
      return { segments: 1, sides: 8 };
    case 'medium':
      return { segments: 2, sides: 12 };
    case 'high':
      return { segments: 3, sides: 20 };
    default:
      return { segments: 4, sides: 28 };
  }
}

/**
 * Device pixels per metre at the closest zoom the camera allows on a large
 * display: base zoom about 86 CSS px/m on a 3840-wide viewport, times the
 * 1.9 maximum zoom multiplier, at DPR 1 (TASK-049).
 */
export const MAX_DEVICE_PIXELS_PER_METRE = 170;
/** Largest silhouette deviation from a true circle that adaptive tessellation allows. */
export const MAX_CHORD_ERROR_PX = 0.5;
const MIN_ADAPTIVE_SIDES = 8;

/**
 * Circle sides needed so the chord sagitta `r * (1 - cos(PI / n))` of a circle
 * of `radius` metres stays under `MAX_CHORD_ERROR_PX` at
 * `MAX_DEVICE_PIXELS_PER_METRE`. Rounded up to an even count.
 */
export function sidesForChordError(radius: number): number {
  const radiusPx = Math.abs(radius) * MAX_DEVICE_PIXELS_PER_METRE;
  if (!(radiusPx > MAX_CHORD_ERROR_PX)) return MIN_ADAPTIVE_SIDES;
  const needed = Math.ceil(Math.PI / Math.acos(1 - MAX_CHORD_ERROR_PX / radiusPx));
  return Math.max(MIN_ADAPTIVE_SIDES, needed + (needed % 2));
}

/**
 * High and Ultra round-part tessellation (TASK-049).
 *
 * The tier value stays the ceiling, so a large column keeps every side the tier
 * gives it; a small knob or rail gets only the sides its on-screen size can
 * show. Low and Medium are already coarser than the error bound and keep their
 * fixed counts.
 */
export function adaptiveSides(detail: DetailLevel, radius: number): number {
  const tier = roundness(detail).sides;
  if (detail === 'low' || detail === 'medium') return tier;
  return Math.min(tier, sidesForChordError(radius));
}

/** Rounded-box corner segments: a quarter circle uses a quarter of the sides. */
export function adaptiveCornerSegments(detail: DetailLevel, radius: number): number {
  const tier = roundness(detail).segments;
  if (detail === 'low' || detail === 'medium') return tier;
  return Math.min(tier, Math.max(2, Math.ceil(sidesForChordError(radius) / 4)));
}

export interface Placement {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const position = new THREE.Vector3();
const unit = new THREE.Vector3(1, 1, 1);

/** One step of putting a piece of furniture together (TASK-084). */
export interface AssemblyStep {
  /**
   * How its part is held: with screws, by turning it like the leg of a table, by pressing on it like a
   * cushion, or by pushing it in like a drawer.
   */
  readonly fix?: 'screw' | 'twist' | 'press' | 'slide';
  /** It has no part: what is done so far, upside down until here, is turned over. */
  readonly turnsOver?: boolean;
}

/** A door, or something that slides out, of a piece that is used (TASK-087). */
export interface LeafMotion {
  /** Parts with the same name move together. */
  readonly id: string;
  /** A point of its hinges. What slides has none that matters. */
  readonly hinge: readonly [number, number, number];
  /** Turns about an upright or a level axis, in radians, or slides out these metres to the front. */
  readonly motion:
    { readonly axis: 'x' | 'y'; readonly angle: number } | { readonly slide: number };
  /** Where a hand takes it, closed. */
  readonly handle: readonly [number, number, number];
}

/** Collects primitives per slot and merges them. Disposes every source geometry. */
/**
 * `S` is the slot vocabulary: the mall's by default, a smaller one for worn accessories.
 */
export class PartBuilder<S extends string = MallSlot> {
  private readonly parts = new Map<S, THREE.BufferGeometry[]>();
  /** Placement of the piece being drawn by `group`; null draws in the builder's own frame. */
  private frame: THREE.Matrix4 | null = null;

  /**
   * Size-aware round-part tessellation for High and Ultra (see `adaptiveSides`).
   * Subclasses whose geometry is scaled after building opt out, because their
   * radii are not in world metres.
   */
  protected readonly adaptiveTessellation: boolean = true;

  constructor(private readonly detail: DetailLevel) {}

  private sidesFor(radius: number): number {
    return this.adaptiveTessellation
      ? adaptiveSides(this.detail, radius)
      : roundness(this.detail).sides;
  }

  get level(): DetailLevel {
    return this.detail;
  }

  add(slot: S, geometry: THREE.BufferGeometry, at: Placement = {}): this {
    euler.set(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, 'YXZ');
    quaternion.setFromEuler(euler);
    position.set(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    matrix.compose(position, quaternion, unit);
    geometry.applyMatrix4(matrix);
    if (this.frame) geometry.applyMatrix4(this.frame);
    const list = this.parts.get(slot) ?? [];
    list.push(geometry);
    this.parts.set(slot, list);
    return this;
  }

  /**
   * What is added from here on is the part of the next step of the assembly. It changes nothing in the
   * finished piece: `StepBuilder` is the one that listens.
   */
  step(_how: AssemblyStep = {}): this {
    return this;
  }

  /** What is only seen while the piece is put together, because the rest covers it. */
  inside(_draw: () => void): this {
    return this;
  }

  /** What the finished piece has and does not come in the box, as the books of a shelf. */
  dressing(draw: () => void): this {
    draw();
    return this;
  }

  /**
   * What moves when the piece is used. It changes nothing in the closed piece: `ArticulatedBuilder` is the one
   * that listens, as with `hollow`.
   */
  leaf(_motion: LeafMotion, draw: () => void): this {
    draw();
    return this;
  }

  /** A closed piece is a block; the one that opens has an inside. */
  hollow(solid: () => void, _open: () => void): this {
    solid();
    return this;
  }

  /**
   * Draws everything `draw` adds in a local frame placed at `at` (position and turn about y), so a
   * furniture piece can be modelled around its own origin and facing and dropped anywhere.
   */
  group(at: Placement, draw: () => void): this {
    const outer = this.frame;
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(at.x ?? 0, at.y ?? 0, at.z ?? 0),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(at.rx ?? 0, at.ry ?? 0, at.rz ?? 0, 'YXZ'),
      ),
      new THREE.Vector3(1, 1, 1),
    );
    this.frame = outer ? outer.clone().multiply(local) : local;
    try {
      draw();
    } finally {
      this.frame = outer;
    }
    return this;
  }

  /** A box; `radius` > 0 rounds the edges. Position is the centre of the box. */
  box(slot: S, width: number, height: number, depth: number, at: Placement = {}, radius = 0): this {
    if (radius > 0) {
      const safe = Math.min(radius, width / 2, height / 2, depth / 2) * 0.98;
      return this.add(
        slot,
        new RoundedBoxGeometry(
          width,
          height,
          depth,
          this.adaptiveTessellation
            ? adaptiveCornerSegments(this.detail, safe)
            : roundness(this.detail).segments,
          safe,
        ),
        at,
      );
    }
    return this.add(slot, new THREE.BoxGeometry(width, height, depth), at);
  }

  cylinder(
    slot: S,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    at: Placement = {},
    sides?: number,
  ): this {
    return this.add(
      slot,
      new THREE.CylinderGeometry(
        radiusTop,
        radiusBottom,
        height,
        sides ?? this.sidesFor(Math.max(radiusTop, radiusBottom)),
        1,
      ),
      at,
    );
  }

  sphere(slot: S, radius: number, at: Placement = {}, scale?: [number, number, number]) {
    const sides = this.sidesFor(radius * (scale ? Math.max(...scale) : 1));
    const geometry = new THREE.SphereGeometry(radius, sides, Math.max(4, Math.round(sides / 2)));
    if (scale) geometry.scale(scale[0], scale[1], scale[2]);
    return this.add(slot, geometry, at);
  }

  /** A horizontal plane facing up (`rx` -90 degrees applied). */
  floorPlane(slot: S, width: number, depth: number, at: Placement = {}): this {
    const geometry = new THREE.PlaneGeometry(width, depth);
    geometry.rotateX(-Math.PI / 2);
    return this.add(slot, geometry, at);
  }

  /** A vertical plane facing +z before `ry` is applied. */
  wallPlane(slot: S, width: number, height: number, at: Placement = {}): this {
    return this.add(slot, new THREE.PlaneGeometry(width, height), at);
  }

  /** Merges each slot. Mixed indexed/non-indexed geometry is normalised first. */
  build(): Partial<Record<S, THREE.BufferGeometry>> {
    const result: Partial<Record<S, THREE.BufferGeometry>> = {};
    for (const [slot, list] of this.parts) {
      const allIndexed = list.every((geometry) => geometry.index !== null);
      const noneIndexed = list.every((geometry) => geometry.index === null);
      const uniform =
        allIndexed || noneIndexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(uniform, false);
      for (const geometry of list) geometry.dispose();
      if (uniform !== list) for (const geometry of uniform) geometry.dispose();
      if (merged) result[slot] = merged;
    }
    this.parts.clear();
    return result;
  }
}

export function disposeSlots(slots: SlotGeometries): void {
  for (const geometry of Object.values(slots)) geometry?.dispose();
}

export function triangleCount(slots: SlotGeometries): number {
  let total = 0;
  for (const geometry of Object.values(slots)) {
    if (!geometry) continue;
    total += (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
  }
  return total;
}

export function boundsOf(slots: SlotGeometries): THREE.Box3 {
  const box = new THREE.Box3();
  for (const geometry of Object.values(slots)) {
    if (!geometry) continue;
    geometry.computeBoundingBox();
    if (geometry.boundingBox) box.union(geometry.boundingBox);
  }
  return box;
}
