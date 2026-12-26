import * as THREE from 'three';
import type { Opening } from './jobTimeline';

/**
 * A cardboard box that opens (TASK-082): four walls that fold down in bands like an accordion, four
 * flaps on their edges and the tape over them, in one geometry that is written again as it moves.
 *
 * Origin in the middle of the underside; the front is +z. In the texture, the left half is plain
 * cardboard, the right half has the printed marks and the strip at the bottom is the tape.
 */

/** Height of the folded cardboard. */
export const FOLDED_HEIGHT = 0.07;
const BAND = 0.12;
const TAPE_WIDTH = 0.06;
/** How far a flap turns from closed, outwards. The one at the back would go into the wall. */
const FLAP_TURN = [2.05, 1.55, 2.05, 2.05] as const;
/** Pieces of the texture, as [left, bottom, right, top]. */
const PLAIN = [0.01, 0.13, 0.49, 0.99] as const;
const PRINTED = [0.51, 0.13, 0.99, 0.99] as const;
const TAPE = [0.01, 0.01, 0.99, 0.09] as const;

type Region = readonly [number, number, number, number];
type Point = readonly [number, number, number];

/** The four sides, from the front: outward direction and the one along the wall. */
const SIDES = [
  { out: [0, 1], along: [1, 0] },
  { out: [0, -1], along: [-1, 0] },
  { out: [-1, 0], along: [0, 1] },
  { out: [1, 0], along: [0, -1] },
] as const;

export type CartonPose = Pick<Opening, 'flaps' | 'fold'>;
export const CLOSED: CartonPose = { flaps: [0, 0, 0, 0], fold: 0 };

export class Carton {
  readonly geometry = new THREE.BufferGeometry();
  private readonly bands: number;
  private readonly position: THREE.BufferAttribute;
  private readonly uv: THREE.BufferAttribute;
  private next = 0;
  private shown: CartonPose | null = null;

  constructor(private readonly size: THREE.Vector3) {
    this.bands = Math.max(2, Math.round(size.y / BAND / 2) * 2);
    // Walls, flaps, the underside, and the two halves of the tape.
    const quads = 4 * this.bands + 4 + 1 + 2;
    this.position = new THREE.BufferAttribute(new Float32Array(quads * 12), 3);
    this.uv = new THREE.BufferAttribute(new Float32Array(quads * 8), 2);
    const index: number[] = [];
    for (let quad = 0; quad < quads; quad += 1) {
      const first = quad * 4;
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('uv', this.uv);
    this.geometry.setIndex(index);
    this.pose(CLOSED);
  }

  /** Height of the edge of the walls. */
  rim(fold: number): number {
    return this.size.y + (Math.min(FOLDED_HEIGHT, this.size.y) - this.size.y) * fold;
  }

  /** Middle of the free edge of a flap: front, back, left or right. */
  flapEdge(side: number, turn: number, fold: number, out: THREE.Vector3): THREE.Vector3 {
    const { reach, rise, distance } = this.flap(side, turn);
    const [x, z] = SIDES[side]!.out;
    return out.set(x * (distance + reach), this.rim(fold) + rise, z * (distance + reach));
  }

  private flap(side: number, turn: number) {
    const { x, z } = this.size;
    const long = side < 2;
    const length = long ? z / 2 : Math.min(x / 2, z / 2);
    const angle = turn * FLAP_TURN[side]!;
    return {
      width: long ? x : z,
      distance: long ? z / 2 : x / 2,
      reach: -Math.cos(angle) * length,
      // The short ones are closed under the long ones.
      rise: Math.sin(angle) * length - (long ? 0 : 0.004),
    };
  }

  private quad(a: Point, b: Point, c: Point, d: Point, [left, bottom, right, top]: Region): void {
    [a, b, c, d].forEach((point, corner) => {
      this.position.setXYZ(this.next + corner, ...point);
    });
    this.uv.setXY(this.next, left, bottom);
    this.uv.setXY(this.next + 1, right, bottom);
    this.uv.setXY(this.next + 2, right, top);
    this.uv.setXY(this.next + 3, left, top);
    this.next += 4;
  }

  /** A quad beside a wall, from one distance and height to another. */
  private strip(
    side: number,
    width: number,
    from: readonly [distance: number, height: number],
    to: readonly [distance: number, height: number],
    region: Region,
  ): void {
    const { out, along } = SIDES[side]!;
    const at = (sideways: number, [distance, height]: readonly [number, number]): Point => [
      out[0] * distance + along[0] * sideways,
      height,
      out[1] * distance + along[1] * sideways,
    ];
    const half = width / 2;
    this.quad(at(-half, from), at(half, from), at(half, to), at(-half, to), region);
  }

  private walls(rim: number): void {
    const { bands, size } = this;
    const step = rim / bands;
    // What a band loses in height it gains outwards.
    const bulge = Math.sqrt(Math.max(0, (size.y / bands) ** 2 - step ** 2));
    for (let side = 0; side < 4; side += 1) {
      const long = side < 2;
      const [width, distance] = long ? [size.x, size.z / 2] : [size.z, size.x / 2];
      const [left, bottom, right, top] = long ? PRINTED : PLAIN;
      const rise = (top - bottom) / bands;
      const joint = (band: number) =>
        [distance + (band % 2 === 1 ? bulge * 0.6 : 0), step * band] as const;
      for (let band = 0; band < bands; band += 1) {
        const region = [left, bottom + rise * band, right, bottom + rise * (band + 1)] as const;
        this.strip(side, width, joint(band), joint(band + 1), region);
      }
    }
  }

  /** Nothing is written when it is as it was. */
  pose(next: CartonPose): void {
    const { shown } = this;
    const same =
      shown?.fold === next.fold && shown.flaps.every((flap, side) => flap === next.flaps[side]);
    if (same) return;
    this.shown = next;
    this.next = 0;
    const { x, z } = this.size;
    const rim = this.rim(next.fold);
    this.walls(rim);
    next.flaps.forEach((turn, side) => {
      const { width, distance, reach, rise } = this.flap(side, turn);
      this.strip(side, width, [distance, rim], [distance + reach, rim + rise], PLAIN);
      if (side > 1) return;
      // Half of the tape stays on each long flap.
      const inwards = reach === 0 ? 0 : TAPE_WIDTH / 2 / (z / 2);
      const edge = [distance + reach, rim + rise + 0.002] as const;
      const inner = [distance + reach * (1 - inwards), rim + rise * (1 - inwards) + 0.002] as const;
      this.strip(side, width, inner, edge, TAPE);
    });
    this.quad(
      [-x / 2, 0.002, z / 2],
      [x / 2, 0.002, z / 2],
      [x / 2, 0.002, -z / 2],
      [-x / 2, 0.002, -z / 2],
      PLAIN,
    );
    this.position.needsUpdate = true;
    this.uv.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }

  dispose(): void {
    this.geometry.dispose();
  }
}
