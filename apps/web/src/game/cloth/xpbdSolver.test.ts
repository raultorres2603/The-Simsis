import { JOG_SPEED, WALK_SPEED } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { CAPSULE_SIZE, createColliders, type ClothColliders } from './clothColliders';
import { createClothModel } from './clothModel';
import { rampSpeed } from '../scene/locomotion';
import { FABRICS, type Fabric } from './fabrics';
import { XpbdCloth, type ClothPose } from './xpbdSolver';

const [COLUMNS, ROWS] = [16, 10];
const COUNT = COLUMNS * ROWS;
const LENGTH = 0.8;

/** A flared skirt sewn at the waist, around the vertical through `x`. */
function skirt(x = 0): { places: Float32Array; normals: Float32Array } {
  const places = new Float32Array(COUNT * 3);
  const normals = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i += 1) {
    const angle = ((i % COLUMNS) / COLUMNS) * Math.PI * 2;
    const down = Math.floor(i / COLUMNS) / (ROWS - 1);
    const radius = 0.16 + 0.12 * down;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    places.set([x + cos * radius, 1 - LENGTH * down, sin * radius], i * 3);
    normals.set([cos, 0, sin], i * 3);
  }
  return { places, normals };
}

interface Setup {
  readonly stepSeconds?: number;
  readonly fabric?: Fabric;
  readonly colliders?: ClothColliders;
}

function setUp({ stepSeconds = 1 / 60, fabric = FABRICS.cotton, colliders }: Setup = {}) {
  const { places, normals } = skirt();
  const reach = new Float32Array(COUNT).fill(Infinity).fill(0, 0, COLUMNS);
  const touched = colliders ?? createColliders(0, 0);
  const model = createClothModel({
    columns: COLUMNS,
    rows: ROWS,
    isRing: true,
    places,
    reach,
    backstop: new Float32Array(COUNT).fill(Infinity),
    margin: new Float32Array(COUNT).fill(0.005),
    fabric,
  });
  const settings = { stepSeconds, drag: fabric.drag, friction: fabric.friction };
  const cloth = new XpbdCloth(model, settings, touched.capsules.length / CAPSULE_SIZE);
  const pose = { targets: places, normals, colliders: touched } satisfies ClothPose;
  const moveTo = (x: number) => pose.targets.set(skirt(x).places);
  return { cloth, pose, moveTo, model };
}

/** Walks to the side at 1 m/s for half a second and stands for the rest. */
function walk(fps: number, seconds: number, setup: Setup = {}) {
  const { cloth, pose, moveTo, model } = setUp(setup);
  const drawn = new Float32Array(COUNT * 3);
  cloth.advance(0, pose);
  for (let frame = 1; frame <= Math.round(seconds * fps); frame += 1) {
    moveTo(Math.min(0.5, frame / fps));
    cloth.advance(1 / fps, pose);
  }
  cloth.draw(pose, drawn);
  return { cloth, model, drawn };
}

function hemOf(places: Float32Array): { x: number; y: number } {
  let [x, y] = [0, 0];
  for (let i = COUNT - COLUMNS; i < COUNT; i += 1) {
    x += places[i * 3]! / COLUMNS;
    y += places[i * 3 + 1]! / COLUMNS;
  }
  return { x, y };
}

/** The threads go down or around; the other links cross a cell, where cloth gives more. */
function isThread(a: number, b: number): boolean {
  const isSameRow = Math.floor(a / COLUMNS) === Math.floor(b / COLUMNS);
  return isSameRow || a % COLUMNS === b % COLUMNS;
}

/** Every thread against its length at rest, the longest first. */
function stretchOf({ cloth, model }: Pick<ReturnType<typeof walk>, 'cloth' | 'model'>): number[] {
  const all: number[] = [];
  for (let c = 0; c < model.linkLength.length; c += 1) {
    const [a, b] = [model.links[c * 2]!, model.links[c * 2 + 1]!];
    if (!isThread(a, b)) continue;
    const apart = [0, 1, 2].map((k) => cloth.positions[a * 3 + k]! - cloth.positions[b * 3 + k]!);
    all.push(Math.hypot(...apart) / model.linkLength[c]!);
  }
  return all.sort((a, b) => b - a);
}

/** Metres that the deepest particle is inside a capsule. */
function depthIn(colliders: ClothColliders, places: Float32Array): number {
  let deepest = -Infinity;
  for (let c = 0; c < colliders.capsules.length; c += CAPSULE_SIZE) {
    const [ax, ay, az, ra, bx, by, bz, rb] = colliders.capsules.subarray(c, c + CAPSULE_SIZE);
    const axis = [bx! - ax!, by! - ay!, bz! - az!] as const;
    const squared = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2;
    for (let p = COLUMNS * 3; p < places.length; p += 3) {
      const from = [places[p]! - ax!, places[p + 1]! - ay!, places[p + 2]! - az!] as const;
      const along = (from[0] * axis[0] + from[1] * axis[1] + from[2] * axis[2]) / squared;
      const t = Math.min(1, Math.max(0, along));
      const away = Math.hypot(...from.map((value, k) => value - axis[k]! * t));
      deepest = Math.max(deepest, ra! + (rb! - ra!) * t - away);
    }
  }
  return deepest;
}

describe('XPBD cloth', () => {
  it('gives the same result for the same input', () => {
    expect(walk(60, 1).drawn).toEqual(walk(60, 1).drawn);
  });

  it.each([30, 60, 144])('swings and settles alike at %i frames per second', (fps) => {
    const moving = hemOf(walk(fps, 0.6).drawn);
    const reference = hemOf(walk(60, 0.6).drawn);
    expect(Math.abs(moving.x - reference.x)).toBeLessThan(0.03);
    const settled = hemOf(walk(fps, 4).drawn);
    expect(Math.abs(settled.x - 0.5)).toBeLessThan(0.02);
    expect(Math.abs(settled.y - hemOf(walk(60, 4).drawn).y)).toBeLessThan(0.01);
  });

  it.each([1 / 60, 1 / 120, 1 / 240])('hangs and stretches alike with steps of %f s', (step) => {
    const run = walk(60, 4, { stepSeconds: step });
    const reference = walk(60, 4, { stepSeconds: 1 / 120 });
    expect(Math.abs(hemOf(run.drawn).y - hemOf(reference.drawn).y)).toBeLessThan(0.015);
    expect(Math.abs(stretchOf(run)[0]! - stretchOf(reference)[0]!)).toBeLessThan(0.05);
  });

  describe.each([
    ['walk', WALK_SPEED, 1.12],
    // A thread around the skirt may give more for a moment: nothing but the links holds it.
    ['jog', JOG_SPEED, 1.35],
  ])('starting and ending a %s as the game does', (_, cruise, most) => {
    it.each(Object.entries(FABRICS))('does not stretch like rubber: %s', (_name, fabric) => {
      const { cloth, pose, moveTo, model } = setUp({ fabric });
      cloth.advance(0, pose);
      let [x, speed, worst, usual] = [0, 0, 0, 0];
      for (let frame = 1; frame <= 300; frame += 1) {
        speed = rampSpeed(speed, frame < 90 ? cruise : 0, 1 / 60);
        x += speed / 60;
        moveTo(x);
        cloth.advance(1 / 60, pose);
        const threads = stretchOf({ cloth, model });
        worst = Math.max(worst, threads[0]!);
        usual = Math.max(usual, threads[Math.floor(threads.length * 0.05)]!);
      }
      expect(worst).toBeLessThan(most);
      expect(usual).toBeLessThan(1.1);
      expect(stretchOf({ cloth, model })[0]).toBeLessThan(1.06);
    });
  });

  it('leaves the hem behind when the wearer starts', () => {
    expect(hemOf(walk(60, 0.2).drawn).x).toBeLessThan(0.2 - 0.02);
  });

  it.each([
    ['a long pause', 0, 30],
    ['a change of place', 40, 1 / 60],
    ['a frame without a time', 0, Number.NaN],
  ])('starts again at rest after %s', (_, x, delta) => {
    const { cloth, pose, moveTo } = setUp();
    cloth.advance(0, pose);
    for (let frame = 1; frame < 20; frame += 1) {
      moveTo(frame / 60);
      cloth.advance(1 / 60, pose);
    }
    moveTo(x);
    cloth.advance(delta, pose);
    const drawn = new Float32Array(COUNT * 3);
    cloth.draw(pose, drawn);
    expect(drawn.every(Number.isFinite)).toBe(true);
    expect(Math.abs(hemOf(drawn).x - x)).toBeLessThan(0.02);
    expect(hemOf(drawn).y).toBeGreaterThan(1 - LENGTH * 1.15);
  });

  it('recovers when a pose has numbers that are not valid', () => {
    const { cloth, pose, moveTo } = setUp();
    cloth.advance(0, pose);
    pose.targets.fill(Number.NaN);
    cloth.advance(1 / 60, pose);
    moveTo(0);
    cloth.advance(1 / 60, pose);
    expect(cloth.positions.every(Number.isFinite)).toBe(true);
  });

  it('has nothing inside a leg at the end of any frame', () => {
    const colliders = createColliders(2, 0);
    const { cloth, pose } = setUp({ colliders });
    const step = (time: number) => {
      const swing = Math.sin(time * 6) * 0.45;
      colliders.capsules.set([0.08, 0.95, 0, 0.09, 0.08, 0.2, swing, 0.05], 0);
      colliders.capsules.set([-0.08, 0.95, 0, 0.09, -0.08, 0.2, -swing, 0.05], CAPSULE_SIZE);
    };
    step(0);
    cloth.advance(0, pose);
    for (let frame = 1; frame < 180; frame += 1) {
      step(frame / 60);
      cloth.advance(1 / 60, pose);
      expect(depthIn(colliders, cloth.positions)).toBeLessThan(1e-4);
    }
  });

  it('rests on a seat and on the floor', () => {
    const colliders = createColliders(0, 1);
    colliders.floor = 0.4;
    colliders.boxes.set([0.3, 0.5, 0, 0.3, 0.1, 0.5, 0, 1]);
    colliders.boxCount = 1;
    const { cloth, pose } = setUp({ colliders });
    cloth.advance(0, pose);
    for (let frame = 0; frame < 120; frame += 1) cloth.advance(1 / 60, pose);
    for (let p = COLUMNS * 3; p < cloth.positions.length; p += 3) {
      const [x, y, z] = cloth.positions.subarray(p, p + 3);
      expect(y).toBeGreaterThan(0.4 - 1e-4);
      const isOverSeat = x! > 0.01 && x! < 0.59 && Math.abs(z!) < 0.49;
      if (isOverSeat) expect(y).toBeGreaterThan(0.6 - 0.01);
    }
  });

  it('lies on the thighs and the seat of who sits down', () => {
    const colliders = createColliders(2, 1);
    colliders.boxes.set([0, 0.7, 0.2, 0.3, 0.09, 0.3, 0, 1]);
    const { cloth, pose } = setUp({ colliders });
    /** The thighs go from straight down to straight ahead. */
    const sit = (share: number) => {
      const turn = (share * Math.PI) / 2;
      const [y, z] = [0.88 - Math.cos(turn) * 0.42, Math.sin(turn) * 0.42];
      colliders.capsules.set([0.08, 0.88, 0, 0.08, 0.08, y, z, 0.06], 0);
      colliders.capsules.set([-0.08, 0.88, 0, 0.08, -0.08, y, z, 0.06], CAPSULE_SIZE);
      colliders.boxCount = share === 1 ? 1 : 0;
    };
    sit(0);
    cloth.advance(0, pose);
    for (let frame = 1; frame <= 180; frame += 1) {
      sit(Math.min(1, frame / 45));
      cloth.advance(1 / 60, pose);
      expect(depthIn(colliders, cloth.positions)).toBeLessThan(1e-4);
    }
    const onLap = Array.from({ length: COUNT }, (_, i) =>
      cloth.positions.subarray(i * 3, i * 3 + 3),
    )
      .filter(([x, , z]) => Math.abs(Math.abs(x!) - 0.08) < 0.04 && z! > 0.1 && z! < 0.4)
      .filter(([, y]) => y! > 0.88);
    expect(onLap.length).toBeGreaterThan(3);
    for (const [, y] of onLap) expect(y).toBeLessThan(0.88 + 0.08 + 0.05);
  });

  it('keeps a held point in the hand, and lets it fall afterwards', () => {
    const { cloth, pose } = setUp();
    const hem = COUNT - 1;
    cloth.advance(0, pose);
    cloth.hold(hem, 0.4, 0.8, 0);
    for (let frame = 0; frame < 60; frame += 1) cloth.advance(1 / 60, pose);
    const at = () => cloth.positions[hem * 3 + 1]!;
    expect(at()).toBeCloseTo(0.8, 5);
    cloth.release(hem);
    for (let frame = 0; frame < 120; frame += 1) cloth.advance(1 / 60, pose);
    expect(at()).toBeLessThan(0.35);
  });
});
