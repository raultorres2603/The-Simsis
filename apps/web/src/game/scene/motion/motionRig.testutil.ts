import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { collectCharacterBoneNames, prepareCharacterClips } from '../characterAnimation';
import { loadRig } from '../rig.testutil';
import { createCharacterMotion } from './characterMotion';
import type { Ground } from './footPlanting';

async function readClips(file: string): Promise<THREE.AnimationClip[]> {
  const data = readFileSync(
    new URL(`../../../../public/assets/models/animations/${file}`, import.meta.url),
  );
  const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  return (await new GLTFLoader().parseAsync(buffer as ArrayBuffer, '')).animations;
}

export interface Walker {
  readonly motion: ReturnType<typeof createCharacterMotion>;
  readonly outer: THREE.Object3D;
  readonly bone: (name: string) => THREE.Object3D;
  /** One frame: the character has already been moved to `position` with this speed. */
  step(delta: number, position: THREE.Vector3, yaw: number, speed: number): void;
  point(name: string): THREE.Vector3;
}

/** The shipped skeleton with the shipped clips, driven as `CharacterModel` does. */
export async function createWalker(
  body: 'male' | 'female',
  { ground, seed = 'walker' }: { ground?: Ground; seed?: string } = {},
): Promise<Walker> {
  const outer = loadRig(`${body}.glb`);
  const scene = outer.children[0]!;
  const mixer = new THREE.AnimationMixer(scene);
  const hips = scene.getObjectByName('mixamorigHips')!;
  const names = collectCharacterBoneNames(scene);
  const [idle, locomotion] = await Promise.all([
    readClips(body === 'male' ? 'remy-idle.glb' : 'kate-idle.glb'),
    readClips('locomotion.glb'),
  ]);
  const clips = prepareCharacterClips({ idle, locomotion }, names, hips.position);
  const motion = createCharacterMotion({
    scene,
    mixer,
    clips: clips.locomotion,
    seed,
    hipHeight: hips.getWorldPosition(new THREE.Vector3()).y,
    soleOffset: 0,
    ground,
  });
  const standing = mixer.clipAction(clips.Idle);
  standing.play();
  const bone = (name: string) => scene.getObjectByName(`mixamorig${name}`)!;
  return {
    motion,
    outer,
    bone,
    point: (name) => bone(name).getWorldPosition(new THREE.Vector3()),
    step(delta, position, yaw, speed) {
      outer.position.copy(position);
      outer.rotation.y = yaw;
      if (motion.drive({ delta, speed, x: position.x, z: position.z, yaw }))
        standing.reset().play();
      motion.restorePlanting();
      motion.restoreBlend();
      mixer.update(delta);
      motion.blend(delta);
      motion.plant({ delta, stance: 'standing', lowered: 0, enabled: true });
      motion.finish();
      outer.updateMatrixWorld(true);
    },
  };
}
