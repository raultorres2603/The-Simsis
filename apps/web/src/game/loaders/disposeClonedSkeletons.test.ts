import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { cloneAssetScene, disposeClonedSkeletons } from './useAssetGLTF';

function skinnedScene(): THREE.Object3D {
  const bone = new THREE.Bone();
  const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  const root = new THREE.Group();
  root.add(mesh);
  return root;
}

function skeletons(root: THREE.Object3D): THREE.Skeleton[] {
  const found: THREE.Skeleton[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) found.push(object.skeleton);
  });
  return found;
}

describe('disposeClonedSkeletons (TASK-048)', () => {
  it('disposes the clone skeletons and leaves the cached source alone', () => {
    const source = skinnedScene();
    const clone = cloneAssetScene(source);
    const [sourceSkeleton] = skeletons(source);
    const [cloneSkeleton] = skeletons(clone);
    expect(cloneSkeleton).not.toBe(sourceSkeleton);

    const sourceDispose = vi.spyOn(sourceSkeleton!, 'dispose');
    const cloneDispose = vi.spyOn(cloneSkeleton!, 'dispose');
    disposeClonedSkeletons(clone);

    expect(cloneDispose).toHaveBeenCalledTimes(1);
    expect(sourceDispose).not.toHaveBeenCalled();
  });

  it('gives the meshes of one character one skeleton, and two characters two', () => {
    const source = skinnedScene();
    const [first] = source.children as THREE.SkinnedMesh[];
    const second = new THREE.SkinnedMesh(first!.geometry, first!.material);
    second.bind(new THREE.Skeleton(first!.skeleton.bones, first!.skeleton.boneInverses));
    source.add(second);
    const [one, other] = [cloneAssetScene(source), cloneAssetScene(source)];
    expect(new Set(skeletons(one)).size).toBe(1);
    expect(skeletons(one)[0]).not.toBe(skeletons(other)[0]);
    expect(skeletons(one)[0]!.bones[0]).not.toBe(first!.skeleton.bones[0]);
  });

  it('frees the bone texture and disposes a shared skeleton once', () => {
    const root = skinnedScene();
    const [skeleton] = skeletons(root);
    const second = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    second.bind(skeleton!);
    root.add(second);
    skeleton!.computeBoneTexture();
    const dispose = vi.spyOn(skeleton!, 'dispose');

    disposeClonedSkeletons(root);

    expect(dispose).toHaveBeenCalledTimes(1);
    expect(skeleton!.boneTexture).toBeNull();
  });
});
