import { getFurniture, pieceCentre, type FurnitureDefinition } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { drawFixture } from '../../mall/fixtureGeometry';
import {
  PartBuilder,
  disposeSlots,
  type LeafMotion,
  type SlotGeometries,
} from '../../mall/geometryKit';
import { NO_SHADOW } from '../../mall/MallFurnishing';
import type { HomePalette } from '../HomeFurniture';
import { slotFor } from '../homeGeometry';
import type { MallSlot } from '../../mall/geometryKit';

/**
 * A piece of furniture that opens (TASK-087). It is drawn by the same code as the closed one, which is part of
 * the merged home: this takes its place while somebody uses it.
 */

/** Draws the inside, and keeps what moves apart. */
class ArticulatedBuilder extends PartBuilder {
  readonly leaves = new Map<string, { motion: LeafMotion; builder: PartBuilder }>();
  /** Where parts go now: a leaf, or null for the body. */
  private target: PartBuilder | null = null;

  constructor(private readonly level_: DetailLevel) {
    super(level_);
  }

  override add(...args: Parameters<PartBuilder['add']>): this {
    if (this.target) this.target.add(...args);
    else super.add(...args);
    return this;
  }

  override inside(draw: () => void): this {
    draw();
    return this;
  }

  override hollow(_solid: () => void, open: () => void): this {
    open();
    return this;
  }

  override leaf(motion: LeafMotion, draw: () => void): this {
    let leaf = this.leaves.get(motion.id);
    if (!leaf) {
      leaf = { motion, builder: new PartBuilder(this.level_) };
      this.leaves.set(motion.id, leaf);
    }
    const outer = this.target;
    this.target = leaf.builder;
    try {
      draw();
    } finally {
      this.target = outer;
    }
    return this;
  }
}

interface Leaf {
  readonly motion: LeafMotion;
  readonly pivot: THREE.Group;
  /** Closed, from its hinge. */
  readonly handle: THREE.Vector3;
}

/** The piece in its place in the home. The owner calls `dispose`. */
export class ArticulatedPiece {
  readonly group = new THREE.Group();
  /** From the frame of the piece to the world: +z is its front. */
  readonly frame = new THREE.Matrix4();
  readonly rotation: number;
  private readonly leaves = new Map<string, Leaf>();
  private readonly geometries: SlotGeometries[] = [];

  constructor(
    readonly item: HomeItem,
    private readonly palette: HomePalette,
    detail: DetailLevel,
  ) {
    const piece = getFurniture(item.sku)!;
    const { x, z, rotation } = pieceCentre(piece, item.at!);
    this.rotation = rotation;
    this.group.position.set(x, 0, z);
    this.group.rotation.y = rotation;
    this.group.updateMatrix();
    this.frame.copy(this.group.matrix);
    if (!('fixture' in piece.model) || piece.model.fixture === 'escalator') return;
    const { fixture: kind, halfX, halfZ } = piece.model;
    const builder = new ArticulatedBuilder(detail);
    drawFixture(builder, { id: piece.sku, kind, halfX, halfZ });
    this.addMeshes(this.group, builder.build(), piece);
    for (const { motion, builder: part } of builder.leaves.values()) {
      const pivot = new THREE.Group();
      const hinge = new THREE.Vector3(...motion.hinge);
      pivot.position.copy(hinge);
      const geometries = part.build();
      for (const geometry of Object.values(geometries)) {
        geometry?.translate(-hinge.x, -hinge.y, -hinge.z);
      }
      this.addMeshes(pivot, geometries, piece);
      this.group.add(pivot);
      const handle = new THREE.Vector3(...motion.handle).sub(hinge);
      this.leaves.set(motion.id, { motion, pivot, handle });
    }
  }

  private addMeshes(
    parent: THREE.Object3D,
    geometries: SlotGeometries,
    piece: FurnitureDefinition,
  ): void {
    this.geometries.push(geometries);
    for (const [slot, geometry] of Object.entries(geometries)) {
      const mesh = new THREE.Mesh(geometry, this.palette.get(slotFor(piece, slot as MallSlot)));
      mesh.castShadow = !NO_SHADOW.has(slot as MallSlot);
      mesh.receiveShadow = slot !== 'glass' && slot !== 'light';
      parent.add(mesh);
    }
  }

  /** Opens a door, or takes something out, from 0 to 1. */
  open(id: string, amount: number): void {
    const leaf = this.leaves.get(id);
    if (!leaf) return;
    const { motion, hinge } = leaf.motion;
    if ('slide' in motion) leaf.pivot.position.z = hinge[2] + motion.slide * amount;
    else leaf.pivot.rotation[motion.axis] = motion.angle * amount;
  }

  /** Every door at once. */
  openAll(amount: number): void {
    for (const id of this.leaves.keys()) this.open(id, amount);
  }

  /** Where the handle of a door is now, in the world. */
  handle(id: string, out: THREE.Vector3): THREE.Vector3 {
    const leaf = this.leaves.get(id);
    if (!leaf) return out.set(0, 1, 0.3).applyMatrix4(this.frame);
    leaf.pivot.updateMatrix();
    return out.copy(leaf.handle).applyMatrix4(leaf.pivot.matrix).applyMatrix4(this.frame);
  }

  /** The object that moves with a door, to put something on it. */
  leafObject(id: string): THREE.Object3D | undefined {
    return this.leaves.get(id)?.pivot;
  }

  /** A point of the piece, in the world. */
  point(x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(x, y, z).applyMatrix4(this.frame);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const geometries of this.geometries) disposeSlots(geometries);
  }
}
