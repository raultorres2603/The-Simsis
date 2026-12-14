import type { Vec2 } from '@the-simsis/game-types';
import type { RectCollider } from '../world';

/**
 * Non-seating furniture and architecture of a map. Like seating, fixtures are data first: the
 * colliders and the rendered scene are both derived from this list.
 */
export const FIXTURE_KINDS = [
  'cafeTable',
  'coffeeTable',
  'planter',
  'gardenBed',
  'atriumVoid',
  'displayUnit',
  'escalator',
  'cafeCounter',
  'rug',
] as const;
export type FixtureKind = (typeof FIXTURE_KINDS)[number];

export interface WorldFixture {
  readonly id: string;
  readonly kind: FixtureKind;
  readonly position: Vec2;
  readonly halfX: number;
  readonly halfZ: number;
  /** False for floor dressing such as rugs: drawn, but never blocks walking. */
  readonly solid: boolean;
}

export function fixture(
  id: string,
  kind: FixtureKind,
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  solid = kind !== 'rug',
): WorldFixture {
  return { id, kind, position: { x, z }, halfX, halfZ, solid };
}

export function fixtureCollider(item: WorldFixture): RectCollider {
  return {
    minX: item.position.x - item.halfX,
    maxX: item.position.x + item.halfX,
    minZ: item.position.z - item.halfZ,
    maxZ: item.position.z + item.halfZ,
    label: item.id,
  };
}
