import * as THREE from 'three';
import { SEATING_DEFINITIONS } from '@the-simsis/game-config';
import type { DetailLevel } from '../../settings/GraphicsConfig';

/**
 * The shape a blanket takes over a bed and over who is in it (TASK-098), in the frame of the bed: x to the foot,
 * y up and z to the side they get in by. It is opened to the far side, in folds, and pulled back over the body.
 *
 * It lies on a height field, the highest thing under each point with a slope that cloth can have, so it goes
 * through nothing. Along each column the cloth keeps its length: what is not laid yet waits in the folds.
 */

export type BedKind = 'bed' | 'doubleBed';

export interface BlanketSize {
  /** Along the bed, from the shoulders to the feet. */
  readonly head: number;
  readonly foot: number;
  /** Half of the bed across, and how much hangs at each side when nobody is under it. */
  readonly half: number;
  readonly hang: number;
  readonly surface: number;
  readonly columns: number;
  readonly rows: number;
}

const GRID: Readonly<Record<DetailLevel, readonly [columns: number, rows: number]>> = {
  low: [22, 24],
  medium: [22, 32],
  high: [28, 40],
  ultra: [32, 44],
};
/** Over the edge of the mattress and the sides of the bed. */
const OVER_EDGE = 0.014;
const HANG = 0.2;
/** Thickness of the cloth. What is written is its lower face. */
export const BLANKET_THICK = 0.018;
/**
 * Metres up for each metre across: steeper than this, cloth hangs away from what it covers. It also bridges what is
 * between the legs, so a body under it is not wrapped.
 */
const STEEPEST = 1;
/** Cloth has no edges: its ridges are rounded as many times, and by no more metres than this. */
const ROUNDED = { times: 3, most: 0.02 } as const;
/** Metres down for each metre at the foot of the bed, where the blanket is tucked in and lies on the mattress. */
const TUCKED = 4.5;
const LAYERS = 4;
/** Samples of the height field across the bed. */
const ACROSS = 48;

export const isBedKind = (kind: string): kind is BedKind => kind === 'bed' || kind === 'doubleBed';

export function blanketSize(kind: BedKind, detail: DetailLevel): BlanketSize {
  const { halfDepth, surfaceHeight } = SEATING_DEFINITIONS[kind];
  const [columns, rows] = GRID[detail];
  return {
    head: -0.52,
    foot: 0.985,
    half: halfDepth + OVER_EDGE,
    hang: HANG,
    surface: surfaceHeight + 0.004,
    columns,
    rows,
  };
}

/** Metres of the bed, from the side they get in by, that are clear when the blanket is open. */
const CLEARED = 0.782;

/**
 * Across the bed, how far its loose edge is when it is open. In a double bed that is the middle, and the body has
 * the near pillow. In a single one every layer is as wide as the way to the edge: the folds are one tidy pile.
 */
export const openEdge = ({ half }: BlanketSize): number => half - CLEARED;

/** The loose edge of a blanket that covers the whole bed, hanging. */
export const closedEdge = ({ half, hang }: BlanketSize): number => half + hang;

export class BlanketShape {
  /** The lower face: `columns` points for each row, from the far edge to the loose one. */
  readonly places: Float32Array;
  /** 0 for what is in the folds and 1 for what is free to move. */
  readonly freedom: Float32Array;
  private readonly heights: Float32Array;
  /** The same field before it is rounded. */
  private readonly sharp: Float32Array;
  /** Metres of cloth from the far side of the bed to each sample. */
  private readonly along = new Float32Array(ACROSS);
  private readonly stepX: number;
  private readonly stepZ: number;

  constructor(readonly size: BlanketSize) {
    const { columns, rows, head, foot, half } = size;
    this.places = new Float32Array(columns * rows * 3);
    this.freedom = new Float32Array(columns * rows);
    this.heights = new Float32Array(columns * ACROSS);
    this.sharp = new Float32Array(columns * ACROSS);
    this.stepX = (foot - head) / (columns - 1);
    this.stepZ = (2 * half) / (ACROSS - 1);
  }

  /**
   * `volumes` are the capsules of the body, `ax ay az ra bx by bz rb`, or nothing. `edgeAt` says how far across
   * the loose edge is for each column, from the head at 0 to the foot at 1.
   */
  update(volumes: Float32Array | null, edgeAt: (column: number) => number): void {
    this.heights.fill(this.size.surface);
    if (volumes) for (let at = 0; at < volumes.length; at += 8) this.stamp(volumes, at);
    if (volumes) {
      this.soften();
      this.round();
      this.tuckIn();
    }
    const { columns } = this.size;
    for (let column = 0; column < columns; column += 1) {
      this.layColumn(column, edgeAt(column / (columns - 1)));
    }
  }

  /** Raises the field to the top of a capsule, taken as a row of balls. */
  private stamp(volumes: Float32Array, at: number): void {
    const { stepX, stepZ, heights } = this;
    const { head, half, columns } = this.size;
    const end = (from: number) => ({
      x: volumes[from]!,
      y: volumes[from + 1]!,
      z: volumes[from + 2]!,
      radius: volumes[from + 3]!,
    });
    const a = end(at);
    const b = end(at + 4);
    const balls = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.03) + 1);
    for (let ball = 0; ball < balls; ball += 1) {
      const t = ball / (balls - 1);
      const between = (from: number, to: number) => from + (to - from) * t;
      const x = between(a.x, b.x);
      const y = between(a.y, b.y);
      const z = between(a.z, b.z);
      const radius = between(a.radius, b.radius);
      const firstColumn = Math.max(0, Math.ceil((x - radius - head) / stepX));
      const lastColumn = Math.min(columns - 1, Math.floor((x + radius - head) / stepX));
      const firstZ = Math.max(0, Math.ceil((z - radius + half) / stepZ));
      const lastZ = Math.min(ACROSS - 1, Math.floor((z + radius + half) / stepZ));
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        const dx = head + column * stepX - x;
        for (let k = firstZ; k <= lastZ; k += 1) {
          const dz = -half + k * stepZ - z;
          const left = radius * radius - dx * dx - dz * dz;
          if (left <= 0) continue;
          const cell = column * ACROSS + k;
          heights[cell] = Math.max(heights[cell]!, y + Math.sqrt(left));
        }
      }
    }
  }

  /** Nothing steeper than cloth hangs, along the bed and across it. */
  private soften(): void {
    const { heights, stepX, stepZ } = this;
    const { columns } = this.size;
    const sweep = (count: number, jump: number, start: number, fall: number): void => {
      for (let i = 1; i < count; i += 1) {
        const here = start + i * jump;
        heights[here] = Math.max(heights[here]!, heights[here - jump]! - fall);
      }
      for (let i = count - 2; i >= 0; i -= 1) {
        const here = start + i * jump;
        heights[here] = Math.max(heights[here]!, heights[here + jump]! - fall);
      }
    };
    for (let k = 0; k < ACROSS; k += 1) sweep(columns, ACROSS, k, STEEPEST * stepX);
    for (let column = 0; column < columns; column += 1) {
      sweep(ACROSS, 1, column * ACROSS, STEEPEST * stepZ);
    }
  }

  private round(): void {
    const { heights, sharp } = this;
    sharp.set(heights);
    const last = heights.length - ACROSS;
    for (let time = 0; time < ROUNDED.times; time += 1) {
      for (let cell = ACROSS; cell < last; cell += 1) {
        const k = cell % ACROSS;
        if (k === 0 || k === ACROSS - 1) continue;
        const around =
          heights[cell - 1]! +
          heights[cell + 1]! +
          heights[cell - ACROSS]! +
          heights[cell + ACROSS]!;
        heights[cell] = Math.max(sharp[cell]! - ROUNDED.most, (heights[cell]! * 2 + around) / 6);
      }
    }
  }

  private tuckIn(): void {
    const { heights, stepX } = this;
    const { columns, surface } = this.size;
    for (let cell = 0; cell < heights.length; cell += 1) {
      const toFoot = (columns - 1 - Math.floor(cell / ACROSS)) * stepX;
      heights[cell] = Math.min(heights[cell]!, surface + TUCKED * toFoot);
    }
  }

  /** Height of the lower face at a point across a column. */
  private heightAt(column: number, z: number): number {
    const { half } = this.size;
    const k = Math.min(ACROSS - 1.001, Math.max(0, (z + half) / this.stepZ));
    const low = Math.floor(k);
    const cell = column * ACROSS + low;
    return this.heights[cell]! + (this.heights[cell + 1]! - this.heights[cell]!) * (k - low);
  }

  /** The height at a place, for the hands that hold the cloth. */
  topAt(x: number, z: number): number {
    const { head, columns } = this.size;
    const column = Math.min(columns - 1.001, Math.max(0, (x - head) / this.stepX));
    const [low, share] = [Math.floor(column), column % 1];
    const [before, after] = [this.heightAt(low, z), this.heightAt(low + 1, z)];
    return before + (after - before) * share + BLANKET_THICK;
  }

  private layColumn(column: number, edge: number): void {
    const { half, hang, rows, columns, head } = this.size;
    const { along, stepZ, heights, places, freedom } = this;
    along[0] = 0;
    for (let k = 1; k < ACROSS; k += 1) {
      const cell = column * ACROSS + k;
      along[k] = along[k - 1]! + Math.hypot(stepZ, heights[cell]! - heights[cell - 1]!);
    }
    const whole = along[ACROSS - 1]!;
    const length = 2 * half + 2 * hang;
    // A body takes cloth from both sides.
    const farHang = hang - Math.min(hang * 0.6, Math.max(0, whole - 2 * half) * 0.5);
    const laid = edge >= half ? whole + (edge - half) : this.lengthTo(edge);
    const fold = Math.max(0, (length - farHang - laid) / LAYERS);
    const thick = (BLANKET_THICK + 0.003) * Math.min(1, fold / 0.08);
    const x = head + column * this.stepX;
    for (let row = 0; row < rows; row += 1) {
      const s = (row / (rows - 1)) * length;
      const at = row * columns + column;
      const [y, z] = this.onColumn(column, s, { farHang, fold, thick, whole });
      places[at * 3] = x;
      places[at * 3 + 1] = y;
      places[at * 3 + 2] = z;
      freedom[at] = s < farHang + fold * LAYERS + 0.02 ? 0 : 1;
    }
  }

  /** Where the cloth is after `s` metres of a column, as height and across. */
  private onColumn(
    column: number,
    s: number,
    {
      farHang,
      fold,
      thick,
      whole,
    }: { farHang: number; fold: number; thick: number; whole: number },
  ): readonly [number, number] {
    const { half } = this.size;
    if (s < farHang) return [this.heightAt(column, -half) - (farHang - s), -half];
    const folded = s - farHang;
    if (folded < fold * LAYERS) {
      const layer = Math.floor(folded / fold);
      const gone = folded / fold - layer;
      const isBack = layer % 2 === 1;
      const z = -half + fold * (isBack ? 1 - gone : gone);
      // A layer that comes back has its lower face up.
      return [this.heightAt(column, z) + thick * (layer + (isBack ? 1 : 0)), z];
    }
    const d = folded - fold * LAYERS;
    if (d >= whole) return [this.heightAt(column, half) - (d - whole), half];
    const z = this.acrossAt(d);
    // Over the folds, and down from them.
    const over = 1 - THREE.MathUtils.smoothstep(z, -half + fold - 0.01, -half + fold + 0.07);
    return [this.heightAt(column, z) + thick * LAYERS * over, z];
  }

  private lengthTo(z: number): number {
    const k = Math.min(ACROSS - 1.001, Math.max(0, (z + this.size.half) / this.stepZ));
    const low = Math.floor(k);
    return this.along[low]! + (this.along[low + 1]! - this.along[low]!) * (k - low);
  }

  private acrossAt(length: number): number {
    const { along } = this;
    let k = 1;
    while (k < ACROSS - 1 && along[k]! < length) k += 1;
    const step = along[k]! - along[k - 1]!;
    return (
      -this.size.half + this.stepZ * (k - 1 + (step > 0 ? (length - along[k - 1]!) / step : 0))
    );
  }
}
