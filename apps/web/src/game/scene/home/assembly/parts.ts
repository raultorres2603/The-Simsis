import type { FurnitureDefinition } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { drawFixture } from '../../mall/fixtureGeometry';
import { drawSeating } from '../../mall/furnitureGeometry';
import {
  PartBuilder,
  boundsOf,
  disposeSlots,
  type AssemblyStep,
  type SlotGeometries,
} from '../../mall/geometryKit';

/**
 * The parts of a piece of furniture (TASK-084). They come from the same drawing as the finished piece, so
 * together they are that piece: `builder.step()` says where the part of each step begins.
 */

/** What one step puts in its place, around its own middle. */
export interface FurniturePart {
  readonly geometries: SlotGeometries;
  /** Its middle in the frame of the finished piece. */
  readonly centre: THREE.Vector3;
  readonly size: THREE.Vector3;
}

export interface FurnitureStep {
  readonly how: AssemblyStep;
  /** Null when the step is turning over what is done so far. */
  readonly part: FurniturePart | null;
}

/** Collects what is drawn between a step and the next one. */
class StepBuilder extends PartBuilder {
  private readonly drawn: { how: AssemblyStep; geometries: SlotGeometries }[] = [];
  private current: AssemblyStep | null = null;

  override step(how: AssemblyStep = {}): this {
    this.close();
    this.current = how;
    return this;
  }

  override inside(draw: () => void): this {
    draw();
    return this;
  }

  override dressing(): this {
    return this;
  }

  private close(): void {
    const geometries = this.build();
    if (this.current) this.drawn.push({ how: this.current, geometries });
    else disposeSlots(geometries);
    this.current = null;
  }

  finish(): FurnitureStep[] {
    this.close();
    return this.drawn.map(({ how, geometries }) => ({
      how,
      part: how.turnsOver ? null : aroundItsMiddle(geometries),
    }));
  }
}

function aroundItsMiddle(geometries: SlotGeometries): FurniturePart {
  const bounds = boundsOf(geometries);
  const centre = bounds.getCenter(new THREE.Vector3());
  for (const geometry of Object.values(geometries)) {
    geometry?.translate(-centre.x, -centre.y, -centre.z);
  }
  return { geometries, centre, size: bounds.getSize(new THREE.Vector3()) };
}

/** The steps of a piece, in order. The owner disposes the geometries of the parts. */
export function furnitureSteps(piece: FurnitureDefinition, detail: DetailLevel): FurnitureStep[] {
  const builder = new StepBuilder(detail);
  const { model } = piece;
  if ('seating' in model) drawSeating(builder, model.seating);
  else {
    const { fixture: kind, halfX, halfZ } = model;
    if (kind !== 'escalator') drawFixture(builder, { id: piece.sku, kind, halfX, halfZ });
  }
  return builder.finish();
}

export function disposeSteps(steps: readonly FurnitureStep[]): void {
  for (const { part } of steps) if (part) disposeSlots(part.geometries);
}
