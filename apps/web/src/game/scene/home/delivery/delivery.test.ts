import {
  FURNITURE,
  GREETING_SECONDS,
  STARTER_HOME,
  deliveryPlan,
  getFurniture,
  pieceCentre,
  type DeliveryJob,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { boundsOf, type SlotGeometries } from '../../mall/geometryKit';
import { doorOpening } from '../FrontDoor';
import { AssemblyStages } from '../assembly/AssemblyStages';
import { PieceLibrary, disposeHomeGeometries } from '../homeGeometry';
import { JobProps } from './JobProps';
import { buildPlaceMarks } from './PlaceMarks';
import { Hands } from './hands';
import { CLOSED, Carton, FOLDED_HEIGHT } from './carton';
import { jobMoment, openingAt, unrolledAt } from './jobTimeline';
import { packageOf } from './packages';

const library = new PieceLibrary('low');
const material = new THREE.MeshBasicMaterial();
afterAll(() => {
  library.dispose();
  material.dispose();
});

/** Every piece of the starter flat, as if it had just been bought. */
const { jobs } = deliveryPlan(
  STARTER_HOME,
  STARTER_HOME.items.map((item) => item.id),
);
const jobOf = (id: string) => jobs.find((job) => job.itemId === id)!;
const packed = (sku: string) => {
  const piece = getFurniture(sku)!;
  const geometries = library.single(piece);
  const bounds = boundsOf(geometries as SlotGeometries);
  disposeHomeGeometries(geometries);
  return packageOf(piece, bounds);
};
const kit = { library, palette: { get: () => material } } as never;
const propsOf = (job: DeliveryJob, isFree: () => boolean = () => true) =>
  new JobProps({
    job,
    item: STARTER_HOME.items.find((item) => item.id === job.itemId)!,
    stages: new AssemblyStages({ kit, cardboard: material, detail: 'low' }, STARTER_HOME),
    piece: getFurniture(job.sku)!,
    kit,
    cardboard: material,
    detail: 'low',
    isFree,
  });

describe('where a worker is', () => {
  it('never jumps, from the landing to the piece and back', () => {
    for (const job of jobs) {
      const first = job.worker === 0 && job.startsAt < 5;
      let before = jobMoment(job, job.startsAt, first);
      for (let time = job.startsAt; time <= job.goneAt; time += 0.05) {
        const now = jobMoment(job, time, first);
        const step = Math.hypot(
          now.position.x - before.position.x,
          now.position.z - before.position.z,
        );
        expect(step, `${job.itemId} at ${time}`).toBeLessThan(0.12);
        before = now;
      }
    }
  });

  it('is out of sight before coming in and after leaving', () => {
    const job = jobOf('house-sofa');
    expect(jobMoment(job, job.startsAt - 1, false).hidden).toBe(true);
    expect(jobMoment(job, job.goneAt, false)).toMatchObject({ stage: 'gone', hidden: true });
    expect(jobMoment(job, job.opensAt + 1, false)).toMatchObject({
      stage: 'unpacking',
      hidden: false,
      speed: 0,
    });
  });

  it('greets first, just inside the open door, and goes back for the load', () => {
    const [job] = jobs;
    const at = (time: number) => jobMoment(job!, time, true);
    expect(at(0).position.z).toBeLessThan(-3.25);
    expect(at(2.2)).toMatchObject({ stage: 'greeting', hidden: false, speed: 0 });
    expect(at(2.2).position.z).toBeGreaterThan(-3.1);
    expect(at(GREETING_SECONDS - 0.01).position.z).toBeLessThan(-3.9);
    expect(at(GREETING_SECONDS + 0.2).stage).toBe('carrying');
  });
});

describe('greeting', () => {
  it('raises the right hand over the shoulder, and moves it', () => {
    const hands = new Hands();
    const at = [1.7, 1.85].map((seconds) => {
      hands.reset();
      hands.wave(seconds);
      const pose = hands.pose()!;
      expect(pose.left).toBeNull();
      expect(pose.crouch).toBe(0);
      expect(pose.right!.wrist.y).toBeGreaterThan(1.55);
      return pose.right!.wrist.x;
    });
    expect(Math.abs(at[0]! - at[1]!)).toBeGreaterThan(0.05);
  });
});

describe('the front door', () => {
  it('opens for the greeting and closes behind the last worker', () => {
    expect([null, 0, 1.1, 60, 61].map((time) => doorOpening(time, 60))).toEqual([0, 0, 1, 1, 0]);
  });
});

describe('opening a box', () => {
  it('goes step by step and ends with everything open', () => {
    for (const sku of ['fridge-white', 'kitchen-wall-unit']) {
      const piece = getFurniture(sku)!;
      expect(openingAt(piece, 0)).toMatchObject({ cut: 0, flaps: [0, 0, 0, 0], fold: 0 });
      const half = openingAt(piece, 0.3);
      expect(half.cut).toBe(1);
      expect(half.flaps[0]).toBeGreaterThan(half.flaps[3]);
      expect(half.fold).toBe(0);
      const end = openingAt(piece, 1);
      expect(end).toMatchObject({ flaps: [1, 1, 1, 1], foam: 1, fold: 1, gather: 1 });
      expect(end.lift).toBe(sku === 'kitchen-wall-unit' ? 1 : 0);
    }
    expect([unrolledAt(0), unrolledAt(1)]).toEqual([0, 1]);
  });

  it('is a closed box, then one with its flaps out, then a pile on the floor', () => {
    const carton = new Carton(new THREE.Vector3(0.8, 1.2, 0.6));
    const size = () => {
      carton.geometry.computeBoundingBox();
      return carton.geometry.boundingBox!.getSize(new THREE.Vector3());
    };
    carton.pose(CLOSED);
    expect(
      size()
        .toArray()
        .map((side) => Number(side.toFixed(2))),
    ).toEqual([0.8, 1.2, 0.6]);
    carton.pose({ flaps: [1, 1, 1, 1], fold: 0 });
    expect(size().y).toBeGreaterThan(1.4);
    expect(size().x).toBeGreaterThan(1);
    carton.pose({ flaps: [1, 1, 1, 1], fold: 1 });
    expect(carton.rim(1)).toBeCloseTo(FOLDED_HEIGHT);
    expect(size().y).toBeLessThan(0.45);
    // The folded walls hardly leave the place of the piece.
    expect(size().z).toBeLessThan(1);
    carton.dispose();
  });
});

describe('how each piece travels', () => {
  it('goes through the door, whatever it is', () => {
    for (const { sku, layer } of FURNITURE) {
      const { carrySize, size, fit, kind } = packed(sku);
      expect(kind).toBe(layer === 'rug' ? 'roll' : 'box');
      if (kind === 'roll') continue;
      expect(carrySize.x, sku).toBeLessThanOrEqual(0.81);
      expect(carrySize.y, sku).toBeLessThanOrEqual(2.01);
      expect(carrySize.z, sku).toBeLessThanOrEqual(0.86);
      // Turned, it is the same box.
      expect(size.x * size.y * size.z).toBeCloseTo(carrySize.x * carrySize.y * carrySize.z);
      expect(Math.max(fit.x, fit.y, fit.z), sku).toBeLessThan(1.001);
    }
  });

  it('takes the hand truck for appliances and for what is heavy', () => {
    const byHand = (sku: string) => packed(sku).byHand;
    for (const sku of ['fridge-white', 'microwave', 'television', 'sofa-grey', 'wardrobe']) {
      expect(byHand(sku), sku).toBe(false);
    }
    for (const sku of ['dining-chair', 'table-lamp', 'nightstand', 'rug-large']) {
      expect(byHand(sku), sku).toBe(true);
    }
    expect(packed('microwave').foam).toBe(true);
    expect(packed('nightstand').foam).toBe(false);
  });
});

describe('what a worker handles', () => {
  /** World box of what can be seen of the props. */
  const seen = (props: JobProps) => {
    const box = new THREE.Box3();
    props.group.updateMatrixWorld(true);
    props.group.traverseVisible((object) => {
      if (object instanceof THREE.Mesh) box.expandByObject(object);
    });
    return box;
  };

  it('leaves each piece exactly where the home draws it', () => {
    for (const { id, sku, at } of STARTER_HOME.items) {
      const job = jobOf(id);
      const props = propsOf(job);
      props.update(jobMoment(job, job.installedAt - 0.001, false));
      props.group.updateMatrixWorld(true);
      const content = (props as unknown as { content: THREE.Group }).content;
      const origin = content.children[0]!.getWorldPosition(new THREE.Vector3());
      const { x, z } = pieceCentre(getFurniture(sku)!, at!);
      expect(
        content.getWorldScale(new THREE.Vector3()).distanceTo(new THREE.Vector3(1, 1, 1)),
        id,
      ).toBeLessThan(0.02);
      expect(Math.hypot(origin.x - x, origin.z - z), id).toBeLessThan(0.02);
      const raised = getFurniture(sku)!.layer === 'wall' ? 0 : job.box.y;
      expect(Math.abs(origin.y - raised), id).toBeLessThan(0.03);
      props.dispose();
    }
  });

  it('keeps everything over the floor and the hands within reach, at every moment', () => {
    for (const id of [
      'house-fridge',
      'house-sofa',
      'house-hood',
      'house-rug',
      'house-bedside-lamp',
    ]) {
      const job = jobOf(id);
      const props = propsOf(job);
      for (let time = job.startsAt; time < job.goneAt; time += 0.4) {
        const moment = jobMoment(job, time, false);
        const pose = props.update(moment);
        // Nothing is left of the wrapping of a rug.
        if (moment.hidden || (id === 'house-rug' && moment.stage === 'leaving')) continue;
        const box = seen(props);
        expect(box.isEmpty(), `${id} at ${time}`).toBe(false);
        expect(box.min.y, `${id} at ${time}`).toBeGreaterThan(-0.12);
        for (const hand of [pose?.left, pose?.right]) {
          if (!hand) continue;
          expect(hand.wrist.toArray().every(Number.isFinite)).toBe(true);
          expect(hand.wrist.y).toBeGreaterThan(0.2);
        }
      }
      props.dispose();
    }
  });

  it('is put away while the worker is outside', () => {
    const job = jobOf('house-fridge');
    const props = propsOf(job);
    expect(props.update(jobMoment(job, job.goneAt + 1, false))).toBeNull();
    expect(props.group.visible).toBe(false);
    props.dispose();
  });
});

describe('the tape on the floor', () => {
  it('marks what stands on it, and nothing else', () => {
    const at = { x: 30, z: 10, rotation: 0 };
    const marks = buildPlaceMarks([
      { id: 'a', sku: 'plant', at, paidCoins: 1 },
      { id: 'b', sku: 'microwave', at, paidCoins: 1 },
      { id: 'c', sku: 'plant', at: null, paidCoins: 1 },
    ])!;
    marks.computeBoundingBox();
    expect(marks.boundingBox!.min.x).toBeCloseTo(2.52);
    expect(marks.boundingBox!.max.x).toBeCloseTo(3.23);
    marks.dispose();
    expect(buildPlaceMarks([{ id: 'b', sku: 'microwave', at, paidCoins: 1 }])).toBeNull();
  });
});
