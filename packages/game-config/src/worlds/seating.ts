import type { ActionId, Vec2 } from '@the-simsis/game-types';
import { CHARACTER_SHIN_DEPTH, type RectCollider } from '../world';

/**
 * Soft seating, café chairs and garden benches of the shopping center.
 *
 * A spec is plain data (kind, position, facing). The interactable catalog, the colliders and
 * the rendered furniture are all derived from it, so what the player sees, what blocks walking
 * and what the room server accepts as a seat can never drift apart. Rotations are multiples of
 * a quarter turn so the axis-aligned collider matches the oriented footprint exactly.
 */
export const SEATING_KINDS = [
  'sofa',
  'softBench',
  'armchair',
  'chair',
  'gardenBench',
  // TASK-055: a single showroom bed. It advertises Sleep instead of Sit.
  'bed',
  // TASK-076: the same bed for two, sold in the home editor. One player sleeps in the middle.
  'doubleBed',
  // TASK-084: on wheels, for the desk of the home editor.
  'officeChair',
] as const;
export type SeatingKind = (typeof SEATING_KINDS)[number];

export interface SeatingKindDefinition {
  readonly halfWidth: number;
  readonly halfDepth: number;
  /** Local x offsets of the seats along the width. */
  readonly seatOffsets: readonly number[];
  /** World height of the seat surface. */
  readonly surfaceHeight: number;
  /** Click radius around the object origin. */
  readonly interactionRadius: number;
  /** Hip-joint clearance above the surface while occupied; defaults to the seated 0.06. */
  readonly hipClearance?: number;
}

/** The anchored action each kind advertises. Beds sleep; everything else sits. */
export const SEATING_ACTIONS: Readonly<Record<SeatingKind, ActionId>> = {
  sofa: 'sit',
  softBench: 'sit',
  armchair: 'sit',
  chair: 'sit',
  gardenBench: 'sit',
  bed: 'sleep',
  doubleBed: 'sleep',
  officeChair: 'sit',
};

/**
 * The seated body sits this far behind the front edge of every piece. Keeping it constant
 * means the scripted settle step (approach point to seat) is the same 0.34 as the plaza bench,
 * whatever the depth of the cushion.
 */
export const SEAT_FRONT_INSET = 0.25;

export const SEATING_DEFINITIONS: Readonly<Record<SeatingKind, SeatingKindDefinition>> = {
  sofa: {
    halfWidth: 1.1,
    halfDepth: 0.4,
    seatOffsets: [-0.7, 0, 0.7],
    surfaceHeight: 0.46,
    interactionRadius: 1.7,
  },
  softBench: {
    halfWidth: 1.0,
    halfDepth: 0.35,
    seatOffsets: [-0.5, 0.5],
    surfaceHeight: 0.46,
    interactionRadius: 1.5,
  },
  armchair: {
    halfWidth: 0.45,
    halfDepth: 0.4,
    seatOffsets: [0],
    surfaceHeight: 0.44,
    interactionRadius: 1.0,
  },
  chair: {
    halfWidth: 0.25,
    halfDepth: 0.25,
    seatOffsets: [0],
    surfaceHeight: 0.46,
    interactionRadius: 0.8,
  },
  gardenBench: {
    halfWidth: 1.0,
    halfDepth: 0.25,
    seatOffsets: [-0.4, 0, 0.4],
    surfaceHeight: 0.56,
    interactionRadius: 1.7,
  },
  // Long axis along local X with the headboard at -X. The single anchor is the hip point; the
  // lying body extends about 0.85 towards the pillow and 0.95 towards the foot.
  bed: {
    halfWidth: 1.05,
    halfDepth: 0.5,
    seatOffsets: [0.08],
    surfaceHeight: 0.52,
    interactionRadius: 1.6,
    hipClearance: 0.12,
  },
  doubleBed: {
    halfWidth: 1.05,
    halfDepth: 0.72,
    seatOffsets: [0.08],
    surfaceHeight: 0.52,
    interactionRadius: 1.6,
    hipClearance: 0.12,
  },
  officeChair: {
    halfWidth: 0.3,
    halfDepth: 0.3,
    seatOffsets: [0],
    surfaceHeight: 0.48,
    interactionRadius: 0.8,
  },
};

export interface SeatingSpec {
  readonly id: string;
  readonly kind: SeatingKind;
  readonly position: Vec2;
  /** Facing angle; the seat looks along (sin, cos). Quarter turns only. */
  readonly rotation: number;
}

/** Local z of the seated body: the front edge minus the constant inset. */
export function seatingSeatDepthOffset(kind: SeatingKind): number {
  return SEATING_DEFINITIONS[kind].halfDepth - SEAT_FRONT_INSET;
}

/** Distance from the seat point to the contact point in front of the piece. */
export function seatingApproachDistance(kind: SeatingKind): number {
  return SEATING_DEFINITIONS[kind].halfDepth - seatingSeatDepthOffset(kind) + CHARACTER_SHIN_DEPTH;
}

/** Axis-aligned footprint of a quarter-turn furniture piece, labelled with its id. */
export function seatingCollider(spec: SeatingSpec): RectCollider {
  const definition = SEATING_DEFINITIONS[spec.kind];
  const cos = Math.abs(Math.cos(spec.rotation));
  const sin = Math.abs(Math.sin(spec.rotation));
  const halfX = definition.halfWidth * cos + definition.halfDepth * sin;
  const halfZ = definition.halfWidth * sin + definition.halfDepth * cos;
  return {
    minX: spec.position.x - halfX,
    maxX: spec.position.x + halfX,
    minZ: spec.position.z - halfZ,
    maxZ: spec.position.z + halfZ,
    label: spec.id,
  };
}
