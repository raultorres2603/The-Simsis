import {
  HOUSE_WINDOWS,
  STARTER_STRUCTURE,
  coverFaces,
  homePlan,
  openDoor,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { faceUnderRay } from './editorPointer';
import {
  CUT_HEIGHT,
  WALL_HEIGHT,
  FRONT_DOOR,
  aroundOpenings,
  buildFloor,
  buildWallFaces,
  slotsOf,
  type SurfaceGeometries,
} from './homeSurfaces';

const flat = STARTER_STRUCTURE;

function areaOf(geometry: THREE.BufferGeometry): number {
  const position = geometry.getAttribute('position');
  const index = geometry.index!;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let area = 0;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i));
    b.fromBufferAttribute(position, index.getX(i + 1));
    c.fromBufferAttribute(position, index.getX(i + 2));
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
}

const boundsOf = (surfaces: SurfaceGeometries): THREE.Box3 =>
  Object.values(surfaces).reduce((box, geometry) => {
    geometry!.computeBoundingBox();
    return box.union(geometry!.boundingBox!);
  }, new THREE.Box3());

describe('the floor', () => {
  it('covers the flat once, with one geometry for each finish', () => {
    const floor = buildFloor(flat.floor);
    expect(Object.keys(floor).sort()).toEqual(['floor:a', 'floor:l']);
    expect(areaOf(floor['floor:l']!)).toBeCloseTo(81 / 16);
    expect(areaOf(floor['floor:a']!)).toBeCloseTo(65 - 81 / 16);
    // Looks up, and its pattern is in metres.
    const { normal, uv } = floor['floor:a']!.attributes;
    expect(normal!.getY(0)).toBeCloseTo(1);
    expect(Math.max(...uv!.array)).toBeCloseTo(10);
  });
});

describe('the painted walls', () => {
  it('are as high as each view says', () => {
    const inner = (shown: 'baseboard' | 'half') => {
      const faces = buildWallFaces(flat, shown);
      return Object.values(faces).reduce((sum, geometry) => sum + areaOf(geometry!), 0);
    };
    const windows = HOUSE_WINDOWS.reduce((sum, { width, height }) => sum + width * height, 0);
    const outer = 16.5 * WALL_HEIGHT - windows - FRONT_DOOR.width * FRONT_DOOR.height;
    expect(inner('baseboard')).toBeCloseTo(outer);
    // Three walls of 1.25, 3.55 and 3.25 m, on both sides.
    expect(inner('half')).toBeCloseTo(outer + (1.25 + 3.55 + 3.25) * 2 * CUT_HEIGHT);
    expect(boundsOf(buildWallFaces(flat, 'half')).max.y).toBeCloseTo(WALL_HEIGHT);
  });

  it('leave the windows and the front door open', () => {
    const covers = (z: number, y: number, axis: 'x' | 'z' = 'z') =>
      aroundOpenings(axis, [-3.25, 5]).some(
        ({ along, height }) => along[0] <= z && z <= along[1] && height[0] <= y && y <= height[1],
      );
    for (const { z, width, centreY } of HOUSE_WINDOWS) {
      expect(covers(z, centreY)).toBe(false);
      expect(covers(z + width / 2 + 0.05, centreY)).toBe(true);
      expect(covers(z, 0.1) && covers(z, WALL_HEIGHT - 0.1)).toBe(true);
    }
    // So does the front door, which reaches the floor (TASK-082).
    expect(covers(3.8, 0.05, 'x') || covers(3.8, 2, 'x')).toBe(false);
    expect(covers(3.8, 2.2, 'x') && covers(3.2, 1, 'x') && covers(4.3, 1, 'x')).toBe(true);
    // A stretch that starts in the middle of one.
    expect(aroundOpenings('z', [0.75, 2])[0]).toEqual({ along: [0.75, 1.5], height: [0, 0.9] });
  });

  it('show each finish on the side it was put on', () => {
    const { faces, roomOf } = homePlan(flat);
    const bedroom = roomOf[1000]!;
    const face = faces.find((entry) => entry.room === bedroom && entry.line === 14)!;
    const painted = buildWallFaces(coverFaces(flat, [face], 'u'), 'half')['wall:u']!;
    painted.computeBoundingBox();
    expect(painted.boundingBox!.max.x).toBeCloseTo(-1.55);
    expect(painted.attributes.normal!.getX(0)).toBeCloseTo(-1);
  });
});

describe('the wall under the pointer', () => {
  const towards = (x: number, y: number, z: number) => {
    const direction = new THREE.Vector3(-23, -27, -23).normalize();
    return new THREE.Ray(new THREE.Vector3(x, y, z).addScaledVector(direction, -30), direction);
  };

  it('is the first one the camera sees, as high as it is drawn', () => {
    expect(faceUnderRay(towards(2, 1.5, -3.25), flat)?.face).toMatchObject({
      axis: 'x',
      line: 0,
      side: 1,
    });
    expect(faceUnderRay(towards(-1.45, 0.5, 2), flat)?.face).toMatchObject({
      axis: 'z',
      line: 14,
      side: 1,
    });
    // Over the cut wall the ray goes on to the floor.
    expect(faceUnderRay(towards(1, 0, 2), flat)).toBeNull();
  });
});

describe('the finishes in use', () => {
  it('are the ones of the floors and the walls', () => {
    expect(slotsOf(flat)).toEqual(new Set(['floor:a', 'floor:l', 'wall:b', 'wall:Y']));
    expect(slotsOf(openDoor(flat, 'x', 9, 1)!)).toEqual(slotsOf(flat));
  });
});
