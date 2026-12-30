import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { bodyModelPath } from '../../makehuman/wornCatalog';
import { analyzeBodyRig, jointOf, type BodyRig, type RigBone } from '../../wardrobe/bodyRig';
import type { IntimateZone } from './modesty';
import { Veil } from './Veil';
import { VEIL_LAYERS, buildVeil } from './veilGeometry';

/** With the bodies of the game, as they are drawn. */

const SEXES = ['female', 'male'] as const;
type Sex = (typeof SEXES)[number];

const bodies = new Map<Sex, { scene: THREE.Object3D; rig: BodyRig }>();

beforeAll(async () => {
  for (const sex of SEXES) {
    const file = readFileSync(new URL(`../../../../public${bodyModelPath(sex)}`, import.meta.url));
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const buffer = new Uint8Array(file).buffer as ArrayBuffer;
    const { scene } = await loader.parseAsync(buffer, '');
    scene.updateMatrixWorld(true);
    bodies.set(sex, { scene, rig: analyzeBodyRig(scene)! });
  }
});

const pointOf = (geometry: THREE.BufferGeometry, index: number): THREE.Vector3 =>
  new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('position'), index);

/** The skin that `packSkin` paints, by the same rule: the veil has to hide the paint too. */
function paintedPoints(rig: BodyRig, zone: IntimateZone): number[] {
  const { geometry, dominant } = rig.parts.get('skin')!;
  const height = (bone: RigBone) => jointOf(rig, bone).y;
  const isArm = (bone: number) => /Arm|Hand|Shoulder/.test(rig.skeleton.bones[bone]!.name);
  const chest = height('Spine2');
  const [from, to] =
    zone === 'pelvis'
      ? [height('LeftUpLeg') - 13, height('Hips') + 7]
      : [chest - 8, chest + (height('Neck') - chest) * 0.12];
  return Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i).filter(
    (index) => {
      const { y } = pointOf(geometry, index);
      return y > from && y < to && !isArm(dominant[index]!);
    },
  );
}

/** Of each point of the skin, the one of the first layer that covers it, or null. */
function coverOf(rig: BodyRig, veil: THREE.BufferGeometry, skin: readonly number[]) {
  const { geometry } = rig.parts.get('skin')!;
  const perLayer = veil.getAttribute('position').count / VEIL_LAYERS.length;
  const cover = Array.from({ length: perLayer }, (_, index) => pointOf(veil, index));
  return skin.map((vertex) => {
    const at = pointOf(geometry, vertex);
    let [nearest, away] = [0, Infinity];
    cover.forEach((point, index) => {
      const distance = point.distanceToSquared(at);
      if (distance < away) [nearest, away] = [index, distance];
    });
    return { vertex, nearest, away: Math.sqrt(away) };
  });
}

const ZONES = [
  ['female', 'pelvis'],
  ['female', 'chest'],
  ['male', 'pelvis'],
] as const;

describe('the veil over the body (TASK-094)', () => {
  it.each(ZONES)('covers all the painted underwear: %s, %s', (sex, zone) => {
    const { rig } = bodies.get(sex)!;
    const veil = buildVeil(rig, zone);
    const colour = veil.getAttribute('color');
    const painted = paintedPoints(rig, zone);
    expect(painted.length).toBeGreaterThan(300);
    for (const { nearest, away } of coverOf(rig, veil, painted)) {
      expect(away).toBeLessThan(6);
      expect(colour.getW(nearest)).toBeGreaterThan(VEIL_LAYERS[0].opacity * 0.6);
    }
  });

  it.each([...ZONES, ['male', 'groin'] as const])(
    'leaves the rest in sight, with no hard edge: %s, %s',
    (sex, zone) => {
      const { rig } = bodies.get(sex)!;
      const veil = buildVeil(rig, zone);
      veil.computeBoundingBox();
      const { min, max } = veil.boundingBox!;
      if (zone !== 'chest') {
        expect(min.y).toBeGreaterThan(jointOf(rig, 'LeftLeg').y);
        expect(max.y).toBeLessThan(jointOf(rig, 'Spine2').y);
      } else {
        expect(max.y).toBeLessThan(jointOf(rig, 'Neck').y);
        expect(min.y).toBeGreaterThan(jointOf(rig, 'Hips').y);
      }
      // Neither the hands nor the forearms.
      const hands = Math.abs(jointOf(rig, 'LeftForeArm').x);
      expect(Math.max(-min.x, max.x)).toBeLessThan(hands);
      // An edge that belongs to one triangle is the border.
      const index = [...veil.getIndex()!.array];
      const sides = new Map<string, number>();
      const eachSide = (visit: (a: number, b: number, key: string) => void) => {
        for (let corner = 0; corner < index.length; corner += 3)
          for (const [from, to] of [
            [0, 1],
            [1, 2],
            [2, 0],
          ] as const) {
            const [a, b] = [index[corner + from]!, index[corner + to]!];
            visit(a, b, a < b ? `${a}:${b}` : `${b}:${a}`);
          }
      };
      eachSide((_a, _b, key) => sides.set(key, (sides.get(key) ?? 0) + 1));
      const colour = veil.getAttribute('color');
      eachSide((a, b, key) => {
        if (sides.get(key) === 1)
          expect(Math.max(colour.getW(a), colour.getW(b))).toBeLessThan(0.05);
      });
    },
  );

  const POSES = {
    standing: { hips: 0, knees: 0, trunk: 0 },
    stepping: { hips: 0.9, knees: 1.1, trunk: 0 },
    sitting: { hips: 1.5, knees: 1.5, trunk: 0.3 },
    crouching: { hips: 1.7, knees: 2, trunk: 0.7 },
  } as const;

  it.each(Object.keys(POSES) as (keyof typeof POSES)[])(
    'stays outside the skin while the body is %s',
    (name) => {
      const pose = POSES[name];
      for (const [sex, zone] of ZONES) {
        const { scene, rig } = bodies.get(sex)!;
        const veil = buildVeil(rig, zone);
        const mesh = new THREE.SkinnedMesh(veil);
        mesh.bind(rig.skeleton, rig.reference.bindMatrix);
        const covers = coverOf(rig, veil, paintedPoints(rig, zone));
        const rest = rig.skeleton.bones.map((bone) => bone.quaternion.clone());
        const bend = (bone: string, angle: number) => {
          const joint = scene.getObjectByName(`mixamorig${bone}`)!;
          const across = new THREE.Vector3(1, 0, 0).applyQuaternion(
            joint.getWorldQuaternion(new THREE.Quaternion()).invert(),
          );
          joint.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(across, angle));
          scene.updateMatrixWorld(true);
        };
        for (const side of ['Left', 'Right']) {
          bend(`${side}UpLeg`, -pose.hips);
          bend(`${side}Leg`, pose.knees);
        }
        bend('Spine', pose.trunk);
        rig.skeleton.update();
        const { geometry } = rig.parts.get('skin')!;
        const normals = geometry.getAttribute('normal');
        const posed = (of: THREE.SkinnedMesh, index: number) =>
          of.applyBoneTransform(index, pointOf(of.geometry, index));
        let through = 0;
        for (const { vertex, nearest } of covers) {
          const skin = posed(rig.reference, vertex);
          const normal = new THREE.Vector3().fromBufferAttribute(normals, vertex);
          const ahead = pointOf(geometry, vertex).add(normal);
          const outwards = rig.reference.applyBoneTransform(vertex, ahead).sub(skin).normalize();
          if (posed(mesh, nearest).sub(skin).dot(outwards) <= 0) through += 1;
        }
        rig.skeleton.bones.forEach((bone, index) => bone.quaternion.copy(rest[index]!));
        scene.updateMatrixWorld(true);
        expect(through / covers.length, `${sex} ${zone}`).toBeLessThan(0.01);
      }
    },
  );

  it('is shown over what it is asked for, on the bones of the character, and leaves nothing behind', () => {
    const { scene, rig } = bodies.get('female')!;
    const veil = new Veil(scene, scene, '#c68642');
    const shown = () => {
      const names: string[] = [];
      scene.traverse((object) => {
        if (object.name.startsWith('veil-') && object.visible) names.push(object.name);
      });
      return names;
    };
    veil.show(['pelvis', 'chest']);
    expect(shown()).toEqual(['veil-pelvis', 'veil-chest']);
    const mesh = scene.getObjectByName('veil-pelvis') as THREE.SkinnedMesh;
    expect(mesh.skeleton).toBe(rig.skeleton);
    veil.show(['chest']);
    expect(shown()).toEqual(['veil-chest']);
    veil.dispose();
    expect(scene.getObjectByName('veil-chest')).toBeUndefined();
  });
});
