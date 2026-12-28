import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createHandTarget } from '../armRig';
import { HandPath, reachSeconds } from './handPath';

const FRAME = 1 / 30;

const at = (x: number, y: number, z: number) => {
  const target = createHandTarget();
  target.wrist.set(x, y, z);
  return target;
};

describe('the way of a hand (TASK-090)', () => {
  it('leaves slowly, gets there in the time of a reach and stops without a jolt', () => {
    const path = new HandPath();
    path.follow(at(0, 1, 0.3), FRAME);
    const goal = at(0.3, 1.2, 0.6);
    const seconds = reachSeconds(goal.wrist.distanceTo(new THREE.Vector3(0, 1, 0.3)));
    const steps: number[] = [];
    for (let time = 0; time < seconds + 0.1; time += FRAME) {
      const last = path.shown.wrist.clone();
      path.follow(goal, FRAME);
      steps.push(path.shown.wrist.distanceTo(last));
    }
    const fastest = Math.max(...steps);
    expect(steps[0]).toBeLessThan(fastest / 3);
    expect(steps.at(-4)).toBeLessThan(fastest / 3);
    expect(path.isThere).toBe(true);
    expect(path.shown.wrist.distanceTo(goal.wrist)).toBeLessThan(1e-6);
  });

  it('stays on what it holds, however that moves', () => {
    const path = new HandPath();
    for (let time = 0; time < 2; time += FRAME) {
      const target = at(Math.sin(time * 3) * 0.2, 1 + time * 0.1, 0.4);
      path.follow(target, FRAME);
      expect(path.shown.wrist.distanceTo(target.wrist), `${time}`).toBeLessThan(1e-6);
    }
  });

  it('changes its mind on the way without a jump', () => {
    const path = new HandPath();
    path.follow(at(0, 1, 0.3), FRAME);
    const steps: THREE.Vector3[] = [];
    for (let frame = 0; frame < 40; frame += 1) {
      const last = path.shown.wrist.clone();
      path.follow(frame < 6 ? at(0.4, 1, 0.3) : at(0, 1.3, 0.3), FRAME);
      steps.push(path.shown.wrist.clone().sub(last));
    }
    for (let frame = 1; frame < steps.length; frame += 1) {
      expect(steps[frame]!.distanceTo(steps[frame - 1]!), `${frame}`).toBeLessThan(0.03);
    }
  });

  it('turns the palm over on the way', () => {
    const path = new HandPath();
    path.follow(at(0, 1, 0.3), FRAME);
    const goal = at(0, 1, 0.3);
    goal.palm.set(0, 1, 0);
    let last = path.shown.palm.clone();
    for (let frame = 0; frame < 30; frame += 1) {
      path.follow(goal, FRAME);
      expect(path.shown.palm.angleTo(last)).toBeLessThan(0.6);
      last = path.shown.palm.clone();
    }
    expect(last.angleTo(goal.palm)).toBeLessThan(0.01);
  });
});
