import {
  cellsToWorld,
  footprint,
  getFurniture,
  homePlan,
  parkedTops,
  pieceCentre,
  wayToPiece,
  type HomeDesign,
} from '@the-simsis/game-config';
import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { getActiveNavGrid, getActiveWorld } from '../../../world/activeWorld';
import { Carton } from '../delivery/carton';
import type { HomeKit } from '../HomeFurniture';
import { AssemblyStage } from './AssemblyStage';
import { isUnbuilt } from './boxes';
import type { FloorRect } from './partsLayout';

interface StagesOptions {
  readonly kit: HomeKit;
  readonly cardboard: THREE.Material;
  readonly detail: DetailLevel;
}

/** Half the side of what waits on the floor for its table. */
const PARKED_HALF = 0.2;

/**
 * Every box of the flat (TASK-084). A closed one is only cardboard; the parts are made when somebody opens
 * it. Whoever builds, a worker or the player, borrows the stage of the piece: there is one for each, so
 * nothing moves when somebody else goes on. The owner calls `dispose`.
 */
export class AssemblyStages {
  readonly group = new THREE.Group();
  private readonly stages = new Map<string, AssemblyStage>();
  private readonly closed = new Map<string, { carton: Carton; mesh: THREE.Mesh }>();
  private readonly borrowed = new Set<string>();
  private waiting: ReadonlySet<string> = new Set();

  constructor(
    private readonly options: StagesOptions,
    private home: HomeDesign,
  ) {}

  /** The boxes that are at home and nobody works on, as they are. The rest is taken away. */
  show(home: HomeDesign, boxes: readonly HomeItem[]): void {
    this.home = home;
    const waiting = new Set(boxes.map((item) => item.id));
    this.waiting = waiting;
    for (const id of this.stages.keys()) {
      if (!waiting.has(id) && !this.borrowed.has(id)) this.removeStage(id);
    }
    for (const id of this.closed.keys()) if (!waiting.has(id)) this.removeClosed(id);
    for (const item of boxes) {
      if (this.borrowed.has(item.id)) continue;
      const done = item.assembly?.done ?? 0;
      if (done > 0) this.stageOf(item).rest(done);
      else {
        this.removeStage(item.id);
        this.addClosed(item);
      }
    }
  }

  /** The stage of a piece for who puts it together, until they give it back. Null without a place. */
  borrow(item: HomeItem): AssemblyStage | null {
    if (!item.at || !getFurniture(item.sku)?.assembly) return null;
    this.borrowed.add(item.id);
    const stage = this.stageOf(item);
    this.removeClosed(item.id);
    return stage;
  }

  /** `show` decides what is seen of it next. */
  giveBack(id: string): void {
    this.borrowed.delete(id);
    if (!this.waiting.has(id)) this.removeStage(id);
  }

  private stageOf(item: HomeItem): AssemblyStage {
    const known = this.stages.get(item.id);
    if (known) return known;
    const piece = getFurniture(item.sku)!;
    const { home } = this;
    const { geometry, entries } = getActiveWorld();
    const place = cellsToWorld(footprint(piece, item.at!));
    const way = wayToPiece(home, item.id, entries[0]!.position);
    const stage = new AssemblyStage({
      ...this.options,
      piece,
      place,
      centre: pieceCentre(piece, item.at!),
      stand: way?.goal ?? { x: place.maxX + 0.35, z: (place.minZ + place.maxZ) / 2 },
      grid: getActiveNavGrid(),
      floor: {
        bounds: geometry.bounds,
        taken: [...geometry.colliders, ...this.onTheFloor()],
        walls: homePlan(home.structure).walls,
      },
    });
    this.stages.set(item.id, stage);
    this.group.add(stage.group);
    return stage;
  }

  /** What the other boxes have on the floor, and what waits for its table. */
  private onTheFloor(): FloorRect[] {
    const aroundPoint = ({ x, z }: Vec2): FloorRect => ({
      minX: x - PARKED_HALF,
      maxX: x + PARKED_HALF,
      minZ: z - PARKED_HALF,
      maxZ: z + PARKED_HALF,
    });
    return [
      ...[...this.stages.values()].flatMap((stage) => stage.rects),
      ...[...parkedTops(this.home, (item) => isUnbuilt(item)).values()].map(aroundPoint),
    ];
  }

  private addClosed(item: HomeItem): void {
    const piece = getFurniture(item.sku);
    if (this.closed.has(item.id) || !piece?.assembly || !item.at) return;
    const { cardboard, detail } = this.options;
    const carton = new Carton(new THREE.Vector3(...piece.assembly.box));
    const mesh = new THREE.Mesh(carton.geometry, cardboard);
    mesh.castShadow = true;
    // The hard shadows of Low draw stripes on something this thin.
    mesh.receiveShadow = detail !== 'low';
    const { x, z, rotation } = pieceCentre(piece, item.at);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotation;
    this.closed.set(item.id, { carton, mesh });
    this.group.add(mesh);
  }

  private removeClosed(id: string): void {
    const box = this.closed.get(id);
    if (!box) return;
    box.mesh.removeFromParent();
    box.carton.dispose();
    this.closed.delete(id);
  }

  private removeStage(id: string): void {
    const stage = this.stages.get(id);
    if (!stage) return;
    stage.group.removeFromParent();
    stage.dispose();
    this.stages.delete(id);
  }

  dispose(): void {
    for (const id of [...this.stages.keys()]) this.removeStage(id);
    for (const id of [...this.closed.keys()]) this.removeClosed(id);
    this.borrowed.clear();
  }
}
