import { HOUSE_BOUNDS, HOUSE_WINDOWS } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';
import { createColliders } from '../../cloth/clothColliders';
import { ClothSheet } from '../../cloth/clothSheet';
import { FABRICS } from '../../cloth/fabrics';
import { fadeOf } from '../locomotion';
import { curtainRod } from './facade';

/** TASK-096: the curtains of a window as cloth. Who passes by moves the air, and may brush them. */

const [COLUMNS, ROWS] = [13, 10];
/** Metres: where one curtain begins and ends, from the edge of the window outwards, and its folds. */
const DRAWN = { from: -0.1, to: 0.26, folds: 3, deep: 0.03 } as const;
const GAP_TO_FLOOR = 0.08;
/** How far the way of somebody moves the air, and the seconds in which half of it is still. */
const AIR = { reach: 1.3, share: 0.7, halfLife: 0.4 } as const;
/** Radius of who brushes them. */
const BODY_RADIUS = 0.26;
const STILL_SECONDS = 2.5;

type HouseWindow = (typeof HOUSE_WINDOWS)[number];

export class Curtain {
  private readonly sheet: ClothSheet;
  private readonly middle: Vec2;
  private readonly drift = { x: 0, z: 0 };
  private last: Vec2 | null = null;
  private stillFor = 0;

  /** `side` is -1 or 1: which end of the rod. */
  constructor(
    private readonly window: HouseWindow,
    private readonly side: number,
  ) {
    const rod = curtainRod(window);
    const width = DRAWN.to - DRAWN.from;
    const slope = (DRAWN.deep * 2 * DRAWN.folds * 2) / width;
    const colliders = createColliders(1, 1);
    // The wall behind it.
    colliders.boxes.set([HOUSE_BOUNDS.minX - 0.47, 1.5, window.z, 0.5, 1.5, 3, 0, 1]);
    colliders.boxCount = 1;
    this.middle = {
      x: rod.x,
      z: window.z + side * (window.width / 2 + (DRAWN.from + DRAWN.to) / 2),
    };
    this.sheet = new ClothSheet({
      width: width * Math.hypot(1, slope),
      length: rod.y - GAP_TO_FLOOR,
      columns: COLUMNS,
      rows: ROWS,
      fabric: FABRICS.cotton,
      stepSeconds: 1 / 60,
      colliders,
    });
    this.lay();
    for (let column = 0; column < COLUMNS; column += 1) {
      this.placeAt(column / (COLUMNS - 1), 0, point);
      this.sheet.hold(column, 0, point);
    }
    this.sheet.update(0);
  }

  get geometry(): THREE.BufferGeometry {
    return this.sheet.geometry;
  }

  /** `player` is who walks about. Returns whether there was anything to work out. */
  update(delta: number, player: Vec2): boolean {
    const { drift, middle } = this;
    const last = this.last ?? player;
    const way = { x: player.x - last.x, z: player.z - last.z };
    this.last = { x: player.x, z: player.z };
    const away = Math.hypot(player.x - middle.x, player.z - middle.z);
    const isPassing = away < AIR.reach && Math.hypot(way.x, way.z) > 1e-4;
    this.stillFor = isPassing ? 0 : this.stillFor + delta;
    if (this.stillFor > STILL_SECONDS) return false;
    const near = Math.max(0, 1 - away / AIR.reach) * AIR.share;
    const fade = fadeOf(AIR.halfLife, delta);
    for (const axis of ['x', 'z'] as const) {
      const step = isPassing ? THREE.MathUtils.clamp(way[axis], -0.2, 0.2) : 0;
      drift[axis] = drift[axis] * fade + step * near;
    }
    const { capsules } = this.sheet.colliders;
    capsules.set([player.x, 0.2, player.z, BODY_RADIUS, player.x, 1.4, player.z, BODY_RADIUS]);
    this.lay();
    this.sheet.update(delta);
    return true;
  }

  dispose(): void {
    this.sheet.dispose();
  }

  /** At `u` along the rod and `v` down, in folds that do not depend on the side. */
  private placeAt(u: number, v: number, out: THREE.Vector3): THREE.Vector3 {
    const rod = curtainRod(this.window);
    const along = this.side > 0 ? 1 - u : u;
    const outwards = DRAWN.from + (DRAWN.to - DRAWN.from) * along;
    return out.set(
      rod.x + Math.sin(u * DRAWN.folds * Math.PI * 2) * DRAWN.deep,
      rod.y - v * (rod.y - GAP_TO_FLOOR),
      this.window.z + this.side * (this.window.width / 2 + outwards),
    );
  }

  /** The air is where the curtain hangs, and drifts with who passes. */
  private lay(): void {
    const { drift } = this;
    this.sheet.lay((u, v, out) => {
      this.placeAt(u, v, out);
      out.x += drift.x;
      out.z += drift.z;
    });
  }
}

export function createCurtains(): Curtain[] {
  return HOUSE_WINDOWS.filter(({ curtains }) => curtains).flatMap((window) =>
    [-1, 1].map((side) => new Curtain(window, side)),
  );
}

const point = new THREE.Vector3();
