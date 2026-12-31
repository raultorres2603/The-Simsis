import { STARTER_HOUSE, isBed, seatingObject } from '@the-simsis/game-config';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadBody, loadWorn } from '../../../makehuman/shipped.testutil';
import type { BodySex } from '../../../makehuman/wornCatalog';
import { createArmRig, type ArmRig } from '../../armRig';
import { BlanketShape, blanketSize, type BedKind } from '../../bedding/blanketShape';
import { pillowsOf } from '../../bedding/pillowShape';
import { createLyingLayer, type LyingLayer } from '../../lyingLayer';
import { BODY_VOLUMES, inWorld, skullOf, writeVolumes, type BedBody } from './bedBody';
import { BedPoses } from './bedPoses';

/** The skin and the pyjama of the shipped bodies against the mattress and the blanket (TASK-098). */

const HEIGHT = 1.75;
const PYJAMA = ['top-1800', 'bottom-1809'] as const;
/** One of so many vertices, and seconds between two looks at who sleeps: over a whole round of postures. */
const EVERY = 7;
const NIGHT = { seconds: 186, step: 4 } as const;
/** Metres into the mattress, that is soft: the most is the arm under who lies on their side. */
const SOFT = { moving: 0.1, asleep: 0.135 } as const;
/** Metres over the blanket: the hand that pulls it has its fingers round the edge. */
const OVER = { pulling: 0.05, asleep: 0.012 } as const;

/** Frames in which an elbow goes half round. */
const SETTLED = 10;

interface Sleeper {
  readonly meshes: readonly THREE.SkinnedMesh[];
  readonly holder: THREE.Group;
  readonly rig: ArmRig;
  readonly layer: LyingLayer;
}

async function sleeperOf(sex: BodySex): Promise<Sleeper> {
  const { scene } = await loadBody(sex);
  const own: THREE.SkinnedMesh[] = [];
  scene.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) own.push(object);
  });
  const skin = own.find(({ name }) => name === 'Body')!;
  const meshes = [skin];
  for (const id of PYJAMA) {
    const { geometry } = await loadWorn(id, sex);
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
    skin.parent!.add(mesh);
    mesh.bind(skin.skeleton, skin.bindMatrix);
    meshes.push(mesh);
  }
  const box = new THREE.Box3().setFromObject(scene);
  const holder = new THREE.Group().add(scene);
  holder.scale.setScalar(HEIGHT / (box.max.y - box.min.y));
  holder.updateMatrixWorld(true);
  const rig = createArmRig(scene)!;
  return { meshes, holder, rig, layer: createLyingLayer(scene, rig)! };
}

function forEachPoint(
  { meshes, holder, rig, layer }: Sleeper,
  body: BedBody,
  visit: (point: THREE.Vector3) => void,
) {
  // The looks are seconds apart: the elbows get to each one as they do in the frames between.
  for (let frame = 0; frame < SETTLED; frame += 1) {
    layer.restore();
    rig.restore();
    layer.apply(inWorld(body, new THREE.Matrix4(), 1));
  }
  holder.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  for (const mesh of meshes) {
    mesh.skeleton.update();
    const { count } = mesh.geometry.getAttribute('position');
    for (let i = 0; i < count; i += EVERY) {
      visit(mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld));
    }
  }
}

const bedOf = (kind: BedKind) =>
  kind === 'bed'
    ? STARTER_HOUSE.objects.find(isBed)!
    : seatingObject(
        'house',
        { id: 'double', kind, position: { x: 0, z: 0 }, rotation: 0 },
        [],
        STARTER_HOUSE.world.geometry,
      );

const SHARES = Array.from({ length: 21 }, (_, i) => i / 20);
const NIGHT_SECONDS = Array.from(
  { length: Math.ceil(NIGHT.seconds / NIGHT.step) },
  (_, i) => i * NIGHT.step,
);

describe.each(['female', 'male'] as const)('a %s body in bed', (sex) => {
  let sleeper: Sleeper;
  beforeAll(async () => {
    sleeper = await sleeperOf(sex);
  });

  describe.each(['bed', 'doubleBed'] as const)('%s', (kind) => {
    const poses = new BedPoses(kind, bedOf(kind), 0);
    const size = blanketSize(kind, 'high');

    /** The shortest way out of the mattress, by its top or by its side. */
    const depthOf = ({ x, y, z }: THREE.Vector3) =>
      Math.abs(x) < 1 && y > 0.2 ? Math.min(size.surface - y, size.half - Math.abs(z)) : 0;

    const deepest = (body: BedBody) => {
      let depth = 0;
      forEachPoint(sleeper, body, (point) => {
        depth = Math.max(depth, depthOf(point));
      });
      return depth;
    };

    const shape = new BlanketShape(size);
    const coarse = new BlanketShape(blanketSize(kind, 'low'));
    const volumes = new Float32Array(BODY_VOLUMES * 8);
    /** How far the body comes through the blanket, where the blanket is. */
    const through = (body: BedBody, edgeAt: (column: number) => number, cover = shape) => {
      writeVolumes(body, volumes);
      cover.update(volumes, edgeAt);
      let most = 0;
      forEachPoint(sleeper, body, ({ x, y, z }) => {
        // The neck and the head are out of it.
        if (x < -0.5 || x > size.foot || Math.abs(z) > size.half) return;
        const column = (x - size.head) / (size.foot - size.head);
        if (z < edgeAt(column) - 0.02) most = Math.max(most, y - cover.topAt(x, z));
      });
      return most;
    };

    it('does not go into the mattress while they lie down', () => {
      for (const t of SHARES) {
        expect(deepest(poses.sit(t)), `sit ${t}`).toBeLessThan(SOFT.moving);
        expect(deepest(poses.legsUp(t)), `legs up ${t}`).toBeLessThan(SOFT.moving);
        expect(deepest(poses.cover(t)), `cover ${t}`).toBeLessThan(SOFT.moving);
      }
    });

    it('rests on the mattress in every posture of the night', () => {
      for (const seconds of NIGHT_SECONDS) {
        const depth = deepest(poses.asleep(seconds).body);
        expect(depth, `asleep ${seconds}`).toBeLessThan(SOFT.asleep);
        expect(depth, `floats at ${seconds}`).toBeGreaterThan(0);
      }
    });

    it('has the head on the near pillow all night', () => {
      const { x, z, along, across } = pillowsOf(kind).at(-1)!;
      for (const seconds of NIGHT_SECONDS) {
        const skull = skullOf(poses.asleep(seconds).body);
        expect(Math.abs(skull.x - x), `along at ${seconds}`).toBeLessThan(along);
        expect(Math.abs(skull.z - z), `across at ${seconds}`).toBeLessThan(across - 0.03);
      }
    });

    it.each([
      ['Low', coarse],
      ['High', shape],
    ])('stays under the blanket of %s', (_tier, cover) => {
      for (const t of SHARES) {
        const most = through(poses.cover(t), (column) => poses.edgeAt(t, column), cover);
        expect(most, `cover ${t}`).toBeLessThan(OVER.pulling);
      }
      for (const seconds of NIGHT_SECONDS) {
        const { body } = poses.asleep(seconds);
        const most = through(body, (column) => poses.edgeAt(1, column), cover);
        expect(most, `asleep ${seconds}`).toBeLessThan(OVER.asleep);
      }
    });

    it('has a blanket that never goes into the bed', () => {
      for (const t of SHARES) {
        writeVolumes(poses.cover(t), volumes);
        shape.update(volumes, (column) => poses.edgeAt(t, column));
        for (let at = 0; at < shape.places.length; at += 3) {
          const point = new THREE.Vector3().fromArray(shape.places, at);
          expect(depthOf(point), `cover ${t}`).toBeLessThan(0.005);
        }
      }
    });
  });
});

describe('how the body moves in bed', () => {
  const poses = new BedPoses('bed', bedOf('bed'), 0);
  const TICK = 1 / 30;
  /** Radians and metres in one frame. */
  const MOST = { turn: 0.16, move: 0.09 } as const;

  const expectSmooth = (seconds: number, bodyAt: (t: number) => BedBody, name: string) => {
    let before = bodyAt(0);
    for (let time = TICK; time <= seconds; time += TICK) {
      const now = bodyAt(time / seconds);
      expect(now.hips.distanceTo(before.hips), `${name} ${time}`).toBeLessThan(MOST.move);
      for (const part of ['pelvis', 'chest', 'head'] as const) {
        const turned = now[part].angleTo(before[part]);
        expect(turned, `${name} ${part} ${time}`).toBeLessThan(MOST.turn);
      }
      before = now;
    }
  };

  it('never jumps', () => {
    expectSmooth(1.4, (t) => poses.sit(t), 'sit');
    expectSmooth(2.2, (t) => poses.legsUp(t), 'legs up');
    expectSmooth(4, (t) => poses.cover(t), 'cover');
    expectSmooth(NIGHT.seconds, (t) => poses.asleep(t * NIGHT.seconds).body, 'asleep');
  });

  it('goes from each step to the next where it was', () => {
    const pairs = [
      [poses.sit(1), poses.legsUp(0)],
      [poses.legsUp(1), poses.cover(0)],
      [poses.cover(1), poses.asleep(0).body],
    ] as const;
    for (const [end, start] of pairs) {
      expect(end.hips.distanceTo(start.hips)).toBeLessThan(0.01);
      expect(end.chest.angleTo(start.chest)).toBeLessThan(0.02);
    }
  });

  it('does not turn as a block: the hips and the chest lie down at different moments', () => {
    const [start, end] = [poses.legsUp(0), poses.legsUp(1)];
    const share = (part: 'pelvis' | 'chest', t: number) =>
      poses.legsUp(t)[part].angleTo(start[part]) / end[part].angleTo(start[part]);
    const apart = SHARES.map((t) => Math.abs(share('pelvis', t) - share('chest', t)));
    expect(Math.max(...apart)).toBeGreaterThan(0.1);
  });

  it('breathes, and lies on the back and on both sides', () => {
    const night = NIGHT_SECONDS.map((seconds) => poses.asleep(seconds));
    const breaths = night.map(({ breath }) => breath);
    expect(Math.max(...breaths) - Math.min(...breaths)).toBeGreaterThan(0.003);
    // Which way the chest looks: 1 up, and across the bed on a side.
    const looks = night.map(({ body }) => new THREE.Vector3(0, 0, 1).applyQuaternion(body.chest));
    expect(Math.max(...looks.map(({ y }) => y))).toBeGreaterThan(0.9);
    expect(Math.max(...looks.map(({ z }) => z))).toBeGreaterThan(0.7);
    expect(Math.min(...looks.map(({ z }) => z))).toBeLessThan(-0.7);
  });
});
