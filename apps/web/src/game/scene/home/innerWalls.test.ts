import {
  STARTER_STRUCTURE,
  buildWall,
  demolish,
  homePlan,
  openDoor,
  type WallView,
} from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, boundsOf } from '../mall/geometryKit';
import { CUT_HEIGHT, WALL_HEIGHT } from './homeSurfaces';
import {
  DOOR_HEIGHT,
  GHOST_LEAF,
  SKIRTING_HEIGHT,
  addInnerTrim,
  buildDoorLeaf,
  buildFadingWalls as buildFading,
  doorIsOpen,
  fadeWalls,
  leafOpacity,
} from './innerWalls';

const { walls: HOUSE_WALLS, doorways: HOUSE_DOORWAYS } = homePlan(STARTER_STRUCTURE);
const bathDoor = HOUSE_DOORWAYS.find((door) => door.hinge === 'max');
const bedDoor = HOUSE_DOORWAYS.find((door) => door.hinge === 'min');
const buildFadingWalls = (structure: HomeStructure = STARTER_STRUCTURE) => buildFading(structure)!;
/** A flat with a door in a wall along x too. */
const OPENED = openDoor(STARTER_STRUCTURE, 'x', 9, 1)!;
const newDoor = homePlan(OPENED).doorways.find((door) => door.axis === 'x')!;

function buildInnerTrim(view: WallView, detail: DetailLevel) {
  const builder = new PartBuilder(detail);
  addInnerTrim(builder, STARTER_STRUCTURE, view);
  return builder.build();
}

/** Opacity of the wall point nearest to `at`. */
function alphaAt(built: ReturnType<typeof buildFadingWalls>, at: THREE.Vector3): number {
  let best = Infinity;
  let alpha = 1;
  const point = new THREE.Vector3();
  const centre = new THREE.Vector3(...built.centre);
  const position = built.geometry.getAttribute('position');
  const colour = built.geometry.getAttribute('color');
  for (let index = 0; index < position.count; index += 1) {
    const distance = point.fromBufferAttribute(position, index).add(centre).distanceToSquared(at);
    if (distance >= best) continue;
    best = distance;
    alpha = colour.getW(index);
  }
  return alpha;
}

function lowestAlpha(built: ReturnType<typeof buildFadingWalls>): number {
  const colour = built.geometry.getAttribute('color');
  return Math.min(...Array.from({ length: colour.count }, (_, index) => colour.getW(index)));
}

describe('the three views', () => {
  it('draws each one as high as it says', () => {
    const top = (view: WallView) => boundsOf(buildInnerTrim(view, 'high')).max.y;
    expect(top('baseboard')).toBeCloseTo(SKIRTING_HEIGHT);
    expect(top('half')).toBeCloseTo(DOOR_HEIGHT + 0.09);
    expect(top('full')).toBeCloseTo(DOOR_HEIGHT + 0.09);
    const half = buildInnerTrim('half', 'high').plaster!;
    half.computeBoundingBox();
    expect(half.boundingBox!.max.y).toBeCloseTo(CUT_HEIGHT);
    expect(buildInnerTrim('baseboard', 'high').plaster).toBeUndefined();
    const full = buildFadingWalls();
    full.geometry.computeBoundingBox();
    expect(full.geometry.boundingBox!.max.y + full.centre[1]).toBeCloseTo(WALL_HEIGHT);
    expect(full.geometry.boundingBox!.min.y + full.centre[1]).toBeCloseTo(0);
  });

  it.each(['half', 'full'] as const)('joins the %s wall to the door frame', (view) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const trim = new THREE.Mesh(buildInnerTrim(view, 'high').ceramic!, material);
    const covered = (x: number, y: number, z: number) =>
      new THREE.Raycaster(
        new THREE.Vector3(x + 1, y, z),
        new THREE.Vector3(-1, 0, 0),
        0,
        1.2,
      ).intersectObject(trim).length > 0;
    // Along the wall of each door, up one post, over the gap and down the other: one unbroken line.
    const y = view === 'half' ? CUT_HEIGHT + 0.02 : 0.04;
    for (const { id, across: x, min: minZ, max: maxZ, hinge } of HOUSE_DOORWAYS) {
      // The wall is on the side of the handle; the hinges are against the wall across.
      const [edge, away] = hinge === 'min' ? [maxZ, 1] : [minZ, -1];
      for (let step = 0; step <= 1; step += 0.02) {
        expect(covered(x, y, edge + away * step), `${id} wall at ${step}`).toBe(true);
      }
      for (const z of [maxZ + 0.01, minZ - 0.01]) {
        for (let up = 0.02; up < DOOR_HEIGHT + 0.08; up += 0.02) {
          expect(covered(x, up, z), `${id} post ${z} at ${up}`).toBe(true);
        }
      }
      for (let z = minZ; z <= maxZ; z += 0.02) {
        expect(covered(x, DOOR_HEIGHT + 0.04, z), `${id} head at ${z}`).toBe(true);
      }
      expect(covered(x, 1, (minZ + maxZ) / 2), `${id} gap`).toBe(false);
    }
  });

  it('leaves the doorway open in the whole walls', () => {
    const built = buildFadingWalls();
    const mesh = new THREE.Mesh(
      built.geometry,
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    mesh.position.set(...built.centre);
    mesh.updateMatrixWorld();
    for (const door of HOUSE_DOORWAYS) {
      const from = (y: number) =>
        new THREE.Vector3(door.across + 0.3, y, (door.min + door.max) / 2);
      const hits = (y: number) =>
        new THREE.Raycaster(from(y), new THREE.Vector3(-1, 0, 0), 0, 0.6).intersectObject(mesh)
          .length;
      expect(hits(1), door.id).toBe(0);
      expect(hits(2.4), door.id).toBe(2);
    }
  });
});

describe('the finishes of whole walls', () => {
  it('has a group for each stretch, and none without walls', () => {
    const { slots, geometry, walls } = buildFadingWalls();
    expect(geometry.groups).toHaveLength(slots.length);
    expect(new Set(slots)).toEqual(new Set(['plaster', 'wall:b', 'wall:Y']));
    expect(walls.at(-1)!.start + walls.at(-1)!.count).toBe(geometry.getAttribute('position').count);
    let empty: HomeStructure = STARTER_STRUCTURE;
    for (const { axis, line, from, to } of HOUSE_WALLS) {
      empty = demolish(empty, { axis, line, from, to }) ?? empty;
    }
    expect(homePlan(empty).walls).toEqual([]);
    expect(buildFading(empty)).toBeNull();
    expect(
      buildFadingWalls(buildWall(empty, { axis: 'x', line: 14, from: 10, to: 20 })!).walls,
    ).toHaveLength(1);
  });
});

describe('fading walls', () => {
  // On the way from the front door to each room and inside it.
  const inside = [
    { name: 'bathroom', x: -3.6, z: -1.9 },
    { name: 'bathroom, by the wall', x: -3.2, z: -1.35 },
    { name: 'bedroom', x: -2.4, z: 0.9 },
    { name: 'bedroom, far corner', x: -4.2, z: 2.2 },
    { name: 'bed', x: -3.9, z: 0.5 },
  ];

  it.each(inside)('shows the whole body in the $name', ({ x, z }) => {
    const walls = buildFadingWalls();
    fadeWalls(walls, { x, z });
    // From several heights of the body towards the camera, to every wall on the way.
    for (const height of [0.2, 0.9, 1.7]) {
      for (const wall of HOUSE_WALLS) {
        const alongX = wall.maxX - wall.minX > wall.maxZ - wall.minZ;
        const run = alongX ? (wall.minZ + wall.maxZ) / 2 - z : (wall.minX + wall.maxX) / 2 - x;
        const hit = new THREE.Vector3(x + run, height + (run * 27) / 23, z + run);
        const across = alongX
          ? hit.x > wall.minX && hit.x < wall.maxX
          : hit.z > wall.minZ && hit.z < wall.maxZ;
        if (run <= 0 || !across || hit.y > WALL_HEIGHT) continue;
        expect(alphaAt(walls, hit), `${wall.label} at ${height}`).toBeLessThan(0.05);
      }
    }
    expect(lowestAlpha(walls)).toBeLessThan(0.05);
  });

  it('keeps every wall whole while none hides the character', () => {
    const walls = buildFadingWalls();
    for (const player of [
      { x: 3.5, z: -1.75 },
      { x: 2, z: 2 },
      { x: -0.4, z: 0.6 },
    ]) {
      fadeWalls(walls, player);
      expect(lowestAlpha(walls), `${player.x},${player.z}`).toBe(1);
    }
  });

  it('comes and goes little by little, and writes nothing when nothing changes', () => {
    const walls = buildFadingWalls();
    let before = 1;
    let biggest = 0;
    for (let x = -1.2; x >= -3; x -= 0.05) {
      fadeWalls(walls, { x, z: 1 });
      const now = lowestAlpha(walls);
      biggest = Math.max(biggest, Math.abs(now - before));
      before = now;
    }
    expect(before).toBeLessThan(0.05);
    expect(biggest).toBeLessThan(0.3);
    expect(fadeWalls(walls, { x: -2.5, z: 1 })).toBe(true);
    expect(fadeWalls(walls, { x: -2.5, z: 1 })).toBe(false);
  });
});

describe('doors', () => {
  it.each([...HOUSE_DOORWAYS, newDoor])('$id fills its gap and opens into the room', (door) => {
    const leaf = buildDoorLeaf(door, 'high');
    const turned = (angle: number) => {
      const bounds = boundsOf(leaf.geometries);
      const matrix = new THREE.Matrix4()
        .makeRotationY(leaf.closedAngle + angle)
        .setPosition(...leaf.pivot);
      return bounds.applyMatrix4(matrix);
    };
    const [along, across] = door.axis === 'x' ? (['x', 'z'] as const) : (['z', 'x'] as const);
    const closed = turned(0);
    expect(closed.min[along]).toBeGreaterThan(door.min);
    expect(closed.max[along]).toBeLessThan(door.max);
    expect(closed.max[along] - closed.min[along]).toBeGreaterThan(door.max - door.min - 0.1);
    // Away from the camera, beside the hinges.
    const open = turned(leaf.openAngle);
    expect(open.min[across]).toBeLessThan(door.across - 0.8);
    expect(open.max[across]).toBeLessThan(door.across + 0.15);
    const hinge = door.hinge === 'min' ? door.min : door.max;
    expect(Math.abs((open.min[along] + open.max[along]) / 2 - hinge)).toBeLessThan(0.2);
  });

  it('opens only near its own gap', () => {
    expect(doorIsOpen(bathDoor!, { x: -2.2, z: -1.5 })).toBe(true);
    expect(doorIsOpen(bathDoor!, { x: 3.5, z: -1.75 })).toBe(false);
    expect(doorIsOpen(bedDoor!, { x: -3.9, z: 0.5 })).toBe(false);
  });

  it('fades to a ghost in front of the character and never disappears', () => {
    expect(leafOpacity({ x: -3.4, z: -2 }, bathDoor!.across, -1.5)).toBeCloseTo(GHOST_LEAF);
    expect(leafOpacity({ x: 2, z: 2 }, bathDoor!.across, -1.5)).toBe(1);
  });
});
