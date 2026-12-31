import { SEATING_DEFINITIONS } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import type { BeddingSlot } from './blanketMesh';
import type { BedKind } from './blanketShape';

/** The pillows of a bed, that give way to a head (TASK-098). In the frame of the bed. */

interface PillowPlace {
  readonly x: number;
  readonly z: number;
  /** Half sizes. */
  readonly along: number;
  readonly across: number;
  readonly thick: number;
}

/** Cells of a pillow with a head on it. One that nobody presses needs half, but not fewer than Low. */
export const PILLOW_CELLS: Readonly<Record<DetailLevel, number>> = {
  low: 10,
  medium: 16,
  high: 22,
  ultra: 28,
};
/** A skull with its hair, and how far around it the pillow is pulled down. */
const SKULL = 0.104;
const SLOPE = 1.1;
/** What is left of a pillow under the heaviest head. */
const LEAST = 0.02;

export const PILLOW_SLOT: Readonly<Record<BedKind, BeddingSlot>> = {
  bed: 'cloth1',
  doubleBed: 'ceramic',
};

/** In the order they are laid when the bed is put together: the last is the one by who sleeps. */
export function pillowsOf(kind: BedKind): readonly PillowPlace[] {
  const { halfWidth, halfDepth } = SEATING_DEFINITIONS[kind];
  if (kind === 'bed') {
    return [{ x: -halfWidth + 0.3, z: 0, along: 0.2, across: halfDepth - 0.1, thick: 0.115 }];
  }
  const across = halfDepth / 2 - 0.045;
  return [-1, 1].map((side) => ({
    x: -halfWidth + 0.31,
    z: (side * halfDepth) / 2,
    along: 0.21,
    across,
    thick: 0.13,
  }));
}

/** Two faces that meet in a seam. */
export class Pillow {
  readonly geometry = new THREE.BufferGeometry();
  private readonly full: Float32Array;
  private readonly places: THREE.BufferAttribute;
  private readonly surface: number;

  constructor(kind: BedKind, place: PillowPlace, cells: number) {
    const side = cells + 1;
    const count = side * side;
    this.surface = SEATING_DEFINITIONS[kind].surfaceHeight;
    this.full = new Float32Array(count * 6);
    const uvs = new Float32Array(count * 4);
    const index: number[] = [];
    for (let i = 0; i < count; i += 1) {
      // Closer together near the seam, where it curves.
      const [u, v] = [i % side, Math.floor(i / side)].map((k) => -Math.cos((Math.PI * k) / cells));
      const plump = ((1 - Math.abs(u!) ** 4) * (1 - Math.abs(v!) ** 6)) ** 0.45;
      // The seam goes in between the corners.
      const x = place.x + u! * place.along * (1 - 0.05 * (1 - v! * v!));
      const z = place.z + v! * place.across * (1 - 0.03 * (1 - u! * u!));
      const middle = this.surface + place.thick * 0.42;
      this.full.set([x, middle + plump * place.thick * 0.58, z], i * 3);
      this.full.set([x, middle - plump * place.thick * 0.41, z], (count + i) * 3);
      uvs.set([u! / 2 + 0.5, v! / 2 + 0.5], i * 2);
      uvs.set([u! / 2 + 0.5, v! / 2 + 0.5], (count + i) * 2);
    }
    for (let row = 0; row < cells; row += 1) {
      for (let column = 0; column < cells; column += 1) {
        const a = row * side + column;
        const c = a + side;
        index.push(a, c, a + 1, a + 1, c, c + 1);
        index.push(count + a, count + a + 1, count + c, count + a + 1, count + c + 1, count + c);
      }
    }
    this.places = new THREE.BufferAttribute(this.full.slice(), 3);
    this.geometry.setAttribute('position', this.places);
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(index);
    this.geometry.computeVertexNormals();
  }

  /** Under a head, or as it is without one. */
  press(skull: THREE.Vector3 | null): void {
    const places = this.places.array as Float32Array;
    for (let at = 0; at < this.full.length; at += 3) {
      const [x, y, z] = [this.full[at]!, this.full[at + 1]!, this.full[at + 2]!];
      places[at + 1] = skull ? Math.min(y, this.under(skull, x, z, y)) : y;
    }
    this.places.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  private under(skull: THREE.Vector3, x: number, z: number, y: number): number {
    const away = Math.hypot(x - skull.x, z - skull.z);
    const low =
      away < SKULL * 0.8
        ? skull.y - Math.sqrt(SKULL * SKULL - away * away)
        : skull.y - SKULL * 0.6 + (away - SKULL * 0.8) * SLOPE;
    const floor = this.surface + LEAST * (y > this.surface + LEAST ? 1 : 0);
    return Math.max(Math.min(y, floor), low);
  }
}

/** The pillows of a bed that nobody uses. */
export function madePillows(kind: BedKind, detail: DetailLevel): THREE.BufferGeometry[] {
  const cells = Math.max(PILLOW_CELLS.low, PILLOW_CELLS[detail] / 2);
  return pillowsOf(kind).map((place) => new Pillow(kind, place, cells).geometry);
}
