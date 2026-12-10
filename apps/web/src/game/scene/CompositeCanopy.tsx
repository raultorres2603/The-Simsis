import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BUSHES, TREES } from './foliage';
import {
  BUSH_MODEL_KEY,
  FOLIAGE_GROUND_SINK,
  FOLIAGE_TARGET_HEIGHT,
  INSTANCE_CAPACITY,
  SOURCE_BOUNDS,
  bushLeafVariant,
  computeFit,
  isCompositeModel,
  modelForTree,
  placementMatrix,
  type CanopyTier,
  type GLBFoliageModelKey,
  type NearFoliageSelection,
} from './glbModels';
import { canopyClusterInstances } from './canopyComposite';

export interface CompositePlacement {
  readonly key: string;
  readonly model: 'oliveTree' | 'figTree' | 'shrubClump';
  readonly matrix: readonly number[];
  readonly variant: 'green' | 'pink';
}

export interface CompositeCanopyProps {
  readonly tier: string;
  readonly near: NearFoliageSelection;
  readonly readyModels: ReadonlySet<GLBFoliageModelKey>;
  readonly cardGeometry: THREE.BufferGeometry;
  readonly coreGeometry: THREE.BufferGeometry;
  readonly cardMaterial: THREE.MeshStandardMaterial;
  readonly coreMaterial: THREE.Material;
  readonly cardDepthMaterial: THREE.MeshDepthMaterial | null;
  /** DEV probe override; the plaza uses the authored placements. */
  readonly extraPlacements?: readonly CompositePlacement[];
}

/**
 * The two shared composite batches: one `InstancedMesh` for every composite
 * card across every model and variant, and one for every core lump.
 *
 * Both reuse the existing card and core geometry and the existing staged
 * materials, so the composite adds exactly three draw calls to a frame in
 * which every near placement is active: cards main, cards shadow, cores main.
 * Capacity is allocated once at the Ultra maximum on every Medium+ tier, so a
 * tier switch never remounts the batch and only changes `count`.
 *
 * Matrices, colours, `count`, `visible`, and `computeBoundingSphere()` are
 * written only when the readiness set, the near selection, or the tier change.
 */
export function CompositeCanopy({
  tier,
  near,
  readyModels,
  cardGeometry,
  coreGeometry,
  cardMaterial,
  coreMaterial,
  cardDepthMaterial,
  extraPlacements,
}: CompositeCanopyProps) {
  const cardsRef = useRef<THREE.InstancedMesh | null>(null);
  const coresRef = useRef<THREE.InstancedMesh | null>(null);

  const placements = useMemo(() => {
    if (extraPlacements) return extraPlacements;
    const list: CompositePlacement[] = [];
    for (const tree of TREES) {
      const model = modelForTree(tree.key);
      if (!model || !isCompositeModel(model)) continue;
      const fit = computeFit(
        SOURCE_BOUNDS[model],
        FOLIAGE_TARGET_HEIGHT[model],
        tree.scale ?? 1,
        FOLIAGE_GROUND_SINK[model],
      );
      list.push({
        key: tree.key,
        model,
        matrix: placementMatrix(fit, tree.position, tree.rotation ?? 0, tree.scale ?? 1).elements,
        variant: 'green',
      });
    }
    BUSHES.forEach((bush, index) => {
      const fit = computeFit(
        SOURCE_BOUNDS[BUSH_MODEL_KEY],
        FOLIAGE_TARGET_HEIGHT[BUSH_MODEL_KEY],
        bush.scale ?? 1,
        FOLIAGE_GROUND_SINK[BUSH_MODEL_KEY],
      );
      list.push({
        key: `bush-${index}`,
        model: BUSH_MODEL_KEY,
        matrix: placementMatrix(fit, bush.position, index * 0.9, bush.scale ?? 1).elements,
        variant: bushLeafVariant(index, bush.pink ?? false),
      });
    });
    return list;
  }, [extraPlacements]);

  const scratch = useMemo(
    () => ({
      matrix: new THREE.Matrix4(),
      local: new THREE.Matrix4(),
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      scale: new THREE.Vector3(),
      color: new THREE.Color(),
    }),
    [],
  );

  useLayoutEffect(() => {
    const cards = cardsRef.current;
    const cores = coresRef.current;
    if (!cards || !cores) return;
    if (tier === 'low') {
      cards.count = 0;
      cards.visible = false;
      cores.count = 0;
      cores.visible = false;
      return;
    }

    const canopyTier = tier as CanopyTier;
    const nearTrees = new Set(near.treeKeys);
    const nearBushes = new Set(near.bushIndices);
    let cardIndex = 0;
    let coreIndex = 0;

    for (const placement of placements) {
      // The trunk and its composite must appear in the same React commit, so
      // an unready model contributes nothing at all: never a canopyless trunk
      // and never a trunkless canopy.
      if (!readyModels.has(placement.model)) continue;
      const active =
        placement.model === BUSH_MODEL_KEY
          ? nearBushes.has(Number.parseInt(placement.key.replace('bush-', ''), 10))
          : nearTrees.has(placement.key);
      if (!active) continue;

      const instances = canopyClusterInstances(placement.model, canopyTier, placement.variant);
      scratch.matrix.fromArray(placement.matrix as unknown as number[]);

      for (const card of instances.cards) {
        scratch.position.set(card.position[0], card.position[1], card.position[2]);
        scratch.quaternion.set(
          card.quaternion[0],
          card.quaternion[1],
          card.quaternion[2],
          card.quaternion[3],
        );
        scratch.scale.set(card.scale[0], card.scale[1], card.scale[2]);
        scratch.local.compose(scratch.position, scratch.quaternion, scratch.scale);
        scratch.local.premultiply(scratch.matrix);
        cards.setMatrixAt(cardIndex, scratch.local);
        scratch.color.set(card.color);
        cards.setColorAt(cardIndex, scratch.color);
        cardIndex += 1;
      }

      for (const core of instances.cores) {
        scratch.position.set(core.position[0], core.position[1], core.position[2]);
        scratch.quaternion.identity();
        scratch.scale.set(core.scale[0], core.scale[1], core.scale[2]);
        scratch.local.compose(scratch.position, scratch.quaternion, scratch.scale);
        scratch.local.premultiply(scratch.matrix);
        cores.setMatrixAt(coreIndex, scratch.local);
        scratch.color.set(core.color);
        cores.setColorAt(coreIndex, scratch.color);
        coreIndex += 1;
      }
    }

    cards.count = cardIndex;
    cards.visible = cardIndex > 0;
    cards.instanceMatrix.needsUpdate = true;
    if (cards.instanceColor) cards.instanceColor.needsUpdate = true;
    cards.computeBoundingSphere();

    cores.count = coreIndex;
    cores.visible = coreIndex > 0;
    cores.instanceMatrix.needsUpdate = true;
    if (cores.instanceColor) cores.instanceColor.needsUpdate = true;
    cores.computeBoundingSphere();
  }, [near, placements, readyModels, scratch, tier]);

  return (
    <group>
      <instancedMesh
        ref={cardsRef}
        args={[cardGeometry, cardMaterial, INSTANCE_CAPACITY.compositeCards]}
        castShadow
        receiveShadow
        customDepthMaterial={cardDepthMaterial ?? undefined}
        frustumCulled={false}
      />
      <instancedMesh
        ref={coresRef}
        args={[coreGeometry, coreMaterial, INSTANCE_CAPACITY.compositeCores]}
        castShadow={false}
        receiveShadow
        frustumCulled={false}
      />
    </group>
  );
}
