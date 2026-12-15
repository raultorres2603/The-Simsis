import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  MERGE_CELL_METRES,
  NO_MERGE_FLAG,
  checkStaticMerge,
  isMergeCandidate,
  mergeStaticMeshes,
  restoreStaticMerge,
} from './staticMerge';

function box(material: THREE.Material, x: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.position.set(x, 0, 0);
  return mesh;
}

function drawnMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverseVisible((object) => {
    if ((object as THREE.Mesh).isMesh) out.push(object as THREE.Mesh);
  });
  return out;
}

describe('static merge (TASK-049)', () => {
  it('bakes meshes that share a material into one draw and hides the sources', () => {
    const root = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial();
    const stone = new THREE.MeshStandardMaterial();
    root.add(box(wood, 0), box(wood, 2), box(wood, 4), box(stone, 6));

    const result = mergeStaticMeshes(root);

    expect(result.merged).toHaveLength(1);
    expect(result.sources).toHaveLength(3);
    expect(result.drawsSaved).toBe(2);
    const drawn = drawnMeshes(root);
    expect(drawn).toHaveLength(2);
    const merged = result.merged[0]!;
    expect(merged.material).toBe(wood);
    // Three unit boxes, each 12 triangles, baked at their offsets.
    expect(merged.geometry.index!.count / 3).toBe(36);
    merged.geometry.computeBoundingBox();
    expect(merged.geometry.boundingBox!.max.x).toBeCloseTo(4.5);
  });

  it('splits batches by ground cell so distant parts can still be culled', () => {
    const root = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial();
    const far = MERGE_CELL_METRES * 3;
    root.add(box(wood, 0), box(wood, 2), box(wood, far), box(wood, far + 2));

    const result = mergeStaticMeshes(root);

    expect(result.merged).toHaveLength(2);
    expect(result.drawsSaved).toBe(2);
    const spans = result.merged.map((mesh) => {
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox!.max.x - mesh.geometry.boundingBox!.min.x;
    });
    expect(spans.every((span) => span < MERGE_CELL_METRES)).toBe(true);
  });

  it('keeps shadow flags apart and restores the sources', () => {
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial();
    const a = box(material, 0);
    const b = box(material, 1);
    const c = box(material, 2);
    const d = box(material, 3);
    a.castShadow = b.castShadow = true;
    root.add(a, b, c, d);

    const result = mergeStaticMeshes(root);
    expect(result.merged).toHaveLength(2);
    expect(result.merged.map((mesh) => mesh.castShadow).sort()).toEqual([false, true]);

    restoreStaticMerge(result);
    expect(drawnMeshes(root)).toEqual([a, b, c, d]);
    expect(root.children).toHaveLength(4);
  });

  it('skips transparent, multi-material, opted-out, and instanced meshes', () => {
    const glass = new THREE.MeshStandardMaterial({ transparent: true });
    expect(isMergeCandidate(box(glass, 0))).toBe(false);
    const multi = new THREE.Mesh(new THREE.BoxGeometry(), [
      new THREE.MeshStandardMaterial(),
      new THREE.MeshStandardMaterial(),
    ]);
    expect(isMergeCandidate(multi)).toBe(false);
    const opted = box(new THREE.MeshStandardMaterial(), 0);
    opted.userData[NO_MERGE_FLAG] = true;
    expect(isMergeCandidate(opted)).toBe(false);
    const instanced = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial(),
      2,
    );
    expect(isMergeCandidate(instanced)).toBe(false);
  });

  it('reports a moved source as animated and a swapped material as stale', () => {
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial();
    const swing = box(material, 0);
    const post = box(material, 2);
    root.add(swing, post);
    const result = mergeStaticMeshes(root);
    const animated = new WeakSet<THREE.Object3D>();
    expect(checkStaticMerge(root, result, animated)).toEqual({ stale: false, moved: [] });

    swing.rotation.x = 0.4;
    root.updateWorldMatrix(true, true);
    const moved = checkStaticMerge(root, result, animated);
    expect(moved.stale).toBe(true);
    expect(moved.moved).toEqual([swing]);

    // Rebuild without the animated mesh: one member left, nothing merged.
    animated.add(swing);
    restoreStaticMerge(result);
    const rebuilt = mergeStaticMeshes(root, animated);
    expect(rebuilt.merged).toHaveLength(0);
    expect(drawnMeshes(root)).toHaveLength(2);

    const other = new THREE.Group();
    const left = box(material, 0);
    const right = box(material, 1);
    other.add(left, right);
    const baked = mergeStaticMeshes(other);
    left.material = new THREE.MeshStandardMaterial();
    expect(checkStaticMerge(other, baked, new WeakSet()).stale).toBe(true);
  });

  it('detects a newly mounted mergeable mesh', () => {
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial();
    root.add(box(material, 0), box(material, 1));
    const result = mergeStaticMeshes(root);
    root.add(box(material, 2));
    root.updateWorldMatrix(true, true);
    expect(checkStaticMerge(root, result, new WeakSet()).stale).toBe(true);
  });
});
