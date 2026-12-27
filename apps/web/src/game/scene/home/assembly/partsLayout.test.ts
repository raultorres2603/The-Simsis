import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { screwHoles } from './contacts';
import {
  layOutParts,
  lyingSize,
  lyingTurn,
  overlapArea,
  pileUp,
  type FloorRect,
  type LyingPart,
} from './partsLayout';

const size = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ROOM: FloorRect = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
const PLACE: FloorRect = { minX: -0.6, maxX: 0.6, minZ: -3, maxZ: -2.4 };
const WORK: FloorRect = { minX: -0.6, maxX: 0.6, minZ: -2.4, maxZ: -1.9 };
const STAND = { x: 0, z: -2 };

/** A base, two tall sides, two shelves and a knob, in the order they are needed. */
const PARTS: readonly LyingPart[] = [
  size(1.2, 0.1, 0.6),
  size(2, 0.02, 0.6),
  size(2, 0.02, 0.6),
  size(1.1, 0.02, 0.5),
  size(1.1, 0.02, 0.5),
  size(0.05, 0.03, 0.03),
].map((lying, index) => ({ index, size: lying }));

describe('a part on the floor', () => {
  it('lies on its widest face, along its longest side', () => {
    for (const box of [size(0.02, 2, 0.6), size(0.6, 0.02, 2), size(2, 0.6, 0.02)]) {
      const lying = lyingSize(box);
      expect(lying.toArray()).toEqual([2, 0.02, 0.6]);
      const turned = box.clone().applyQuaternion(lyingTurn(box));
      expect(turned.toArray().map((side) => Math.abs(side))).toEqual(
        lying.toArray().map((side) => expect.closeTo(side, 6)),
      );
      expect(lyingTurn(box).length()).toBeCloseTo(1);
    }
  });
});

describe('the piles', () => {
  it('have every part once, and on top the one that is needed first', () => {
    const piles = pileUp(PARTS);
    const all = piles.flatMap((pile) => pile.parts.map((part) => part.index));
    expect([...all].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    for (const { parts } of piles) {
      const up = [...parts].sort((a, b) => a.y - b.y).map((part) => part.index);
      expect(up).toEqual([...up].sort((a, b) => b - a));
    }
  });

  it('lie on free floor, apart from each other and out of the way', () => {
    const floor = { bounds: ROOM, taken: [PLACE, { minX: 1, maxX: 2, minZ: -3, maxZ: 0 }] };
    const piles = layOutParts(PARTS, STAND, WORK, floor);
    piles.forEach(({ rect }, index) => {
      expect(overlapArea(rect, ROOM)).toBeCloseTo(
        (rect.maxX - rect.minX) * (rect.maxZ - rect.minZ),
      );
      for (const other of [WORK, ...floor.taken, ...piles.slice(index + 1).map((p) => p.rect)]) {
        expect(overlapArea(rect, other)).toBeLessThan(0.001);
      }
    });
  });

  it('are still somewhere when there is no room', () => {
    const tight = { bounds: { minX: -0.7, maxX: 0.7, minZ: -3, maxZ: -1.6 }, taken: [PLACE] };
    for (const pile of layOutParts(PARTS, STAND, WORK, tight)) {
      expect(Number.isFinite(pile.x) && Number.isFinite(pile.z)).toBe(true);
    }
  });
});

describe('the screws', () => {
  const box = (from: [number, number, number], to: [number, number, number]) =>
    new THREE.Box3(new THREE.Vector3(...from), new THREE.Vector3(...to));

  it('go through the side of a cabinet into its shelf, at both ends of the joint', () => {
    const side = box([-0.6, 0, -0.3], [-0.58, 2, 0.3]);
    const shelf = box([-0.58, 0.5, -0.29], [0.58, 0.52, 0.28]);
    for (const holes of [screwHoles(shelf, [side]), screwHoles(side, [shelf])]) {
      expect(holes).toHaveLength(2);
      for (const { at, out } of holes) {
        expect(out.toArray()).toEqual([-1, 0, 0]);
        expect(at.x).toBeCloseTo(-0.6);
        expect(at.y).toBeCloseTo(0.51);
      }
      expect(Math.abs(holes[0]!.at.z - holes[1]!.at.z)).toBeGreaterThan(0.4);
    }
  });

  it('are none between parts that do not touch', () => {
    expect(screwHoles(box([0, 0, 0], [1, 1, 1]), [box([2, 0, 0], [3, 1, 1])])).toEqual([]);
  });
});
