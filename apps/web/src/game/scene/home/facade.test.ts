import { HOUSE_WINDOWS, TERRACE_DOORWAY } from '@the-simsis/game-config';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { homeCarry } from '../../../home/homeEditor';
import { KERB_HEIGHT, buildFacade, buildTerraceLeaves, stopAtFacade } from './facade';
import { facadeIsDown } from './facadeView';

vi.mock('../../../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));

const DOOR_Z = (TERRACE_DOORWAY.min + TERRACE_DOORWAY.max) / 2;

describe('the wall of the terrace', () => {
  /** The ray of the camera through a point. */
  const through = (x: number, y: number, z: number) => {
    const direction = new THREE.Vector3(-23, -27, -23).normalize();
    return new THREE.Ray(new THREE.Vector3(x, y, z).addScaledVector(direction, -30), direction);
  };

  it('stops the pointer, but not over it nor through its openings', () => {
    const stop = stopAtFacade(through(-5, 1.2, 2.5))!;
    expect(stop.x).toBeGreaterThan(-4.5);
    expect(stop.z).toBeCloseTo(2.5);
    expect(stopAtFacade(through(-5, 1.2, DOOR_Z))).toBeNull();
    for (const { z, centreY } of HOUSE_WINDOWS) {
      expect(stopAtFacade(through(-5, centreY, z))).toBeNull();
    }
    expect(stopAtFacade(through(-5, 2.9, 2.5))).toBeNull();
    // The floor in front of it.
    expect(stopAtFacade(through(-3, 0, 2))).toBeNull();
  });

  it('leaves only a kerb when it goes', () => {
    const plaster = buildFacade('low').plaster!;
    plaster.computeBoundingBox();
    expect(plaster.boundingBox!.min.y).toBeCloseTo(KERB_HEIGHT);
  });

  it('has a door that opens into the flat, each leaf from its side', () => {
    const [north, south] = buildTerraceLeaves('low');
    expect(north!.z).toBeLessThan(south!.z);
    for (const { geometries, openAngle, z } of [north!, south!]) {
      const glass = geometries.glass!.clone().rotateY(openAngle).translate(0, 0, z);
      glass.computeBoundingBox();
      const { min, max } = glass.boundingBox!;
      expect(max.x).toBeGreaterThan(0.35);
      expect(min.x).toBeGreaterThan(-0.05);
    }
  });
});

describe('when the wall comes down', () => {
  afterEach(() => {
    homeCarry.pieces = [];
  });

  it('goes by where the player is, without going up and down at the door', () => {
    expect(facadeIsDown({ x: 0, z: 0 }, null, false)).toBe(false);
    expect(facadeIsDown({ x: -6, z: 2 }, null, false)).toBe(true);
    expect(facadeIsDown({ x: -4.7, z: DOOR_Z }, null, false)).toBe(true);
    expect(facadeIsDown({ x: -4.4, z: DOOR_Z }, null, false)).toBe(false);
    expect(facadeIsDown({ x: -4.4, z: DOOR_Z }, null, true)).toBe(true);
    // Beside the wall, away from the door.
    expect(facadeIsDown({ x: -4.7, z: 2 }, null, true)).toBe(false);
  });

  it('is down to move furniture, and up for what hangs and for the works', () => {
    const player = { x: 0, z: 0 };
    const at = { x: 0, z: 20, rotation: 1 };
    expect(facadeIsDown(player, { mode: 'furniture' }, false)).toBe(true);
    expect(facadeIsDown(player, { mode: 'works' }, true)).toBe(false);
    homeCarry.pieces = [{ id: 'new', sku: 'wall-shelf', at, paidCoins: 1 }];
    expect(facadeIsDown(player, { mode: 'furniture' }, true)).toBe(false);
    homeCarry.pieces = [{ id: 'new', sku: 'plant', at, paidCoins: 1 }];
    expect(facadeIsDown(player, { mode: 'furniture' }, false)).toBe(true);
  });
});
