import type { AvatarAppearance } from '@the-simsis/game-types';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { BODY_VERTEX_COUNT, coveredBody, sinkSkin } from '../makehuman/bodyCoverage';
import { loadBody, loadCloth, loadWorn } from '../makehuman/shipped.testutil';
import { clothPath, type BodySex } from '../makehuman/wornCatalog';
import { registerResource, resetResourcesForTests } from '../makehuman/wornLoader';
import { WornOutfit } from '../makehuman/wornOutfit';
import type { BodyRig, RigBone } from '../wardrobe/bodyRig';
import { getWardrobeQuality } from '../wardrobe/wardrobeQuality';
import type { ClothFrame, ClothPart } from './clothPart';

/** The shipped skirts on the shipped bodies, posed by their bones. */

const SKIRT = 'bottom-1727';
const FRAME = 1 / 60;
const STANDING: ClothFrame = { delta: FRAME, support: 'feet', ground: 0 };

afterEach(resetResourcesForTests);

async function dressed(sex: BodySex) {
  const { scene, rig } = await loadBody(sex);
  // The game draws a character in metres.
  const world = new THREE.Group().add(scene);
  const size = scene.scale.x * rig.reference.getWorldScale(new THREE.Vector3()).x;
  world.scale.setScalar(1 / (rig.unitsPerMetre * (size || 1)));
  const wear = (cloth = getWardrobeQuality('high').cloth) =>
    new WornOutfit({
      scene,
      rig,
      appearance: {
        characterModel: sex === 'male' ? 'remy' : 'kate',
        skinTone: 0,
      } as AvatarAppearance,
      looks: [{ slot: 'bottom', asset: SKIRT, covers: ['bottom'] }],
      castShadow: true,
      cloth,
    });
  const matrices = () => {
    world.updateMatrixWorld(true);
    rig.skeleton.update();
    return rig.skeleton.boneMatrices!;
  };
  return { rig, wear, matrices };
}

/** Turns a joint about the axis across the body, in radians. */
function bend(rig: BodyRig, joint: RigBone, angle: number): void {
  const bone = rig.skeleton.bones[rig.boneIndex.get(joint)!]!;
  const across = new THREE.Vector3(1, 0, 0);
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.premultiply(
    new THREE.Quaternion().setFromAxisAngle(across.applyQuaternion(parent.invert()), angle),
  );
}

/** Rows at the waistband that are held to the bones, inside capsules that are rounder than a body. */
const HELD_ROWS = 3;

/** The deepest that a loose particle is inside a capsule of the body, in metres. */
function deepest(view: ReturnType<ClothPart['view']>): number {
  const [point, a, b, near] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  const line = new THREE.Line3();
  let most = 0;
  for (let i = HELD_ROWS * view.size.columns * 3; i < view.drawn.length; i += 3) {
    point.fromArray(view.drawn, i);
    for (let c = 0; c < view.capsules.length; c += 8) {
      line.set(a.fromArray(view.capsules, c), b.fromArray(view.capsules, c + 4));
      const t = line.closestPointToPointParameter(point, true);
      const radius = THREE.MathUtils.lerp(view.capsules[c + 3]!, view.capsules[c + 7]!, t);
      most = Math.max(most, radius - line.at(t, near).distanceTo(point));
    }
  }
  return most;
}

describe.each(['female', 'male'] as const)('a long skirt on the %s body', (sex) => {
  it('stays out of the legs while they swing, sleeps when they stop and wakes with them', async () => {
    const { rig, wear, matrices } = await dressed(sex);
    await loadWorn(SKIRT, sex);
    loadCloth(SKIRT, sex);
    const outfit = wear();
    const [cloth] = outfit.cloths;
    // The first frame only puts the cloth in its place.
    cloth!.update(matrices(), STANDING, 1);
    for (let i = 0; i < 90; i += 1) {
      const swing = Math.cos((i / 45) * Math.PI) * 0.05;
      bend(rig, 'LeftUpLeg', swing);
      bend(rig, 'RightUpLeg', -swing);
      expect(cloth!.update(matrices(), STANDING, 1)).toBeGreaterThan(0);
      for (const part of cloth!.shownParts) {
        expect(part.view().drawn.every(Number.isFinite)).toBe(true);
        expect(deepest(part.view())).toBeLessThan(0.012);
      }
    }
    let steps = 1;
    for (let i = 0; i < 600 && steps > 0; i += 1) steps = cloth!.update(matrices(), STANDING, 1);
    expect(steps).toBe(0);
    bend(rig, 'LeftUpLeg', -0.2);
    expect(cloth!.update(matrices(), STANDING, 1)).toBeGreaterThan(0);
    outfit.dispose();
  });

  it('lies on the thighs of who sits, and hangs from the knees', async () => {
    const { rig, wear, matrices } = await dressed(sex);
    await loadWorn(SKIRT, sex);
    loadCloth(SKIRT, sex);
    const outfit = wear();
    const [cloth] = outfit.cloths;
    for (let i = 0; i < 240; i += 1) {
      for (const side of ['Left', 'Right'] as const) {
        if (i >= 60) break;
        bend(rig, `${side}UpLeg`, -Math.PI / 2 / 60);
        bend(rig, `${side}Leg`, Math.PI / 2 / 60);
      }
      cloth!.update(matrices(), { ...STANDING, support: i < 40 ? 'feet' : 'seat' }, 1);
    }
    const [part] = cloth!.shownParts;
    const { drawn } = part!.view();
    expect(deepest(part!.view())).toBeLessThan(0.012);
    const at = (joint: RigBone) =>
      rig.skeleton.bones[rig.boneIndex.get(joint)!]!.getWorldPosition(new THREE.Vector3());
    const knee = at('LeftLeg');
    const heights = Array.from({ length: drawn.length / 3 }, (_, i) => ({
      y: drawn[i * 3 + 1]!,
      ahead: drawn[i * 3 + 2]! - at('LeftUpLeg').z,
    }));
    const onLap = heights.filter(({ ahead }) => ahead > 0.15 && ahead < knee.z - 0.1);
    expect(Math.max(...onLap.map(({ y }) => y))).toBeGreaterThan(knee.y);
    expect(Math.min(...heights.map(({ y }) => y))).toBeLessThan(knee.y - 0.15);
    expect(Math.min(...heights.map(({ y }) => y))).toBeGreaterThan(-0.01);
    outfit.dispose();
  });

  it('gets over numbers that are not numbers', async () => {
    const { wear, matrices } = await dressed(sex);
    await loadWorn(SKIRT, sex);
    loadCloth(SKIRT, sex);
    const outfit = wear();
    const [cloth] = outfit.cloths;
    cloth!.update(matrices(), STANDING, 1);
    cloth!.update(matrices().slice().fill(Number.NaN), STANDING, 1);
    for (let i = 0; i < 4; i += 1) cloth!.update(matrices(), STANDING, 1);
    for (const part of cloth!.shownParts)
      expect(part.view().drawn.every(Number.isFinite)).toBe(true);
    outfit.dispose();
  });

  it('stays on its bones, with the same skin hidden, when its cloth is of another mesh', async () => {
    const { rig, wear } = await dressed(sex);
    await loadWorn(SKIRT, sex);
    const drawnSkin = () => rig.reference.geometry.getIndex()!.count;
    const still = wear(null);
    const usual = drawnSkin();
    still.dispose();
    const file = loadCloth(SKIRT, sex);
    registerResource(clothPath(SKIRT, sex)!, { ...file, vertexCount: file.vertexCount + 1 });
    const outfit = wear();
    expect(outfit.cloths).toHaveLength(0);
    expect(outfit.meshes[0]!.visible).toBe(true);
    expect(drawnSkin()).toBe(usual);
    outfit.dispose();
    registerResource(clothPath(SKIRT, sex)!, file);
    const moving = wear();
    expect(drawnSkin()).toBeGreaterThan(usual);
    moving.dispose();
  });

  it('frees the buffers it shares only with the last who wears it', async () => {
    const first = await dressed(sex);
    const second = await dressed(sex);
    const { geometry } = await loadWorn(SKIRT, sex);
    loadCloth(SKIRT, sex);
    const outfits = [first, second].map(({ wear }) => wear());
    const freed = outfits.map((outfit) => {
      const mesh = outfit.meshes[0]!.parent!.getObjectByName(`${outfit.meshes[0]!.name}-cloth`);
      const names: string[] = [];
      const own = (mesh as THREE.SkinnedMesh).geometry;
      own.addEventListener('dispose', () => {
        names.push(...Object.keys(own.attributes), ...(own.getIndex() ? ['index'] : []));
      });
      return names;
    });
    outfits[0]!.dispose();
    outfits[1]!.dispose();
    expect(freed[0]).toEqual([]);
    expect(freed[1]!.sort()).toEqual(['skinIndex', 'skinWeight']);
    expect(geometry.hasAttribute('position')).toBe(true);
  });

  it('sinks the skin under it without opening the seams of its picture', async () => {
    const { rig } = await dressed(sex);
    await loadWorn(SKIRT, sex);
    const { bare } = loadCloth(SKIRT, sex);
    const source = rig.reference.geometry;
    const before = source.getAttribute('position');
    // One hidden vertex is not a triangle, so hide a whole one for a copy.
    const ids = source.getAttribute('_vid');
    const hidden = new Uint8Array(Math.ceil(BODY_VERTEX_COUNT / 8));
    for (let k = 0; k < 3; k += 1) {
      const id = ids.getX(source.getIndex()!.getX(k));
      hidden[id >> 3]! |= 1 << (id & 7);
    }
    const skin = coveredBody(source, hidden);
    sinkSkin(skin, bare);
    const after = skin.getAttribute('position');
    expect(source.getAttribute('position')).toBe(before);
    const moves = new Map<number, THREE.Vector3>();
    let [most, crack] = [0, 0];
    for (let i = 0; i < ids.count; i += 1) {
      const id = ids.getX(i);
      const move = new THREE.Vector3()
        .fromBufferAttribute(after, i)
        .sub(new THREE.Vector3().fromBufferAttribute(before, i));
      if (!((bare[id >> 3] ?? 0) & (1 << (id & 7)))) expect(move.length()).toBeLessThan(1e-4);
      most = Math.max(most, move.length());
      const twin = moves.get(id);
      if (twin) crack = Math.max(crack, twin.distanceTo(move));
      else moves.set(id, move);
    }
    expect(most).toBeGreaterThan(1);
    expect(most).toBeLessThan(1.6);
    expect(crack).toBeLessThan(1e-3);
  });
});
