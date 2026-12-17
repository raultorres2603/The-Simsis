import {
  VARIANT_SETS,
  hashSeed,
  pickVariant,
  variantSlot,
  type AnimationVariant,
  type PoseBone,
  type PoseOffsets,
  type VariantSetId,
} from '@the-simsis/game-config';
import * as THREE from 'three';

export interface VariantHit {
  readonly slot: number;
  readonly variant: AnimationVariant;
}

export type VariantPicker = (setId: VariantSetId, seconds: number) => VariantHit;

/**
 * Per-character schedule lookup. The key is something every client knows (player id, NPC name), so
 * they agree on the variant without messages. The block replay only runs when the slot changes.
 */
export function createVariantPicker(key: string): VariantPicker {
  const cache = new Map<VariantSetId, { seed: number; slot: number; variant: AnimationVariant }>();
  return (setId, seconds) => {
    const set = VARIANT_SETS[setId];
    let hit = cache.get(setId);
    if (!hit) {
      // Salted per set, so posture and gestures do not change together.
      hit = { seed: hashSeed(`${key}|${setId}`), slot: Number.NaN, variant: set.variants[0] };
      cache.set(setId, hit);
    }
    const slot = variantSlot(set, hit.seed, seconds);
    if (slot !== hit.slot) {
      hit.slot = slot;
      hit.variant = set.variants[pickVariant(set, hit.seed, slot)]!;
    }
    return hit;
  };
}

const POSE_BONES: ReadonlySet<string> = new Set<PoseBone>([
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftArm',
  'RightArm',
  'LeftForeArm',
  'RightForeArm',
  'LeftUpLeg',
  'RightUpLeg',
  'LeftLeg',
  'RightLeg',
  'LeftFoot',
  'RightFoot',
]);

/** Degrees below which an offset counts as gone. */
const NEGLIGIBLE_DEGREES = 0.05;

interface PoseBoneState {
  readonly object: THREE.Object3D;
  readonly name: PoseBone;
  /** Rest orientation of the parent in the character frame, and its inverse. */
  readonly parentRest: THREE.Quaternion;
  readonly parentRestInverse: THREE.Quaternion;
  readonly current: THREE.Vector3;
  readonly saved: THREE.Quaternion;
  bent: boolean;
}

export interface PoseLayer {
  /**
   * Takes last frame's offsets off again. Call before the mixer updates: the mixer skips bones
   * whose value did not change, so offsets left on them would add up.
   */
  restore(): void;
  /** Eases towards the sum of both offset sets and bends the bones. Call after the mixer. */
  apply(
    posture: PoseOffsets | undefined,
    gesture: PoseOffsets | undefined,
    blendSeconds: number,
    delta: number,
  ): void;
}

const offset = new THREE.Quaternion();
const euler = new THREE.Euler();
const target = new THREE.Vector3();

/**
 * Bone offsets in the character's own axes, layered over whatever clip is playing. They are
 * rig-independent because each one is carried into the bone's frame through the rest orientation.
 * Create it before the first animation frame, while the skeleton is still at rest.
 */
export function createPoseLayer(root: THREE.Object3D): PoseLayer {
  const bones: PoseBoneState[] = [];
  const found = new Set<string>();
  root.traverse((object) => {
    const name = object.name.replace(/^mixamorig:?/, '');
    if (!POSE_BONES.has(name) || found.has(name)) return;
    found.add(name);
    const parentRest = new THREE.Quaternion();
    for (let p = object.parent; p && p !== root; p = p.parent) {
      parentRest.premultiply(p.quaternion);
    }
    bones.push({
      object,
      name: name as PoseBone,
      parentRest,
      parentRestInverse: parentRest.clone().invert(),
      current: new THREE.Vector3(),
      saved: new THREE.Quaternion(),
      bent: false,
    });
  });

  return {
    restore() {
      for (const bone of bones) {
        if (!bone.bent) continue;
        bone.object.quaternion.copy(bone.saved);
        bone.bent = false;
      }
    },
    apply(posture, gesture, blendSeconds, delta) {
      const k = blendSeconds > 0 ? 1 - Math.exp((-3 * Math.max(0, delta)) / blendSeconds) : 1;
      for (const bone of bones) {
        const a = posture?.[bone.name];
        const b = gesture?.[bone.name];
        target.set(
          (a?.[0] ?? 0) + (b?.[0] ?? 0),
          (a?.[1] ?? 0) + (b?.[1] ?? 0),
          (a?.[2] ?? 0) + (b?.[2] ?? 0),
        );
        bone.current.lerp(target, k);
        if (bone.current.length() < NEGLIGIBLE_DEGREES) continue;
        euler.set(
          THREE.MathUtils.degToRad(bone.current.x),
          THREE.MathUtils.degToRad(bone.current.y),
          THREE.MathUtils.degToRad(bone.current.z),
        );
        offset.setFromEuler(euler);
        bone.saved.copy(bone.object.quaternion);
        // local' = parent⁻¹ · offset · parent · local
        bone.object.quaternion
          .premultiply(bone.parentRest)
          .premultiply(offset)
          .premultiply(bone.parentRestInverse);
        bone.bent = true;
      }
    },
  };
}
