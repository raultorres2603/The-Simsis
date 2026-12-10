import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  PALETTE_MATERIALS,
  isHiddenCanopyMaterial,
  preservesSourceColorWhenTextured,
  roleForMaterial,
  roleForMaterialIn,
  shadowRoleForMaterial,
  shadowRoleForMaterialIn,
  type GLBModelKey,
  type MaterialPaletteRole,
  type ShadowRole,
} from './glbModels';
import { GROUND_MODULE_ROLES, isGroundModuleKey, type GroundModuleKey } from './groundModules';

export type LeafVariant = 'green' | 'pink';

export interface GLBPlacement {
  readonly key: string;
  /** Column-major authored placement x fit/ground matrix. */
  readonly matrix: readonly number[];
  readonly variant: LeafVariant;
  /** Near placements are written; the rest reserve authored capacity. */
  readonly active: boolean;
}

/**
 * TASK-021 additive role resolvers. When absent, the TASK-019/TASK-024
 * `MODEL_ROLES[model]` tables apply exactly as before.
 */
export interface InstancedRoleOverrides {
  readonly materialRole: (materialName: string | null, variant: LeafVariant) => MaterialPaletteRole;
  readonly shadowRole: (materialName: string | null) => ShadowRole;
  readonly hidden: (materialName: string | null) => boolean;
}

export interface InstancedGLBProps {
  readonly model: GLBModelKey | GroundModuleKey;
  readonly scene: THREE.Object3D;
  /** All authored placements for this model, with the active subset flagged. */
  readonly placements: readonly GLBPlacement[];
  /** Authored capacity per leaf variant; stable across LOD changes. */
  readonly authoredCapacity: { readonly green: number; readonly pink: number };
  /** Optional explicit role table; defaults to the authored model tables. */
  readonly roles?: InstancedRoleOverrides;
}

interface Batch {
  readonly key: string;
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly depthMaterial: THREE.Material | null;
  readonly worldMatrix: THREE.Matrix4;
  readonly variant: LeafVariant | 'all';
  readonly capacity: number;
  readonly castShadow: boolean;
  readonly receiveShadow: boolean;
}

interface Resources {
  readonly batches: readonly Batch[];
  readonly materials: readonly THREE.Material[];
  readonly depthMaterials: readonly THREE.Material[];
}

function isMaskMaterial(material: THREE.Material): boolean {
  return material.alphaTest > 0 && !material.transparent;
}

/** Default resolvers: the authored per-model tables. */
function defaultRoles(model: GLBModelKey | GroundModuleKey): InstancedRoleOverrides {
  if (isGroundModuleKey(model)) {
    const table = GROUND_MODULE_ROLES[model];
    return {
      materialRole: (materialName) => roleForMaterialIn({ materials: {} }, materialName),
      shadowRole: (materialName) => shadowRoleForMaterialIn(table, materialName),
      hidden: () => false,
    };
  }
  return {
    materialRole: (materialName, variant) => roleForMaterial(model, materialName, variant),
    shadowRole: (materialName) => shadowRoleForMaterial(model, materialName),
    hidden: (materialName) => isHiddenCanopyMaterial(model, materialName),
  };
}

/**
 * TASK-021 section 4.6.7 MASK rule on the preserve path: a cutout material
 * keeps its source factors but must test alpha at 0.45, render double-sided,
 * and carry a shared RGBA-packed depth material for the shadow pass.
 */
function maskedPreserveMaterial(
  source: THREE.MeshStandardMaterial,
  depthBySource: Map<string, THREE.MeshDepthMaterial>,
  depthMaterials: THREE.Material[],
): { material: THREE.MeshStandardMaterial; depthMaterial: THREE.MeshDepthMaterial } {
  const material = source.clone();
  material.name = `${source.name || 'material'}::mask`;
  material.alphaTest = 0.45;
  material.transparent = false;
  material.depthWrite = true;
  material.alphaToCoverage = false;
  material.side = THREE.DoubleSide;
  material.shadowSide = THREE.DoubleSide;
  material.toneMapped = true;
  let depthMaterial = depthBySource.get(source.uuid) ?? null;
  if (!depthMaterial) {
    depthMaterial = new THREE.MeshDepthMaterial({
      map: source.map,
      alphaMap: source.alphaMap,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      shadowSide: THREE.DoubleSide,
      depthPacking: THREE.RGBADepthPacking,
    });
    depthBySource.set(source.uuid, depthMaterial);
    depthMaterials.push(depthMaterial);
  }
  return { material, depthMaterial };
}

function paletteMaterial(
  source: THREE.MeshStandardMaterial,
  role: Exclude<MaterialPaletteRole, 'preserve'>,
  preserveSourceColorWhenTextured: boolean,
): THREE.MeshStandardMaterial {
  const spec = PALETTE_MATERIALS[role];
  const material = source.clone();
  material.name = `${source.name || 'material'}::${role}`;
  // TASK-024 section 4.7: only the two new trunk models preserve their source
  // colour and source roughness factor. Every pre-existing model keeps its
  // exact current behaviour (role colour, role roughness).
  const preserve = preserveSourceColorWhenTextured;
  if (!(preserve && source.map)) {
    material.color.set(spec.color);
  }
  material.roughness = preserve && source.roughnessMap ? source.roughness : spec.roughness;
  material.metalness = spec.metalness;
  material.envMapIntensity = spec.envMapIntensity;
  if (spec.emissive) {
    material.emissive.set(spec.emissive);
    material.emissiveIntensity = spec.emissiveIntensity ?? 1;
  } else {
    material.emissive.set('#000000');
    material.emissiveIntensity = 1;
  }
  material.toneMapped = true;
  if (isMaskMaterial(source)) {
    material.alphaTest = 0.45;
    material.transparent = false;
    material.depthWrite = true;
    material.alphaToCoverage = false;
    material.side = THREE.DoubleSide;
    material.shadowSide = THREE.DoubleSide;
  }
  return material;
}

/**
 * Builds the batches for one parsed source. Exported only so the TASK-024
 * section 4.5 item 4 batch invariant (a hidden canopy material yields zero
 * batches, a visible one exactly one per geometry + material + role) can be
 * asserted without mounting React; nothing outside this module and its test
 * calls it.
 */
export function buildResources(
  model: GLBModelKey | GroundModuleKey,
  scene: THREE.Object3D,
  authoredCapacity: { readonly green: number; readonly pink: number },
  roles: InstancedRoleOverrides = defaultRoles(model),
): Resources {
  scene.updateMatrixWorld(true);
  const materials: THREE.Material[] = [];
  const depthMaterials: THREE.Material[] = [];
  const batches: Batch[] = [];
  const batchKeys = new Set<string>();
  const roleMaterials = new Map<string, THREE.Material>();
  const depthBySource = new Map<string, THREE.MeshDepthMaterial>();
  const variants: readonly LeafVariant[] =
    authoredCapacity.pink > 0 ? ['green', 'pink'] : ['green'];
  const totalCapacity = authoredCapacity.green + authoredCapacity.pink;

  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = Array.isArray(object.material) ? object.material[0] : object.material;
    if (!(source instanceof THREE.MeshStandardMaterial)) return;
    const materialName = source.name || null;

    // TASK-024 section 4.5: a hidden canopy mesh is skipped before any batch,
    // material clone, or depth material is created. The skip is evaluated once
    // per parsed source; there is no per-frame check, no `visible`/`layers`
    // mutation, no geometry swap, and no scale-to-zero trick.
    if (roles.hidden(materialName)) return;

    const byRole = new Map<MaterialPaletteRole, LeafVariant | 'all'>();
    for (const variant of variants) {
      const role = roles.materialRole(materialName, variant);
      const previous = byRole.get(role);
      if (previous === undefined) byRole.set(role, variant === 'pink' ? 'pink' : variant);
      else if (previous !== variant) byRole.set(role, 'all');
    }

    for (const [role, batchVariant] of byRole) {
      const batchKey = `${object.geometry.uuid}:${source.uuid}:${role}`;
      if (batchKeys.has(batchKey)) continue;
      batchKeys.add(batchKey);
      const capacity = batchVariant === 'all' ? totalCapacity : authoredCapacity[batchVariant];
      const shadowRole = roles.shadowRole(materialName);
      if (role === 'preserve') {
        let material: THREE.Material = source;
        let depthMaterial: THREE.Material | null = null;
        if (isMaskMaterial(source)) {
          const masked = maskedPreserveMaterial(source, depthBySource, depthMaterials);
          material = masked.material;
          depthMaterial = masked.depthMaterial;
          materials.push(masked.material);
        }
        batches.push({
          key: batchKey,
          geometry: object.geometry,
          material,
          depthMaterial,
          worldMatrix: object.matrixWorld.clone(),
          variant: batchVariant,
          capacity,
          castShadow: shadowRole === 'cast',
          receiveShadow: true,
        });
        continue;
      }

      const materialKey = `${source.uuid}:${role}`;
      let material = roleMaterials.get(materialKey);
      if (!material) {
        const preserveSource = isGroundModuleKey(model) || preservesSourceColorWhenTextured(model);
        material = paletteMaterial(
          source,
          role as Exclude<MaterialPaletteRole, 'preserve'>,
          preserveSource,
        );
        roleMaterials.set(materialKey, material);
        materials.push(material);
      }
      let depthMaterial: THREE.MeshDepthMaterial | null = null;
      if (isMaskMaterial(source)) {
        depthMaterial = depthBySource.get(source.uuid) ?? null;
        if (!depthMaterial) {
          const created = new THREE.MeshDepthMaterial({
            map: source.map,
            alphaMap: source.alphaMap,
            alphaTest: 0.45,
            side: THREE.DoubleSide,
            shadowSide: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          });
          depthMaterial = created;
          depthBySource.set(source.uuid, created);
          depthMaterials.push(created);
        }
      }
      batches.push({
        key: batchKey,
        geometry: object.geometry,
        material,
        depthMaterial,
        worldMatrix: object.matrixWorld.clone(),
        variant: batchVariant,
        capacity,
        castShadow: shadowRole === 'cast',
        receiveShadow: true,
      });
    }
  });

  return { batches, materials, depthMaterials };
}

/**
 * Static GLB instancing keyed by source geometry + material + palette variant
 * + shadow role. Matrices are written only when readiness/LOD/tier changes.
 */
export function InstancedGLB({
  model,
  scene,
  placements,
  authoredCapacity,
  roles,
}: InstancedGLBProps) {
  const resolvers = useMemo(() => roles ?? defaultRoles(model), [model, roles]);
  const resources = useMemo(
    () => buildResources(model, scene, authoredCapacity, resolvers),
    [authoredCapacity, model, resolvers, scene],
  );
  const meshes = useRef(new Map<string, THREE.InstancedMesh>());
  const scratch = useMemo(() => new THREE.Matrix4(), []);

  useLayoutEffect(
    () => () => {
      for (const material of resources.materials) material.dispose();
      for (const material of resources.depthMaterials) material.dispose();
    },
    [resources],
  );

  useLayoutEffect(() => {
    const activeByBatch = new Map<string, GLBPlacement[]>();
    for (const placement of placements) {
      if (!placement.active) continue;
      for (const batch of resources.batches) {
        if (batch.variant !== 'all' && batch.variant !== placement.variant) continue;
        const list = activeByBatch.get(batch.key) ?? [];
        list.push(placement);
        activeByBatch.set(batch.key, list);
      }
    }

    for (const batch of resources.batches) {
      const mesh = meshes.current.get(batch.key);
      if (!mesh) continue;
      const active = activeByBatch.get(batch.key) ?? [];
      active.forEach((placement, index) => {
        scratch.fromArray(placement.matrix as unknown as number[]);
        scratch.multiply(batch.worldMatrix);
        mesh.setMatrixAt(index, scratch);
      });
      mesh.count = active.length;
      mesh.visible = active.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [placements, resources, scratch]);

  return (
    <group>
      {resources.batches.map((batch) => (
        <instancedMesh
          key={batch.key}
          ref={(mesh) => {
            if (mesh) meshes.current.set(batch.key, mesh);
            else meshes.current.delete(batch.key);
          }}
          args={[batch.geometry, batch.material, batch.capacity]}
          castShadow={batch.castShadow}
          receiveShadow={batch.receiveShadow}
          customDepthMaterial={batch.depthMaterial ?? undefined}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
