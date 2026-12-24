import type { HomeItem, HomeStructure } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import migration from '../../../supabase/migrations/20261226000100_home_structure.sql?raw';
import { finishCost, getFinish, WORK_PRICES } from './homeFinishes';
import { applyHomeChanges, homeIssues, homeTicket, roomUse } from './homeLayout';
import {
  DOOR_CELLS,
  MAX_WALL_EDGES,
  STARTER_STRUCTURE,
  STRUCTURE_LAYERS,
  applyStructureChanges,
  buildWall,
  cellIndex,
  cellUnder,
  coverCells,
  coverFaces,
  decodeLayer,
  demolish,
  edgeAt,
  encodeLayer,
  homePlan,
  isHomeStructure,
  openDoor,
  rectanglesOf,
  structureChanges,
  structureCost,
  structureIssue,
  type WallSpan,
} from './homeStructure';
import { STARTER_HOME_ITEMS } from './worlds';

const flat = STARTER_STRUCTURE;
const wall = (from: HomeStructure, axis: 'x' | 'z', line: number, start: number, end: number) =>
  buildWall(from, { axis, line, from: start, to: end })!;
/** The bedroom's east wall south of its door: the longest one a player can pull down. */
const BEDROOM_WALL: WallSpan = { axis: 'z', line: 14, from: 13, to: 26 };
const open = demolish(flat, { axis: 'z', line: 14, from: 9, to: 26 })!;

describe('the starter flat', () => {
  it('is well formed, breaks no rule, and has the walls it always had', () => {
    expect(isHomeStructure(flat)).toBe(true);
    expect(structureIssue(flat)).toBeNull();
    const { walls, doorways, rooms } = homePlan(flat);
    const near = (value: number) => expect.closeTo(value, 9) as number;
    expect(walls.map(({ minX, maxX, minZ, maxZ }) => [minX, maxX, minZ, maxZ])).toEqual([
      [near(-5), near(-1.45), near(-1.05), near(-0.95)],
      [near(-2.8), near(-2.7), near(-3.25), near(-2)],
      [near(-1.55), near(-1.45), near(0), near(3.25)],
    ]);
    expect(doorways).toEqual([
      expect.objectContaining({ across: -2.75, min: near(-2), max: near(-1.05), hinge: 'max' }),
      expect.objectContaining({ across: -1.5, min: near(-0.95), max: near(0), hinge: 'min' }),
    ]);
    expect(rooms).toHaveLength(3);
    expect(rooms.map((room) => roomUse(room, STARTER_HOME_ITEMS))).toEqual([
      'bathroom',
      'kitchen-living',
      'bedroom',
    ]);
  });

  it('is the one the database hands out', () => {
    for (const layer of Object.keys(STRUCTURE_LAYERS) as (keyof HomeStructure)[]) {
      expect(migration, layer).toContain(`'${layer}', '${flat[layer]}'`);
      expect(migration, layer).toContain(
        `length(p_structure ->> '${layer}') = ${STRUCTURE_LAYERS[layer]}`,
      );
    }
  });
});

describe('the wire format', () => {
  it('says the same in less, and refuses anything else', () => {
    for (const layer of Object.keys(STRUCTURE_LAYERS) as (keyof HomeStructure)[]) {
      const encoded = encodeLayer(flat[layer]);
      expect(encoded.length, layer).toBeLessThan(420);
      expect(decodeLayer(layer, encoded), layer).toBe(flat[layer]);
    }
    for (const bad of ['', 'a', 'a1041', 'a1040b', '5a1040', 'a0a1040', 'a99999999999']) {
      expect(decodeLayer('floor', bad), bad).toBeNull();
    }
  });

  it('sends only what changed, and refuses what cannot be a home', () => {
    expect(structureChanges(flat, { ...flat })).toBeUndefined();
    const painted = coverCells(flat, 'floor', [0], 'm');
    const changes = structureChanges(flat, painted)!;
    expect(Object.keys(changes)).toEqual(['floor']);
    expect(applyStructureChanges(flat, changes)).toEqual(painted);
    expect(applyStructureChanges(flat, undefined)).toBe(flat);
    const refused: Partial<HomeStructure>[] = [
      { floor: '?1040' },
      { ceiling: 'z1040' },
      { floor: 'a3' },
      // Half a door, and a door cut by the end of its line.
      { wallsX: encodeLayer(`Ddd${flat.wallsX.slice(3)}`) },
      { wallsX: encodeLayer(`${flat.wallsX.slice(0, 38)}Dddd${flat.wallsX.slice(42)}`) },
      // Paint in the air, and a wall without paint.
      { facesX: encodeLayer(flat.facesX.replace('.', 'a')) },
      { facesZ: '.1040' },
      { wallsZ: '.1014' },
    ];
    for (const change of refused) {
      expect(applyStructureChanges(flat, change), JSON.stringify(change)).toBeNull();
    }
  });
});

describe('walls and doors', () => {
  it('puts up a wall painted white on both sides, and leaves the rest as it was', () => {
    const built = wall(flat, 'z', 26, 14, 26);
    expect(isHomeStructure(built)).toBe(true);
    expect(built.facesZ[cellIndex(25, 20)]).toBe('a');
    expect(built.facesZ[cellIndex(26, 20)]).toBe('a');
    expect(built.facesZ[cellIndex(14, 20)]).toBe('b');
    expect(buildWall(built, { axis: 'z', line: 26, from: 14, to: 26 })).toBeNull();
    expect(buildWall(flat, { axis: 'z', line: 0, from: 0, to: 4 })).toBeNull();
    expect(buildWall(flat, { axis: 'x', line: 12, from: 30, to: 41 })).toBeNull();
  });

  it('closes a corner whole and does not go through the wall it meets', () => {
    // An L in the living room, and a T against the bathroom wall.
    const corner = wall(wall(flat, 'x', 16, 20, 30), 'z', 30, 16, 22);
    const { walls } = homePlan(corner);
    const along = walls.find((entry) => entry.axis === 'x' && entry.line === 16)!;
    const across = walls.find((entry) => entry.axis === 'z' && entry.line === 30)!;
    expect(along.maxX).toBeCloseTo(across.maxX);
    expect(across.minZ).toBeCloseTo(along.minZ);
    expect(along.minX).toBeCloseTo(0);
    const tee = homePlan(wall(flat, 'z', 5, 9, 14)).walls.find((entry) => entry.line === 5)!;
    expect(tee.minZ).toBeCloseTo(-1);
  });

  it('opens a door only in a whole wall', () => {
    expect(openDoor(flat, 'z', 14, 20)).not.toBeNull();
    expect(openDoor(flat, 'z', 14, 23)).toBeNull();
    expect(openDoor(flat, 'z', 14, 11)).toBeNull();
    expect(openDoor(flat, 'z', 20, 11)).toBeNull();
    const opened = openDoor(flat, 'x', 9, 1)!;
    expect(edgeAt(opened, 'x', 9, 1)).toBe('D');
    expect(homePlan(opened).doorways).toHaveLength(3);
  });

  it('pulls down doors whole, and the ones nothing holds any more', () => {
    expect(open.wallsZ.slice(13 * 26, 14 * 26)).toBe('.'.repeat(26));
    expect(open.facesZ[cellIndex(13, 20)]).toBe('.');
    // Without the wall after it, the door of the bedroom has nothing on that side.
    const loose = demolish(flat, BEDROOM_WALL)!;
    expect(homePlan(loose).doorways).toHaveLength(1);
    expect(isHomeStructure(loose)).toBe(true);
    // One cell of a door is the whole door.
    const door = demolish(flat, { axis: 'z', line: 14, from: 11, to: 12 })!;
    expect(homePlan(door).rooms).toHaveLength(2);
    expect(door.wallsZ.slice(13 * 26 + 13, 14 * 26)).toBe('w'.repeat(13));
    expect(demolish(flat, { axis: 'x', line: 20, from: 0, to: 40 })).toBeNull();
  });
});

describe('the rules', () => {
  it('keeps the bearing wall, and lets the other ones go', () => {
    expect(structureIssue(demolish(flat, { axis: 'z', line: 9, from: 2, to: 3 })!)).toBe('bearing');
    expect(structureIssue(openDoor(flat, 'z', 9, 1)!)).toBe('bearing');
    expect(structureIssue(open)).toBeNull();
    expect(structureIssue(demolish(open, { axis: 'x', line: 9, from: 0, to: 14 })!)).toBeNull();
  });

  it('keeps walls out of the windows and of the way in', () => {
    expect(structureIssue(wall(open, 'x', 16, 0, 6))).toBe('window');
    expect(structureIssue(wall(open, 'x', 7, 0, 9))).toBe('window');
    expect(structureIssue(wall(open, 'x', 22, 0, 6))).toBeNull();
    expect(structureIssue(wall(flat, 'z', 35, 4, 12))).toBe('entrance');
    expect(structureIssue(wall(flat, 'x', 5, 30, 34))).toBe('entrance');
    expect(structureIssue(wall(flat, 'z', 32, 0, 8))).toBeNull();
  });

  it('asks for half a metre between walls, and for a way into every room', () => {
    expect(structureIssue(wall(flat, 'z', 15, 16, 26))).toBe('too-close');
    expect(structureIssue(wall(flat, 'z', 16, 16, 26))).toBeNull();
    expect(structureIssue(wall(flat, 'x', 25, 20, 30))).toBe('too-close');
    const room = wall(flat, 'z', 26, 9, 26);
    const closed = wall(room, 'x', 9, 26, 40);
    expect(structureIssue(closed)).toBe('closed-room');
    expect(structureIssue(openDoor(closed, 'z', 26, 14)!)).toBeNull();
  });

  it('leaves a door room to open', () => {
    const opened = openDoor(wall(flat, 'z', 26, 9, 26), 'z', 26, 14)!;
    expect(structureIssue(opened)).toBeNull();
    // Across the opening, in front of the leaf and behind the wall.
    expect(structureIssue(wall(opened, 'x', 16, 20, 26))).toBe('door-clear');
    expect(structureIssue(wall(opened, 'z', 24, 12, 20))).toBe('door-clear');
    expect(structureIssue(wall(opened, 'x', 14, 18, 26))).toBeNull();
    expect(structureIssue(openDoor(wall(flat, 'z', 38, 12, 26), 'z', 38, 14)!)).toBeNull();
    // Against the outer wall it could not open.
    const narrow = openDoor(wall(open, 'z', 3, 9, 26), 'z', 3, 20)!;
    expect(structureIssue(narrow)).toBe('door-clear');
  });

  it('has a longest total of walls', () => {
    let maze = open;
    for (let line = 16; line < 40; line += 2) maze = wall(maze, 'z', line, 9, 26);
    expect(maze.wallsZ.replaceAll('.', '').length).toBeLessThanOrEqual(MAX_WALL_EDGES);
    for (const line of [11, 13, 15, 17]) maze = wall(maze, 'x', line, 16, 38);
    expect(structureIssue(maze)).toBe('too-long');
  });
});

describe('what is painted at once', () => {
  it('is one side of a straight wall of a room', () => {
    const { faces, roomOf } = homePlan(flat);
    const bathroom = roomOf[cellIndex(2, 2)]!;
    const own = faces.filter((face) => face.room === bathroom);
    expect(own.map(({ axis, line, side, from, to }) => [axis, line, side, from, to])).toEqual([
      ['x', 0, 1, 0, 9],
      ['x', 9, -1, 0, 9],
      ['z', 0, 1, 0, 9],
      ['z', 9, -1, 0, 9],
    ]);
    // Every painted cell belongs to one face, and none is left out.
    const covered = coverFaces(flat, faces, 'u');
    expect(new Set(covered.facesX + covered.facesZ)).toEqual(new Set(['.', 'u']));
  });

  it('joins the cells of a layer in few rectangles, and leaves none out', () => {
    const rects = rectanglesOf(flat.floor);
    expect(rects.length).toBeLessThan(5);
    const area = (code: string) =>
      rects
        .filter((rect) => rect.code === code)
        .reduce((sum, r) => sum + (r.maxX - r.minX) * (r.maxZ - r.minZ), 0);
    expect(area('l')).toBe(81);
    expect(area('a')).toBe(1040 - 81);
  });

  it('finds the cell under a point', () => {
    expect(cellUnder({ x: -5, z: -3.25 })).toBe(0);
    expect(cellUnder({ x: 4.99, z: 3.24 })).toBe(1039);
    expect(cellUnder({ x: 5.01, z: 0 })).toBeNull();
  });
});

describe('what the works cost', () => {
  const total = (before: HomeStructure, after: HomeStructure) =>
    structureCost(before, after).reduce((sum, line) => sum + line.coins, 0);

  it('charges walls by the metre and doors one by one', () => {
    expect(structureCost(flat, flat)).toEqual([]);
    const built = wall(flat, 'z', 26, 14, 26);
    expect(structureCost(flat, built)).toEqual([
      { work: 'build', units: 12, coins: 12 * WORK_PRICES.build },
    ]);
    const opened = openDoor(built, 'z', 26, 18)!;
    expect(total(flat, opened) - total(flat, built)).toBe(WORK_PRICES.door);
    expect(total(built, opened)).toBe(WORK_PRICES.door);
    // Closing a door is building its wall; pulling it down, demolishing it.
    expect(structureCost(opened, built)).toEqual([
      { work: 'build', units: DOOR_CELLS, coins: DOOR_CELLS * WORK_PRICES.build },
    ]);
    expect(structureCost(built, flat)).toEqual([
      { work: 'demolish', units: 12, coins: 12 * WORK_PRICES.demolish },
    ]);
  });

  it('charges finishes by the square metre, and nothing for what stays', () => {
    const { rooms, faces, roomOf } = homePlan(flat);
    const bathroom = rooms[roomOf[0]!]!;
    const marble = getFinish('floor', 'm')!;
    // 9 x 9 cells are 5.0625 m².
    expect(structureCost(flat, coverCells(flat, 'floor', bathroom.cells, 'm'))).toEqual([
      { finish: marble, units: 81, coins: Math.round(9_500 * 5.0625) },
    ]);
    expect(finishCost(marble, 81)).toBe(48_094);
    const painted = coverFaces(
      flat,
      faces.filter((face) => face.room === bathroom.index),
      'a',
    );
    expect(structureCost(flat, painted)).toEqual([
      { finish: getFinish('wall', 'a'), units: 36, coins: Math.round(600 * 36 * 0.675) },
    ]);
    // A new wall is painted white in its price, and any other finish is paid.
    const built = wall(flat, 'z', 26, 14, 26);
    const face = homePlan(built).faces.find((entry) => entry.line === 26 && entry.side === 1)!;
    expect(total(flat, coverFaces(built, [face], 'a'))).toBe(total(flat, built));
    expect(total(flat, coverFaces(built, [face], 'u'))).toBe(
      total(flat, built) + finishCost(getFinish('wall', 'u')!, 12),
    );
  });

  it('adds the works to the ticket, and the room rebuilds the same home from it', () => {
    const before = { items: STARTER_HOME_ITEMS, structure: flat };
    const after = { ...before, structure: wall(flat, 'z', 26, 14, 26) };
    const ticket = homeTicket(before, after);
    expect(ticket).toMatchObject({ bought: [], sold: [], total: 12 * WORK_PRICES.build });
    expect(applyHomeChanges(before, ticket.changes)).toEqual(after);
    expect(applyHomeChanges(before, { ...ticket.changes, structure: { wallsX: 'w3' } })).toBeNull();
  });
});

describe('furniture and walls', () => {
  const lone = (sku: string, x: number, z: number, rotation = 0): HomeItem => ({
    id: sku,
    sku,
    at: { x, z, rotation },
    paidCoins: 1,
  });
  const issue = (structure: HomeStructure, item: HomeItem) =>
    homeIssues({ items: [item], structure }).get(item.id) ?? null;

  it('goes by the walls of this home', () => {
    const plant = lone('plant', 13, 20);
    expect(issue(flat, plant)).toBe('wall');
    expect(issue(open, plant)).toBeNull();
    const unit = lone('kitchen-wall-unit', 14, 18, 1);
    expect(issue(flat, unit)).toBeNull();
    expect(issue(open, unit)).toBe('needs-wall');
    const beside = lone('plant', 23, 15);
    expect(issue(flat, beside)).toBeNull();
    const opened = openDoor(wall(flat, 'z', 26, 9, 26), 'z', 26, 14)!;
    expect(issue(opened, beside)).toBe('door');
  });

  it('is out of reach in a room that is closed', () => {
    const closed = wall(wall(flat, 'z', 26, 9, 26), 'x', 9, 26, 40);
    expect(issue(closed, lone('armchair-green', 30, 14))).toBe('unreachable');
    expect(issue(flat, lone('armchair-green', 30, 14))).toBeNull();
  });
});
