import {
  SEATING_DEFINITIONS,
  getFurniture,
  pieceCentre,
  restingHeight,
  type FurnitureDefinition,
} from '@the-simsis/game-config';
import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { buildFixtureGeometry } from '../mall/fixtureGeometry';
import { buildSeatingGeometry } from '../mall/furnitureGeometry';
import { PartBuilder, disposeSlots, type MallSlot, type SlotGeometries } from '../mall/geometryKit';

/** A material of the home: a slot, or a slot in the colour of a piece, as `fabric#6b7d8c`. */
export type HomeSlot = MallSlot | `${MallSlot}#${string}`;
export type HomeGeometries = Partial<Record<HomeSlot, THREE.BufferGeometry>>;

/** The material a slot of a piece has: some are sold in several colours. */
export function slotFor(piece: FurnitureDefinition, slot: MallSlot): HomeSlot {
  if (piece.tint && slot === 'fabric') return `fabric${piece.tint as `#${string}`}`;
  return piece.finish === 'steel' && slot === 'ceramic' ? 'steel' : slot;
}

/** The geometry of each product, built once per detail level. The owner calls `dispose`. */
export class PieceLibrary {
  private readonly built = new Map<string, SlotGeometries>();

  constructor(private readonly detail: DetailLevel) {}

  private slots(piece: FurnitureDefinition): SlotGeometries {
    let slots = this.built.get(piece.sku);
    if (!slots) {
      slots =
        'seating' in piece.model
          ? buildSeatingGeometry(piece.model.seating, this.detail)
          : buildFixtureGeometry(
              {
                id: piece.sku,
                kind: piece.model.fixture,
                halfX: piece.model.halfX,
                halfZ: piece.model.halfZ,
              },
              this.detail,
            );
      this.built.set(piece.sku, slots);
    }
    return slots;
  }

  /**
   * The placed pieces in one geometry per material: a whole home costs a handful of draw calls. What is
   * `parked` stands on the floor, waiting for its table (TASK-084).
   */
  merge(
    items: readonly HomeItem[],
    all: readonly HomeItem[] = items,
    parked?: ReadonlyMap<string, Vec2>,
  ): HomeGeometries {
    const builder = new PartBuilder<HomeSlot>(this.detail);
    for (const item of items) {
      const piece = getFurniture(item.sku);
      if (!piece || !item.at) continue;
      const centre = pieceCentre(piece, item.at);
      const spot = parked?.get(item.id);
      const { x, z } = spot ?? centre;
      const y = spot ? 0 : restingHeight(item, all);
      builder.group({ x, y, z, ry: centre.rotation }, () => this.addTo(builder, piece));
    }
    return builder.build();
  }

  /** One product around its own origin. */
  single(piece: FurnitureDefinition): HomeGeometries {
    const builder = new PartBuilder<HomeSlot>(this.detail);
    this.addTo(builder, piece);
    return builder.build();
  }

  private addTo(builder: PartBuilder<HomeSlot>, piece: FurnitureDefinition): void {
    for (const [slot, geometry] of Object.entries(this.slots(piece))) {
      builder.add(slotFor(piece, slot as MallSlot), geometry.clone());
    }
  }

  dispose(): void {
    for (const slots of this.built.values()) disposeSlots(slots);
    this.built.clear();
  }
}

export function disposeHomeGeometries(geometries: HomeGeometries): void {
  for (const geometry of Object.values(geometries)) geometry?.dispose();
}

/** Lowest point of a hanging piece above the floor. */
const WALL_PIECE_BOTTOM = 1.45;

/** The box a placed piece fills, in metres: what the pointer hits and the editor outlines. */
export function pieceBox(item: HomeItem, all: readonly HomeItem[]): THREE.Box3 | null {
  const piece = getFurniture(item.sku);
  if (!piece || !item.at) return null;
  const { x, z } = pieceCentre(piece, item.at);
  const half =
    'fixture' in piece.model
      ? { x: piece.model.halfX, z: piece.model.halfZ }
      : {
          x: SEATING_DEFINITIONS[piece.model.seating].halfWidth,
          z: SEATING_DEFINITIONS[piece.model.seating].halfDepth,
        };
  if (item.at.rotation % 2 === 1) [half.x, half.z] = [half.z, half.x];
  const base = restingHeight(item, all);
  return new THREE.Box3(
    new THREE.Vector3(x - half.x, piece.layer === 'wall' ? WALL_PIECE_BOTTOM : base, z - half.z),
    new THREE.Vector3(x + half.x, base + piece.height, z + half.z),
  );
}

/** The piece a ray from the camera meets first. `at` takes the point where it meets it. */
export function pieceUnderRay(
  ray: THREE.Ray,
  items: readonly HomeItem[],
  at?: THREE.Vector3,
): HomeItem | null {
  const hit = new THREE.Vector3();
  let nearest: HomeItem | null = null;
  let nearestDistance = Infinity;
  for (const item of items) {
    const box = pieceBox(item, items);
    if (!box || !ray.intersectBox(box, hit)) continue;
    const distance = hit.distanceTo(ray.origin);
    if (distance < nearestDistance) {
      nearest = item;
      nearestDistance = distance;
      at?.copy(hit);
    }
  }
  return nearest;
}
