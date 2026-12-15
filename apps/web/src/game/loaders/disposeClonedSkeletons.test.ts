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
