import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SpringBoneSystem, type SpringSettings } from './springBones';
import { effectiveMotionBudget, getWardrobeQuality } from './wardrobeQuality';
import { GRAPHICS_SETTINGS } from '../settings/GraphicsConfig';

const SETTINGS: SpringSettings = { stiffness: 1.5, drag: 0.35, gravity: 9.8, hitRadius: 0.01 };

function hangingChain(joints = 3, segment = 0.1) {
  const root = new THREE.Group();
  const bones: THREE.Bone[] = [];
  let parent: THREE.Object3D = root;
  for (let i = 0; i < joints; i += 1) {
    const bone = new THREE.Bone();
    if (i > 0) bone.position.set(0, -segment, 0);
    parent.add(bone);
    bones.push(bone);
    parent = bone;
  }
  root.updateMatrixWorld(true);
  return { root, bones, tip: new THREE.Vector3(0, -segment, 0) };
}

function swingAngle(bones: readonly THREE.Bone[]): number {
  const base = new THREE.Vector3();
  const tip = new THREE.Vector3();
  bones[0]!.getWorldPosition(base);
  bones[bones.length - 1]!.updateWorldMatrix(true, false);
  tip.set(0, -0.1, 0).applyMatrix4(bones[bones.length - 1]!.matrixWorld);
  return tip.sub(base).angleTo(new THREE.Vector3(0, -1, 0));
}

function runSway(system: SpringBoneSystem, root: THREE.Object3D, frames: number, delta: number) {
  for (let frame = 0; frame < frames; frame += 1) {
    const t = frame * delta;
    root.position.x = t < 0.5 ? t * 3 : 1.5; // accelerate sideways, then stop
    root.updateMatrixWorld(true);
    system.update(delta);
  }
}

describe('wardrobe quality tiers', () => {
  it('scales cost monotonically from Low to Ultra', () => {
    const tiers = GRAPHICS_SETTINGS.map(getWardrobeQuality);
    for (let i = 1; i < tiers.length; i += 1) {
      const previous = tiers[i - 1]!;
      const current = tiers[i]!;
      expect(current.garmentSegments).toBeGreaterThanOrEqual(previous.garmentSegments);
      expect(current.hairCardDensity).toBeGreaterThanOrEqual(previous.hairCardDensity);
      expect(current.springHz).toBeGreaterThanOrEqual(previous.springHz);
      expect(current.maxSimulatedCharacters).toBeGreaterThanOrEqual(
        previous.maxSimulatedCharacters,
      );
      expect(current.maxClothCharacters).toBeGreaterThanOrEqual(previous.maxClothCharacters);
    }
  });

  it('leaves the clothes on the bones on Low only', () => {
    const [low, ...others] = GRAPHICS_SETTINGS.map(getWardrobeQuality);
    expect(low!.cloth).toBeNull();
    for (const quality of others) expect(quality.cloth).not.toBeNull();
  });

  it('never lets adaptive quality exceed the preset ceiling', () => {
    for (const setting of GRAPHICS_SETTINGS) {
      const preset = getWardrobeQuality(setting);
      for (let level = 0; level <= 6; level += 1) {
        const budget = effectiveMotionBudget(setting, level);
        expect(budget.springHz).toBeLessThanOrEqual(preset.springHz);
        expect(budget.maxSimulatedCharacters).toBeLessThanOrEqual(preset.maxSimulatedCharacters);
        expect(budget.maxSimulatedCharacters).toBeGreaterThanOrEqual(1);
        expect(budget.maxClothCharacters).toBeLessThanOrEqual(preset.maxClothCharacters);
        expect(budget.simulationDistance).toBeLessThanOrEqual(preset.simulationDistance);
      }
      const base = effectiveMotionBudget(setting, 0);
      expect(base.maxSimulatedCharacters).toBe(preset.maxSimulatedCharacters);
    }
  });
});

describe('spring bones', () => {
  it('lags behind an acceleration, then settles back to rest', () => {
    const { root, bones, tip } = hangingChain();
    const system = new SpringBoneSystem([{ bones, tipOffset: tip, settings: SETTINGS }], [], 60);
    runSway(system, root, 24, 1 / 60); // mid-acceleration
    const lag = swingAngle(bones);
    expect(lag).toBeGreaterThan(0.05);
    runSway(system, root, 360, 1 / 60);
    expect(swingAngle(bones)).toBeLessThan(0.02);
  });

  it('is deterministic for the same input sequence', () => {
    const a = hangingChain();
    const b = hangingChain();
    const sa = new SpringBoneSystem(
      [{ bones: a.bones, tipOffset: a.tip, settings: SETTINGS }],
      [],
      30,
    );
    const sb = new SpringBoneSystem(
      [{ bones: b.bones, tipOffset: b.tip, settings: SETTINGS }],
      [],
      30,
    );
    runSway(sa, a.root, 90, 1 / 45);
    runSway(sb, b.root, 90, 1 / 45);
    const ta = sa.tails();
    const tb = sb.tails();
    ta.forEach((tail, i) => expect(tail.toArray()).toEqual(tb[i]!.toArray()));
  });

  it('uses a fixed step independent of the frame rate', () => {
    const { root, bones, tip } = hangingChain();
    const system = new SpringBoneSystem([{ bones, tipOffset: tip, settings: SETTINGS }], [], 60);
    root.updateMatrixWorld(true);
    expect(system.update(1 / 120)).toBe(0);
    expect(system.update(1 / 120)).toBe(1);
    // A hitch is capped instead of running hundreds of steps.
    expect(system.update(2)).toBeLessThanOrEqual(4);
  });

  it('ignores a NaN or infinite frame time instead of breaking for good', () => {
    const { root, bones, tip } = hangingChain();
    const system = new SpringBoneSystem([{ bones, tipOffset: tip, settings: SETTINGS }], [], 60);
    root.updateMatrixWorld(true);
    expect(system.update(Number.NaN)).toBe(0);
    expect(system.update(Number.POSITIVE_INFINITY)).toBe(0);
    expect(system.update(1 / 60)).toBe(1);
    for (const tail of system.tails()) expect(Number.isFinite(tail.x + tail.y + tail.z)).toBe(true);
  });

  it('keeps bone lengths and stays finite under violent motion', () => {
    const { root, bones, tip } = hangingChain(4, 0.08);
    const system = new SpringBoneSystem([{ bones, tipOffset: tip, settings: SETTINGS }], [], 60);
    for (let frame = 0; frame < 600; frame += 1) {
      root.position.set(Math.sin(frame * 0.9) * 0.4, Math.cos(frame * 1.7) * 0.3, 0);
      root.rotation.set(Math.sin(frame * 0.4) * 2, frame * 0.2, 0);
      root.updateMatrixWorld(true);
      system.update(1 / 60);
    }
    // update() shows a blend of the last two steps; step() leaves the newest pose.
    system.step(1 / 60);
    const positions = bones.map((bone) => bone.getWorldPosition(new THREE.Vector3()));
    for (const p of positions) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    const tails = system.tails();
    tails.forEach((tail, i) => {
      expect(Math.abs(tail.distanceTo(positions[i]!) - 0.08)).toBeLessThan(1e-4);
    });
  });

  it('pushes tails out of sphere colliders', () => {
    const { root, bones, tip } = hangingChain(3, 0.1);
    const blocker = new THREE.Object3D();
    blocker.position.set(0.02, -0.2, 0);
    root.add(blocker);
    root.updateMatrixWorld(true);
    const radius = 0.06;
    const system = new SpringBoneSystem(
      [{ bones, tipOffset: tip, settings: SETTINGS }],
      [{ object: blocker, offset: new THREE.Vector3(), radius }],
      60,
    );
    runSway(system, root, 120, 1 / 60);
    const center = blocker.getWorldPosition(new THREE.Vector3());
    for (const tail of system.tails()) {
      // The length constraint runs after the push, so allow a sub-millimetre overlap.
      expect(tail.distanceTo(center)).toBeGreaterThanOrEqual(radius + SETTINGS.hitRadius - 1e-3);
    }
  });

  it('re-seeds after a teleport instead of whipping', () => {
    const { root, bones, tip } = hangingChain();
    const system = new SpringBoneSystem([{ bones, tipOffset: tip, settings: SETTINGS }], [], 60);
    runSway(system, root, 10, 1 / 60);
    root.position.set(40, 0, 25);
    root.updateMatrixWorld(true);
    system.update(1 / 60);
    expect(swingAngle(bones)).toBeLessThan(0.01);
  });

  it('holds and restores the rest pose at 0 Hz and on dispose', () => {
    const { root, bones, tip } = hangingChain();
    const rest = bones.map((bone) => bone.quaternion.clone());
    const system = new SpringBoneSystem([{ bones, tipOffset: tip, settings: SETTINGS }], [], 60);
    runSway(system, root, 20, 1 / 60);
    expect(bones.some((bone, i) => bone.quaternion.angleTo(rest[i]!) > 1e-3)).toBe(true);
    system.setRate(0);
    bones.forEach((bone, i) => expect(bone.quaternion.angleTo(rest[i]!)).toBeLessThan(1e-6));
    system.setRate(60);
    runSway(system, root, 20, 1 / 60);
    system.dispose();
    bones.forEach((bone, i) => expect(bone.quaternion.angleTo(rest[i]!)).toBeLessThan(1e-6));
  });
});
