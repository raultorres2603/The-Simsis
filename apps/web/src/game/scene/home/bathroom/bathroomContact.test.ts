import {
  STARTER_HOME,
  STARTER_HOUSE,
  bathroomStand,
  getFurniture,
  pieceCentre,
  planBathroom,
  type BathroomStepId,
} from '@the-simsis/game-config';
import type { BathroomAct } from '@the-simsis/game-types';
import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { createArmRig } from '../../armRig';
import { createMallMaterials } from '../../mall/mallMaterials';
import { dropArms, loadRig } from '../../rig.testutil';
import { createWorkLayer } from '../../workLayer';
import { SHOWER, TOILET, TOILET_LID } from '../bathroomFixtures';
import { HomePalette } from '../HomeFurniture';
import { BathroomStage } from './BathroomStage';
import { LID } from './bathroomActs';
import { secondsAt } from '../activity/errandTimeline';
import { sprayImpact } from './water';

const RATE = 30;
const materials = createMallMaterials({ quality: 'basic', anisotropy: 1 });
const palette = new HomePalette(materials);
afterAll(() => {
  palette.dispose();
  materials.dispose();
});
const UP = new THREE.Vector3(0, 1, 0);
const HINGE_AXIS = new THREE.Vector3(1, 0, 0);

function stageOf(act: BathroomAct) {
  const item = STARTER_HOME.items.find(
    ({ sku }) => sku === (act === 'shower' ? 'shower' : 'toilet'),
  )!;
  const place = { ...STARTER_HOME, item, house: STARTER_HOUSE, isUsable: () => true };
  const plan = planBathroom(act, place, bathroomStand(item, STARTER_HOUSE)!, 0)!;
  const stage = new BathroomStage({
    plan,
    item,
    heading: 0,
    detail: 'low',
    palette,
    colors: { top: '#cc2233', bottom: '#223355', shoes: '#333333' },
  });
  const at = (id: BathroomStepId, share: number) => secondsAt(plan, id, share)!;
  const piece = getFurniture(item.sku)!;
  const { x, z, rotation } = pieceCentre(piece, item.at!);
  const point = (local: THREE.Vector3) =>
    local.applyAxisAngle(UP, rotation).add(new THREE.Vector3(x, 0, z));
  const halfZ = 'fixture' in piece.model ? piece.model.halfZ : 0;
  return { stage, at, point, halfZ };
}

function rigOf(file: string) {
  const outer = loadRig(file);
  const scene = outer.children[0]!;
  const anchor = new THREE.Group();
  anchor.add(outer);
  const arms = createArmRig(scene)!;
  const joint = (name: string) => scene.getObjectByName(`mixamorig${name}`)!;
  const position = (name: string) => joint(name).getWorldPosition(new THREE.Vector3());
  const layer = createWorkLayer(scene, arms, position('Hips').y);
  dropArms(scene);
  return {
    sample({ position, heading, lift, work }: ReturnType<BathroomStage['update']>['performance']) {
      layer.restore();
      arms.restore();
      anchor.position.set(position.x, lift ?? 0, position.z);
      anchor.rotation.y = heading;
      anchor.updateMatrixWorld(true);
      outer.position.y = -layer.advance(work, 1 / RATE);
      layer.apply(anchor);
    },
    position,
    palm: () => position('RightHand').lerp(position('RightHandMiddle1'), 0.85),
  };
}

const playTo = (stage: BathroomStage, rig: ReturnType<typeof rigOf>, end: number) => {
  for (let frame = 0; frame < end * RATE; frame += 1) {
    rig.sample(stage.update(frame / RATE).performance);
  }
  rig.sample(stage.update(end).performance);
};

function contactAt(step: BathroomStepId, halfZ: number): THREE.Vector3 {
  if (step === 'flush') return new THREE.Vector3(0, TOILET.button, -halfZ + TOILET.tankFromBack);
  if (step === 'tap-on') return new THREE.Vector3(0.08, SHOWER.tap.y, -halfZ + SHOWER.tap.z);
  // At the midpoint of opening or closing, the rendered lid is at half its angle.
  const pivot = new THREE.Vector3(...TOILET_LID.hinge);
  return new THREE.Vector3(...TOILET_LID.handle)
    .sub(pivot)
    .applyAxisAngle(HINGE_AXIS, TOILET_LID.motion.angle * 0.5)
    .add(pivot);
}

describe.each(['female.glb', 'male.glb'])('bathroom contacts (%s)', (file) => {
  it('rests the hips over the seat without lifting or sliding the ankles', () => {
    const { stage, at, point } = stageOf('pee-seated');
    const rig = rigOf(file);
    try {
      playTo(stage, rig, at('sit', 0));
      const feet = [rig.position('LeftFoot'), rig.position('RightFoot')];
      for (let time = at('sit', 0); time < at('rise', 1); time += 1 / RATE) {
        rig.sample(stage.update(time).performance);
        expect(rig.position('LeftFoot').distanceTo(feet[0]!)).toBeLessThan(0.06);
        expect(rig.position('RightFoot').distanceTo(feet[1]!)).toBeLessThan(0.06);
      }
      playTo(stage, rig, at('relieve', 0.5));
      const hip = rig.position('Hips');
      const bowl = point(new THREE.Vector3(0, TOILET.seat, TOILET.ahead));
      expect(hip.y - bowl.y).toBeCloseTo(0.105, 1);
      expect(Math.hypot(hip.x - bowl.x, hip.z - bowl.z)).toBeLessThan(0.09);
    } finally {
      stage.dispose();
    }
  });

  it.each([
    ['pee-standing', 'lift-lid', (LID.from + LID.to) / 2],
    ['pee-standing', 'close-lid', (LID.from + LID.to) / 2],
    ['pee-standing', 'flush', 0.56],
    ['shower', 'tap-on', 0.56],
  ] as const)('reaches %s %s', (act, step, share) => {
    const { stage, at, point, halfZ } = stageOf(act);
    const rig = rigOf(file);
    try {
      const time = at(step, share);
      playTo(stage, rig, time);
      expect(rig.palm().distanceTo(point(contactAt(step, halfZ)))).toBeLessThan(0.075);
    } finally {
      stage.dispose();
    }
  });
});

it('stops spray at the skin proxy and lets the surrounding drops reach the tray', () => {
  const body = { head: new THREE.Vector3(0, 1.65, 0), chest: new THREE.Vector3(0, 1.35, 0) };
  const ray = { x: 0, z: -0.045, dx: 0, dz: 0.3 };
  expect(sprayImpact(ray, body)).toBeGreaterThan(1.7);
  expect(sprayImpact({ ...ray, x: 0.15 }, body)).toBeGreaterThan(1.35);
  expect(sprayImpact({ ...ray, x: 0.35 }, body)).toBe(SHOWER.tray);
});
