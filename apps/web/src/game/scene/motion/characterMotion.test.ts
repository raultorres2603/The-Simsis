import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRoute, type GaitRoute } from '../../dev/gaitRecorder';
import type { Ground } from './footPlanting';
import { createWalker, type Walker } from './motionRig.testutil';

/** The canvas is capped at 30 frames per second (TASK-075). */
const FRAME = 1 / 30;
const FEET = ['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'] as const;
const BODY = ['Head', 'LeftHand', 'RightHand', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
/** Height of ankle and ball over the floor of the standing body, in metres. */
const SOLE = { Foot: 0.07, ToeBase: 0.035 };
const heightOf = (name: string) => (name.endsWith('Foot') ? SOLE.Foot : SOLE.ToeBase);

interface Walk {
  /** Metres per second of the stillest point of the feet that are down. */
  readonly slide: number;
  /** Deepest any foot goes under its floor, in metres. */
  readonly deepest: number;
  /** Largest acceleration of a joint relative to the character, in m/s². */
  readonly jolt: number;
}

function measure(
  walker: Walker,
  route: GaitRoute,
  speed: number,
  seconds: number,
  uneven?: Ground,
): Walk {
  const ground = uneven ?? { height: () => 0 };
  const go = createRoute(route, speed);
  const place = new THREE.Vector3();
  const slides: number[] = [];
  const history: THREE.Vector3[][] = [];
  let before: THREE.Vector3[] | null = null;
  let deepest = 0;
  let jolt = 0;
  for (let frame = 0; frame < seconds / FRAME; frame += 1) {
    const pose = go(FRAME);
    place.set(pose.x, ground.height(pose.x, pose.z), pose.z);
    walker.step(FRAME, place, pose.yaw, pose.speed);
    const feet = FEET.map((name) => walker.point(name));
    const over = feet.map((p, i) => p.y - ground.height(p.x, p.z) - heightOf(FEET[i]!));
    deepest = Math.min(deepest, ...over);
    if (before) {
      // Over a flat floor a foot is down when it is low; elsewhere the controller is asked.
      const down = (i: number) => (uneven ? walker.motion.planted[i < 2 ? 0 : 1] : over[i]! < 0.02);
      const steps = feet.flatMap((p, i) =>
        down(i) ? [Math.hypot(p.x - before![i]!.x, p.z - before![i]!.z)] : [],
      );
      if (steps.length > 0) slides.push(Math.min(...steps) / FRAME);
    }
    before = feet;
    const joints = BODY.map((name) => walker.point(name).sub(place));
    history.push(joints);
    const [a, b] = [history.at(-3), history.at(-2)];
    if (a && b)
      joints.forEach((c, i) => {
        const bend = c.clone().add(a[i]!).addScaledVector(b[i]!, -2);
        jolt = Math.max(jolt, bend.length() / (FRAME * FRAME));
      });
  }
  const slide = slides.reduce((sum, value) => sum + value, 0) / Math.max(1, slides.length);
  return { slide, deepest, jolt };
}

describe.each(['male', 'female'] as const)('the %s body over a flat floor', (body) => {
  // The clips this replaced slid at 1.3 m/s at the player's speed, at 3.8 running and at 0.29 walking.
  it.each([
    ['straight', 1.4, 0.03],
    ['straight', 3.4, 0.26],
    ['straight', 5.8, 1.15],
    ['stops', 3.4, 0.24],
    ['corners', 3.4, 0.45],
    ['reverse', 3.4, 0.5],
  ] as const)('%s at %f m/s keeps its feet in place', async (route, speed, limit) => {
    const walk = measure(await createWalker(body), route, speed, 8);
    expect(walk.slide).toBeLessThan(limit);
    expect(walk.deepest).toBeGreaterThan(-0.025);
  });

  it('changes between standing, walking, jogging and running without a jump', async () => {
    const walk = measure(await createWalker(body), 'speeds', 3.4, 16);
    expect(walk.jolt).toBeLessThan(320);
  });

  it('turns on the spot with steps and ends up facing where it should', async () => {
    const walker = await createWalker(body);
    const place = new THREE.Vector3();
    const modes = new Set<string>();
    for (let frame = 0; frame < 90; frame += 1) {
      walker.step(FRAME, place, frame < 10 ? 0 : Math.PI / 2, 0);
      modes.add(walker.motion.mode);
    }
    expect(modes).toContain('turn');
    expect(walker.motion.mode).toBe('still');
    expect(Math.abs(walker.motion.bodyLag)).toBeLessThan(0.02);
    const [left, right] = [walker.point('LeftFoot'), walker.point('RightFoot')];
    // Facing +X, the left of the character is -Z.
    expect(right.z - left.z).toBeGreaterThan(0.1);
    expect(Math.abs((left.x + right.x) / 2)).toBeLessThan(0.1);
  });
});

describe('uneven ground', () => {
  const slope: Ground = { height: (_, z) => z * 0.25 };
  const stairs: Ground = { height: (_, z) => Math.max(0, Math.floor(z / 0.32)) * 0.15 };
  const rubble: Ground = {
    height: (x, z) => 0.04 * Math.sin(x * 5) + 0.04 * Math.cos(z * 4) + 0.05,
  };

  it.each([
    ['a slope', slope, -0.06],
    ['stairs', stairs, -0.17],
    ['rubble', rubble, -0.05],
  ] as const)('keeps the feet out of %s', async (_, ground, limit) => {
    const walk = measure(await createWalker('female', { ground }), 'straight', 1.4, 5, ground);
    expect(walk.deepest).toBeGreaterThan(limit);
    expect(walk.slide).toBeLessThan(0.2);
  });

  it('stands with both feet on a step and bends the higher knee', async () => {
    const step: Ground = { height: (x) => (x > 0 ? 0.16 : 0) };
    const walker = await createWalker('male', { ground: step });
    for (let frame = 0; frame < 60; frame += 1) walker.step(FRAME, new THREE.Vector3(), 0, 0);
    const [left, right] = [walker.point('LeftFoot'), walker.point('RightFoot')];
    expect(left.y - right.y).toBeCloseTo(0.16, 1);
    expect(right.y).toBeLessThan(0.11);
  });
});

describe('interruptions', () => {
  it('does not drag the feet after a teleport', async () => {
    const walker = await createWalker('female');
    const place = new THREE.Vector3();
    for (let frame = 0; frame < 40; frame += 1) {
      place.z += 3.4 * FRAME;
      walker.step(FRAME, place, 0, 3.4);
    }
    place.set(40, 0, -25);
    walker.step(FRAME, place, 0, 0);
    for (const foot of FEET) expect(walker.point(foot).distanceTo(place)).toBeLessThan(1);
  });

  it('gives the bones back exactly, however long it runs', async () => {
    const [walker, fresh] = [await createWalker('male'), await createWalker('male')];
    measure(walker, 'speeds', 3.4, 20);
    const place = new THREE.Vector3();
    for (let frame = 0; frame < 120; frame += 1) {
      walker.step(FRAME, place, 0, 0);
      fresh.step(FRAME, place, 0, 0);
    }
    // Offsets that were not undone would have added up over 600 frames.
    for (const name of ['Head', 'LeftHand', 'RightHand'])
      expect(walker.point(name).distanceTo(fresh.point(name))).toBeLessThan(0.06);
  });

  it('survives frames of no time and of half a second', async () => {
    const walker = await createWalker('female');
    const place = new THREE.Vector3();
    for (const delta of [0, 0.5, 0, 0.016, 0.5, 0.001]) {
      place.z += 3.4 * delta;
      walker.step(delta, place, 0, 3.4);
      for (const name of BODY)
        expect(walker.point(name).toArray().every(Number.isFinite)).toBe(true);
    }
  });

  it('stands in front of a wall instead of running against it', async () => {
    const walker = await createWalker('male');
    const place = new THREE.Vector3();
    for (let frame = 0; frame < 30; frame += 1) {
      place.z += 3.4 * FRAME;
      walker.step(FRAME, place, 0, 3.4);
    }
    expect(walker.motion.walking).toBe(true);
    for (let frame = 0; frame < 60; frame += 1) walker.step(FRAME, place, 0, 3.4);
    expect(walker.motion.mode).toBe('still');
  });

  it('does not turn around because a seat turned the character', async () => {
    const walker = await createWalker('male');
    const place = new THREE.Vector3();
    for (let frame = 0; frame < 20; frame += 1) walker.step(FRAME, place, 0, 0);
    walker.motion.pause();
    walker.step(FRAME, place, Math.PI, 0);
    expect(walker.motion.mode).toBe('still');
    expect(walker.motion.bodyLag).toBe(0);
  });

  it('hands the body over at once and starts again', async () => {
    const walker = await createWalker('male');
    measure(walker, 'straight', 3.4, 1);
    walker.motion.release(undefined);
    expect(walker.motion.walking).toBe(false);
    measure(walker, 'straight', 3.4, 1);
    expect(walker.motion.walking).toBe(true);
  });
});
