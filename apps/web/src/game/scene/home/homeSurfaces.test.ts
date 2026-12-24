import {
  STARTER_STRUCTURE,
  coverCells,
  coverFaces,
  homePlan,
  openDoor,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { faceUnderRay } from './editorPointer';
import {
  CUT_HEIGHT,
  HANG_FROM,
  WALL_HEIGHT,
  buildCeiling,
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
    const inner = (shown: 'baseboard' | 'half' | 'hanging') => {
      const faces = buildWallFaces(flat, shown);
      return Object.values(faces).reduce((sum, geometry) => sum + areaOf(geometry!), 0);
    };
    const outer = 16.5 * WALL_HEIGHT;
    expect(inner('baseboard')).toBeCloseTo(outer);
    // Three walls of 1.25, 3.55 and 3.25 m, on both sides.
    expect(inner('half')).toBeCloseTo(outer + (1.25 + 3.55 + 3.25) * 2 * CUT_HEIGHT);
    // Over the doors there is wall too.
    expect(inner('hanging')).toBeGreaterThan(
      outer + (1.25 + 3.55 + 3.25 + 1.9) * 2 * (WALL_HEIGHT - HANG_FROM) - 0.01,
    );
    expect(boundsOf(buildWallFaces(flat, 'half')).max.y).toBeCloseTo(WALL_HEIGHT);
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

describe('the ceilings', () => {
  const all = (code: string) =>
    buildCeiling(
      coverCells(
        flat,
        'ceiling',
        Array.from({ length: 1040 }, (_, i) => i),
        code,
      ),
    );

  it('look down from the top of the walls', () => {
    const plain = all('a');
    expect(Object.keys(plain)).toEqual(['ceiling:a']);
    expect(areaOf(plain['ceiling:a']!)).toBeCloseTo(65);
    expect(plain['ceiling:a']!.attributes.normal!.getY(0)).toBeCloseTo(-1);
  });

  it.each(['d', 'e', 'g'])('give %s its relief, over everybody’s head', (code) => {
    const surfaces = all(code);
    expect(Object.keys(surfaces).sort()).toEqual([`ceiling:${code}`, `ceiling:${code}:relief`]);
    const { min, max } = boundsOf(surfaces);
    expect(min.y).toBeGreaterThan(2.4);
    expect(max.y).toBeLessThanOrEqual(WALL_HEIGHT + 1e-6);
    // Every face of a vault looks down.
    if (code !== 'g') return;
    const normal = surfaces['ceiling:g']!.attributes.normal!;
    for (let index = 0; index < normal.count; index += 1)
      expect(normal.getY(index)).toBeLessThan(0);
  });
});

describe('the wall under the pointer', () => {
  const towards = (x: number, y: number, z: number, up = false) => {
    const direction = new THREE.Vector3(-23, up ? 27 : -27, -23).normalize();
    return new THREE.Ray(new THREE.Vector3(x, y, z).addScaledVector(direction, -30), direction);
  };

  it('is the first one the camera sees, as high as it is drawn', () => {
    expect(faceUnderRay(towards(2, 1.5, -3.25), flat, false)?.face).toMatchObject({
      axis: 'x',
      line: 0,
      side: 1,
    });
    expect(faceUnderRay(towards(-1.45, 0.5, 2), flat, false)?.face).toMatchObject({
      axis: 'z',
      line: 14,
      side: 1,
    });
    // Over the cut wall the ray goes on to the floor.
    expect(faceUnderRay(towards(1, 0, 2), flat, false)).toBeNull();
    expect(faceUnderRay(towards(-1.45, 2.5, 2, true), flat, true)?.face).toMatchObject({
      line: 14,
    });
  });
});

describe('the finishes in use', () => {
  it('are the ones of the floors and the walls', () => {
    expect(slotsOf(flat)).toEqual(new Set(['floor:a', 'floor:l', 'wall:b', 'wall:Y']));
    expect(slotsOf(openDoor(flat, 'x', 9, 1)!)).toEqual(slotsOf(flat));
  });
});
