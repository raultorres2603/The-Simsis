/**
 * TASK-017 AC-18 investigation helper (temporary, dev-only).
 *
 * This module is not part of the shipped implementation. It exposes runtime
 * toggles for measuring the fragment and shadow cost of material groups. It is
 * removed before the final commit.
 */

import * as THREE from 'three';

export interface MaterialAuditEntry {
  readonly uuid: string;
  readonly group: string | null;
  readonly meshes: number;
  readonly instances: number;
  readonly triangles: number;
  readonly hasMap: boolean;
  readonly hasNormal: boolean;
  readonly hasRoughness: boolean;
  readonly transparent: boolean;
  readonly flatShading: boolean;
  readonly metalness: number;
  readonly roughness: number;
  readonly coveragePx: number;
}

export interface MaterialAudit {
  readonly programs: number;
  readonly materials: number;
  readonly entries: readonly MaterialAuditEntry[];
}
interface SavedMaps {
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
}

interface SavedShadow {
  castShadow: boolean;
}

function textureUrl(texture: THREE.Texture | null | undefined): string | null {
  if (!texture) return null;
  const image = texture.image as
    | (HTMLImageElement & { currentSrc?: string })
    | ImageBitmap
    | undefined;
  if (image && 'src' in image && typeof image.src === 'string' && image.src) return image.src;
  if (image && 'currentSrc' in image && typeof image.currentSrc === 'string' && image.currentSrc) {
    return image.currentSrc;
  }
  const source = (texture as THREE.Texture & { source?: { data?: { src?: string } } }).source;
  return source?.data?.src ?? null;
}

function materialGroup(material: THREE.Material): string | null {
  const standard = material as THREE.MeshStandardMaterial;
  for (const texture of [standard.map, standard.normalMap, standard.roughnessMap]) {
    const url = textureUrl(texture);
    if (!url) continue;
    const match = /\/textures\/([^/]+)\//.exec(url);
    if (match?.[1]) return match[1];
  }
  return null;
}

function meshTriangles(mesh: THREE.Mesh): number {
  const geometry = mesh.geometry;
  const count = geometry.index ? geometry.index.count : geometry.getAttribute('position')?.count ?? 0;
  const base = Math.floor(count / 3);
  return mesh instanceof THREE.InstancedMesh ? base * mesh.count : base;
}

function projectCoverage(
  mesh: THREE.Mesh,
  camera: THREE.Camera,
  viewportHeight: number,
): number {
  const geometry = mesh.geometry;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const sphere = geometry.boundingSphere;
  if (!sphere) return 0;
  const world = new THREE.Vector3();
  mesh.getWorldPosition(world);
  const center = sphere.center.clone().applyMatrix4(mesh.matrixWorld);
  const edge = center.clone().add(
    new THREE.Vector3(sphere.radius, 0, 0).applyMatrix4(
      new THREE.Matrix4().extractRotation(mesh.matrixWorld),
    ),
  );
  const projectedCenter = center.clone().project(camera);
  const projectedEdge = edge.clone().project(camera);
  const px = Math.hypot(
    (projectedEdge.x - projectedCenter.x) * 0.5 * viewportHeight * (window.innerWidth / window.innerHeight),
    (projectedEdge.y - projectedCenter.y) * 0.5 * viewportHeight,
  );
  // Instanced siblings spread over the world; treat the per-instance cover as
  // one sphere and scale only by the visible instance count for a rough rank.
  const instances = mesh instanceof THREE.InstancedMesh ? mesh.count : 1;
  return px * px * Math.PI * Math.min(instances, 90);
}

export function createMaterialAudit(
  scene: THREE.Scene,
  gl: THREE.WebGLRenderer,
  camera: THREE.Camera,
): {
  getAudit(): MaterialAudit;
  setMaps(options: {
    normal?: boolean;
    roughness?: boolean;
    group?: string | null;
    restore?: boolean;
  }): MaterialAudit;
  setDistantShadows(enabled: boolean): number;
  setAllShadows(enabled: boolean): number;
  setDistantMaps(options: {
    normal?: boolean;
    roughness?: boolean;
    restore?: boolean;
  }): MaterialAudit;
  setRingMaps(options: {
    normal?: boolean;
    roughness?: boolean;
    restore?: boolean;
  }): MaterialAudit;
} {
  const savedMaps = new Map<THREE.Material, SavedMaps>();
  const savedShadows = new Map<THREE.Mesh, SavedShadow>();

  const getAudit = (): MaterialAudit => {
    const entries = new Map<string, MaterialAuditEntry>();
    const viewportHeight = gl.domElement.clientHeight * gl.getPixelRatio();
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        const group = materialGroup(material);
        const standard = material as THREE.MeshStandardMaterial;
        const existing = entries.get(material.uuid);
        const triangles = meshTriangles(object);
        const coverage = projectCoverage(object, camera, viewportHeight);
        if (existing) {
          entries.set(material.uuid, {
            ...existing,
            meshes: existing.meshes + 1,
            instances: existing.instances + (object instanceof THREE.InstancedMesh ? object.count : 1),
            triangles: existing.triangles + triangles,
            coveragePx: existing.coveragePx + coverage,
          });
        } else {
          entries.set(material.uuid, {
            uuid: material.uuid,
            group,
            meshes: 1,
            instances: object instanceof THREE.InstancedMesh ? object.count : 1,
            triangles,
            hasMap: Boolean(standard.map),
            hasNormal: Boolean(standard.normalMap),
            hasRoughness: Boolean(standard.roughnessMap),
            transparent: Boolean(material.transparent),
            flatShading: Boolean(standard.flatShading),
            metalness: standard.metalness ?? 0,
            roughness: standard.roughness ?? 1,
            coveragePx: coverage,
          });
        }
      }
    });
    return {
      programs: gl.info.programs?.length ?? 0,
      materials: entries.size,
      entries: [...entries.values()].sort((a, b) => b.coveragePx - a.coveragePx),
    };
  };

  const setMapsOnMeshes = (
    predicate: (mesh: THREE.Mesh) => boolean,
    options: { normal?: boolean; roughness?: boolean; restore?: boolean },
  ): MaterialAudit => {
    const { normal = true, roughness = true, restore = false } = options;
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (!predicate(object)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        const standard = material as THREE.MeshStandardMaterial;
        if (restore) {
          const saved = savedMaps.get(material);
          if (!saved) continue;
          standard.normalMap = saved.normalMap;
          standard.roughnessMap = saved.roughnessMap;
          savedMaps.delete(material);
        } else {
          if (!savedMaps.has(material)) {
            savedMaps.set(material, {
              normalMap: standard.normalMap ?? null,
              roughnessMap: standard.roughnessMap ?? null,
            });
          }
          if (normal) standard.normalMap = null;
          if (roughness) standard.roughnessMap = null;
        }
        standard.needsUpdate = true;
      }
    });
    return getAudit();
  };

  const setMaps: ReturnType<typeof createMaterialAudit>['setMaps'] = ({
    normal = true,
    roughness = true,
    group = null,
    restore = false,
  }) => setMapsOnMeshes((mesh) => {
    if (!group) return true;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    return materials.some((material) => materialGroup(material) === group);
  }, { normal, roughness, restore });

  const setDistantMaps = (options: {
    normal?: boolean;
    roughness?: boolean;
    restore?: boolean;
  }): MaterialAudit =>
    setMapsOnMeshes((mesh) => {
      const world = new THREE.Vector3();
      mesh.getWorldPosition(world);
      return Math.abs(world.x) >= 16 || Math.abs(world.z) >= 16;
    }, options);

  const setRingMaps = (options: {
    normal?: boolean;
    roughness?: boolean;
    restore?: boolean;
  }): MaterialAudit =>
    setMapsOnMeshes((mesh) => mesh.geometry?.type === 'RingGeometry', options);

  const setDistantShadows = (enabled: boolean): number => {
    let changed = 0;
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const world = new THREE.Vector3();
      object.getWorldPosition(world);
      if (Math.abs(world.x) < 16 && Math.abs(world.z) < 16) return;
      if (enabled) {
        const saved = savedShadows.get(object);
        if (!saved) return;
        object.castShadow = saved.castShadow;
        savedShadows.delete(object);
        changed += 1;
      } else {
        if (!savedShadows.has(object)) {
          savedShadows.set(object, { castShadow: object.castShadow });
        }
        object.castShadow = false;
        changed += 1;
      }
    });
    return changed;
  };

  const setAllShadows = (enabled: boolean): number => {
    let changed = 0;
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (enabled) {
        const saved = savedShadows.get(object);
        if (!saved) return;
        object.castShadow = saved.castShadow;
        savedShadows.delete(object);
        changed += 1;
      } else {
        if (!savedShadows.has(object)) {
          savedShadows.set(object, { castShadow: object.castShadow });
        }
        object.castShadow = false;
        changed += 1;
      }
    });
    return changed;
  };

  return { getAudit, setMaps, setDistantShadows, setAllShadows, setDistantMaps, setRingMaps };
}
