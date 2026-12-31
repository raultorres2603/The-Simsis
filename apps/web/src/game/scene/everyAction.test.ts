import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createArmRig } from './armRig';
import { EVERY_ACTION } from './everyAction.testutil';
import { createJointAudit, wentRound, type Bend } from './jointAudit.testutil';
import { createLyingLayer } from './lyingLayer';
import { createMealLayer } from './mealLayer';
import { createWalker } from './motion/motionRig.testutil';
import { createWorkLayer } from './workLayer';

/** The scene is capped at 30 frames a second. */
const RATE = 30;
/** Frames that the layers take to get to the first posture. */
const SETTLED = 3;
const STILL = new THREE.Vector3();
const NO_MEAL = {
  itemId: null,
  meal: null,
  stage: 'none',
  stageSeconds: 0,
  spot: null,
  hidden: false,
  waving: false,
  castShadow: false,
} as const;

/**
 * Degrees that a person can do, of the finished posture: after the clip, the hands, the meal and the bed. The
 * recorded clips let an arm hang almost straight, so an elbow may open here to 0 and not only to the 5 of a reach.
 */
const LIMITS: Readonly<Record<string, readonly [number, number]>> = {
  raise: [0, 160],
  behind: [-180, 50],
  armTwist: [-80, 70],
  elbow: [0, 145],
  wristBend: [-70, 70],
  wristSide: [-20, 30],
  hip: [-20, 115],
  hipSide: [-40, 40],
  knee: [0, 140],
  headTurn: [-70, 70],
};
/** For rounding, in degrees. */
const MARGIN = 1;
/** Degrees that an elbow or a knee goes round its limb in a frame. More is a jump to the other side. */
const MOST_ROUND = 45;
/** Metres that a joint of a hand may be in the solids of the body, for rounding. */
const TOUCH = 0.001;

/** Steps the layers of an action like the avatar does and calls `see` after each frame. */
async function play(
  sex: 'male' | 'female',
  open: (typeof EVERY_ACTION)[number][1],
  see: (audit: ReturnType<typeof createJointAudit>, seconds: number) => void,
): Promise<void> {
  const walker = await createWalker(sex);
  const { outer } = walker;
  const scene = outer.children[0]!;
  const audit = createJointAudit(scene);
  const rig = createArmRig(scene)!;
  const meal = createMealLayer(scene, rig);
  const work = createWorkLayer(scene, rig, walker.point('Hips').y);
  const lying = createLyingLayer(scene, rig)!;
  const anchor = new THREE.Group().add(outer);
  const script = open();
  const delta = 1 / RATE;
  for (let frame = 0; frame <= script.seconds * RATE; frame += 1) {
    const { performance, meal: eating } = script.at(frame / RATE);
    const doing = performance?.work ?? null;
    lying.restore();
    meal.restore();
    work.restore();
    walker.step(delta, STILL, 0, 0);
    if (performance) {
      const { position, heading, lift = 0 } = performance;
      anchor.position.set(position.x, lift, position.z);
      anchor.rotation.y = heading;
    }
    outer.position.y = -work.advance(doing, delta);
    anchor.updateMatrixWorld(true);
    meal.apply({ ...NO_MEAL, delta, ...eating });
    work.apply(anchor);
    lying.apply(doing?.lying?.pose ?? null);
    anchor.updateMatrixWorld(true);
    if (frame >= SETTLED) see(audit, frame / RATE);
  }
  script.dispose();
}

describe.each(['male', 'female'] as const)('every action of the game (%s)', (sex) => {
  it.each(EVERY_ACTION)(
    '%s: only postures that a person has',
    async (_name, open) => {
      const faults = new Set<string>();
      const before = new Map<string, Bend | null>();
      await play(sex, open, (audit, seconds) => {
        const fault = (what: string, value: number): void => {
          if (faults.size < 5) faults.add(`${what} ${value.toFixed(3)} at ${seconds.toFixed(2)} s`);
        };
        for (const [joint, value] of Object.entries(audit.read())) {
          const [least, most] = LIMITS[joint.replace(/Left|Right/, '')]!;
          if (!(value >= least - MARGIN && value <= most + MARGIN)) fault(joint, value);
        }
        for (const [where, depth] of Object.entries(audit.handDepth()))
          if (depth > TOUCH) fault(`a hand in the ${where}`, depth);
        for (const side of ['Left', 'Right'] as const)
          for (const limb of ['arm', 'leg'] as const) {
            const now = audit.bendOf(side, limb);
            const last = before.get(side + limb);
            if (now && last && wentRound(last, now) > MOST_ROUND)
              fault(`${side} ${limb} goes round`, wentRound(last, now));
            before.set(side + limb, now);
          }
      });
      expect([...faults]).toEqual([]);
    },
    60_000,
  );
});
