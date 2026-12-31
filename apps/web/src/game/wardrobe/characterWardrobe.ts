import type { Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import * as THREE from 'three';
import { BAG_PIVOT_NAME, type AttachmentFrames } from '../cosmetics/applyCosmetics';
import {
  equippedProceduralVisual,
  equippedVisual,
  resolveCosmeticColors,
  type PatternId,
} from '../cosmetics/cosmeticVisuals';
import { resolveCharacterTint } from '../scene/characterTint';
import { analyzeBodyRig, type BodyRig } from './bodyRig';
import { createFacialHair, facialHairStyle } from './facialHair';
import { createSkinFillMaterial, garmentMaterials, hardwareMaterial } from './fabricMaterials';
import { buildGarment, type GarmentBuild, type PendantSpec } from './garmentBuilder';
import { DEFAULT_GARMENTS, getGarmentSpec, type GarmentSpec } from './garmentCatalog';
import { createHair, resolveHairStyle, type HairInstance, type HairStyleId } from './hairCards';
import { SpringBoneSystem, type SphereCollider } from './springBones';
import type { MotionBudget, WardrobeQuality } from './wardrobeQuality';
import { clothDetailOf } from './wardrobeQuality';
import { isMakeHumanBody } from '../makehuman/bodyCoverage';
import type { ClothFrame } from '../cloth/clothPart';
import { crouchOf } from '../cloth/crouch';
import { WornOutfit } from '../makehuman/wornOutfit';
import {
  resolveWornLooks,
  type Undress,
  type WornLook as FittedLook,
} from '../makehuman/wornLooks';

/**
 * TASK-059 character wardrobe: everything one character wears.
 *
 * - Garments: skinned meshes built from the body (see `garmentBuilder`),
 *   bound to the character's own skeleton, so every clip deforms them.
 *   The original top, bottom, shoe and hair meshes are hidden, not recoloured.
 * - Hair: alpha-tested hair cards on the head bone with spring-bone chains.
 * - Facial hair: a shell and cards on the face's own skin (see `facialHair`).
 * - Secondary motion: hair and hood-drawstring spring chains, a bag pendulum
 *   and the cloth of `game/cloth`. The motion scheduler decides per frame whether
 *   this character may simulate; otherwise everything holds its rest pose.
 *
 * Everything this class adds carries `userData.wardrobe` so the tint pass and
 * mesh setup leave it alone. `dispose()` restores the original scene.
 */

/** Seconds between the bones and the cloth when a character comes into the budget or leaves it. */
const CLOTH_FADE_SECONDS = 0.25;

type GarmentSlot = 'top' | 'bottom' | 'shoes';
const GARMENT_SLOTS: readonly GarmentSlot[] = ['top', 'bottom', 'shoes'];

export interface WornLook {
  readonly slot: GarmentSlot;
  readonly specKey: string;
  readonly spec: GarmentSpec;
  readonly color: string;
  readonly pattern?: PatternId;
}

/** What each garment slot shows: the equipped item's build, else the default one. */
export function resolveWornGarments(
  appearance: AvatarAppearance,
  equipment: Equipment,
): WornLook[] {
  const palette = resolveCharacterTint(appearance);
  return GARMENT_SLOTS.map((slot) => {
    const id = equipment[slot];
    const visual = equippedProceduralVisual(equipment, slot);
    const material = visual?.kind === 'material' ? visual : null;
    const itemSpec = id && material ? getGarmentSpec(id) : undefined;
    const spec = itemSpec && itemSpec.kind === slot ? itemSpec : DEFAULT_GARMENTS[slot];
    return {
      slot,
      specKey: itemSpec && itemSpec.kind === slot ? id! : `default-${slot}`,
      spec,
      color: material?.color ?? palette[slot],
      pattern: material?.pattern,
    };
  });
}

export function wardrobeHairStyle(appearance: AvatarAppearance, equipment: Equipment): HairStyleId {
  const barber = equippedVisual(equipment, 'hairStyle') ? equipment.hairStyle : null;
  return resolveHairStyle(appearance.hairStyle, barber);
}

function wardrobeWearsHat(equipment: Equipment): boolean {
  return equippedVisual(equipment, 'head') !== null;
}

/**
 * The structure of a wardrobe (which geometry and programs it uses). Colour
 * changes keep the key; a new garment, hairstyle or tier changes it.
 */
export function wardrobeStructureKey(
  appearance: AvatarAppearance,
  equipment: Equipment,
  quality: WardrobeQuality,
  fitted: readonly FittedLook[] = [],
): string {
  const garments = resolveWornGarments(appearance, equipment)
    .map((look) => `${look.specKey}:${look.pattern ?? ''}`)
    .join(',');
  const hair = `${wardrobeHairStyle(appearance, equipment)}:${wardrobeWearsHat(equipment) ? 'hat' : ''}`;
  const worn = fitted.map((look) => look.asset).join(',');
  return `${appearance.characterModel}|${garments}|${worn}|${hair}|${facialHairStyle(appearance.facialHair) ?? ''}|${quality.garmentSegments}|${quality.hairCardDensity}|${quality.fabricMaps}|${quality.physicalFabric}`;
}

export interface WardrobeOptions {
  /** The cloned, tinted character scene. */
  readonly scene: THREE.Object3D;
  readonly appearance: AvatarAppearance;
  readonly equipment: Equipment;
  readonly frames: AttachmentFrames;
  readonly fitScale: number;
  readonly quality: WardrobeQuality;
  readonly castShadow: boolean;
  /** The character of this player. */
  readonly isLocal?: boolean;
  /** The fitted MakeHuman items; resolved from the equipment when omitted. */
  readonly fitted?: readonly FittedLook[];
  /** What is off (TASK-091). */
  readonly undress?: Undress;
}

export interface WardrobeStepStats {
  springSteps: number;
}

function markWardrobe(object: THREE.Object3D): void {
  object.traverse((node) => {
    node.userData.wardrobe = true;
  });
}

/** Cancels the rest rotation and scale of an anchor bone: children are in body metres. */
function anchorGroup(
  frame: NonNullable<AttachmentFrames['back']>,
  fitScale: number,
  name: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  group.quaternion.copy(frame.restQuaternion).invert();
  group.scale.setScalar(1 / (frame.restScale * fitScale));
  frame.bone.add(group);
  return group;
}

export class CharacterWardrobe {
  readonly rig: BodyRig | null;
  readonly garments: THREE.SkinnedMesh[] = [];
  readonly hair: HairInstance | null = null;
  /** The fitted MakeHuman items; null on a model without MakeHuman bodies. */
  readonly outfit: WornOutfit | null = null;
  private readonly hidden: { object: THREE.Object3D; visible: boolean }[] = [];
  private readonly owned: THREE.Material[] = [];
  private readonly ownedGeometry: THREE.BufferGeometry[] = [];
  private readonly attached: THREE.Object3D[] = [];
  private pendantSprings: SpringBoneSystem | null = null;
  private bagSprings: SpringBoneSystem | null = null;
  private bagPivot: THREE.Object3D | null = null;
  private readonly wantsBag: boolean;
  private bagColliderGroup: THREE.Group | null = null;
  private bagRetry = 0;
  private simulating = false;
  /** 0 on the bones, 1 all cloth. */
  private clothBlend = 0;
  readonly triangles: number;

  constructor(private readonly options: WardrobeOptions) {
    const { scene, appearance, equipment, quality } = options;
    this.rig = analyzeBodyRig(scene);
    this.wantsBag = equippedVisual(equipment, 'bag') !== null;
    let triangles = 0;
    const rig = this.rig;
    if (!rig) {
      this.triangles = 0;
      return;
    }

    const skinMesh = rig.parts.get('skin')?.mesh;
    const bodyMaterial = Array.isArray(skinMesh?.material)
      ? skinMesh?.material[0]
      : skinMesh?.material;
    const skinFill = createSkinFillMaterial(bodyMaterial, handUvs(rig));
    this.owned.push(skinFill);
    const parent = rig.reference.parent ?? scene;
    const pendants: PendantSpec[] = [];

    const makeHuman = skinMesh !== undefined && isMakeHumanBody(skinMesh.geometry);
    const fitted = makeHuman ? (options.fitted ?? resolveWornLooks(appearance, equipment)) : [];
    // A MakeHuman body brings its own default outfit; the shop garments are fitted files.
    const looks = makeHuman ? [] : resolveWornGarments(appearance, equipment);
    if (makeHuman) {
      const castShadow = options.castShadow;
      const outfit = new WornOutfit({
        scene,
        rig,
        appearance,
        looks: fitted,
        castShadow,
        undress: options.undress,
        cloth: clothDetailOf(quality, options.isLocal === true),
      });
      (this as { outfit: WornOutfit | null }).outfit = outfit;
      triangles += outfit.triangles;
      for (const part of outfit.covered) {
        const original = rig.parts.get(part)?.mesh;
        if (original) this.hide(original);
      }
    }

    for (const look of looks) {
      const build: GarmentBuild | null = buildGarment(rig, look.spec, look.specKey, quality);
      if (!build) continue;
      const materials = garmentMaterials(
        look.spec,
        look.color,
        look.pattern,
        build.baseMetresPerUv,
        skinFill,
        quality,
      );
      const mesh = new THREE.SkinnedMesh(build.geometry, materials);
      mesh.name = `wardrobe-${look.slot}`;
      mesh.bind(rig.skeleton, rig.reference.bindMatrix);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      markWardrobe(mesh);
      this.garments.push(mesh);
      this.attached.push(mesh);
      triangles += build.triangles;
      pendants.push(...build.pendants);

      const original = rig.parts.get(look.slot)?.mesh;
      if (original) this.hide(original);
    }

    // Hair cards replace the original hair mesh, except for the 'native' style:
    // the preset's own GLB haircut stays (tinted and dyed by the cosmetics).
    const hairStyle = wardrobeHairStyle(appearance, equipment);
    if (options.frames.head && hairStyle !== 'native' && !makeHuman) {
      const color = resolveCosmeticColors(appearance, equipment).hair;
      const hair = createHair({
        rig,
        head: options.frames.head,
        back: options.frames.back,
        fitScale: options.fitScale,
        style: hairStyle,
        color,
        hat: wardrobeWearsHat(equipment),
        quality,
        castShadow: options.castShadow,
      });
      markWardrobe(hair.group);
      (this as { hair: HairInstance | null }).hair = hair;
      triangles += hair.triangles;
      const original = rig.parts.get('hair')?.mesh;
      if (original) this.hide(original);
    }

    const facial = facialHairStyle(appearance.facialHair);
    if (facial && !makeHuman) {
      const color = resolveCosmeticColors(appearance, equipment).hair;
      const built = createFacialHair(rig, facial, color, quality);
      for (const mesh of built.meshes) {
        parent.add(mesh);
        markWardrobe(mesh);
        this.attached.push(mesh);
      }
      triangles += built.triangles;
    }

    if (pendants.length > 0) this.createPendants(rig, pendants, equipment);
    this.triangles = triangles;
  }

  private hide(object: THREE.Object3D): void {
    this.hidden.push({ object, visible: object.visible });
    object.visible = false;
  }

  /** Hood drawstrings: two-bone chains on the bone they hang from. */
  private createPendants(
    rig: BodyRig,
    pendants: readonly PendantSpec[],
    equipment: Equipment,
  ): void {
    const back = this.options.frames.back;
    const top = equippedProceduralVisual(equipment, 'top');
    const color = new THREE.Color(
      top?.kind === 'material' ? top.color : resolveCharacterTint(this.options.appearance).top,
    );
    const cord = new THREE.MeshStandardMaterial({
      color: color.multiplyScalar(0.92),
      roughness: 0.85,
    });
    cord.name = 'wardrobe-drawstring';
    this.owned.push(cord);
    const tip = hardwareMaterial('metal');
    const chains = [];
    for (const pendant of pendants) {
      const boneIndex = rig.boneIndex.get(pendant.bone);
      if (boneIndex === undefined) continue;
      const bone = rig.skeleton.bones[boneIndex]!;
      // Bind space → this bone's local space, split into a placement frame.
      const toLocal = new THREE.Matrix4().multiplyMatrices(
        rig.skeleton.boneInverses[boneIndex]!,
        rig.reference.bindMatrix,
      );
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      toLocal.decompose(position, quaternion, scale);
      const frame = new THREE.Group();
      frame.name = 'wardrobe-pendant';
      frame.position.copy(pendant.origin).applyMatrix4(toLocal);
      frame.quaternion.copy(quaternion);
      // Children in metres along the bind axes.
      frame.scale.setScalar(((scale.x + scale.y + scale.z) / 3) * rig.unitsPerMetre);
      bone.add(frame);
      this.attached.push(frame);

      const half = pendant.length / 2;
      const segment = new THREE.CylinderGeometry(pendant.radius, pendant.radius, half, 5, 1);
      segment.translate(0, -half / 2, 0);
      this.ownedGeometry.push(segment);
      const upper = new THREE.Bone();
      const lower = new THREE.Bone();
      lower.position.set(0, -half, 0);
      upper.add(lower);
      frame.add(upper);
      upper.add(new THREE.Mesh(segment, cord));
      lower.add(new THREE.Mesh(segment, cord));
      const aglet = new THREE.CylinderGeometry(
        pendant.radius * 1.4,
        pendant.radius * 1.4,
        0.016,
        6,
        1,
      );
      aglet.translate(0, -half - 0.004, 0);
      this.ownedGeometry.push(aglet);
      lower.add(new THREE.Mesh(aglet, tip));
      markWardrobe(frame);
      chains.push({
        bones: [upper, lower],
        tipOffset: new THREE.Vector3(0, -half, 0),
        settings: {
          stiffness: 1.1,
          drag: 0.3,
          gravity: 1.4,
          hitRadius: pendant.radius * 2,
          maxAngle: 1.1,
        },
      });
    }
    if (chains.length === 0) return;
    const colliders: SphereCollider[] = [];
    if (back) {
      const group = anchorGroup(back, this.options.fitScale, 'wardrobe-chest-collider');
      markWardrobe(group);
      this.attached.push(group);
      colliders.push({ object: group, offset: new THREE.Vector3(0, -0.06, 0.0), radius: 0.1 });
    }
    this.pendantSprings = new SpringBoneSystem(chains, colliders, this.options.quality.springHz);
  }

  /**
   * The bag hangs from a pivot that `applyCosmetics` creates. Cosmetics can be
   * rebuilt independently, so the pivot is looked up again when it detaches.
   */
  private ensureBag(): SpringBoneSystem | null {
    if (!this.wantsBag) return null;
    if (this.bagPivot?.parent && this.bagSprings) return this.bagSprings;
    this.bagSprings?.dispose();
    this.bagSprings = null;
    this.bagPivot = null;
    // The pivot appears once the cosmetics effect has run; retry a scene
    // search only every 30 calls instead of every frame.
    if (this.bagRetry > 0) {
      this.bagRetry -= 1;
      return null;
    }
    const pivot = this.options.scene.getObjectByName(BAG_PIVOT_NAME);
    if (!(pivot instanceof THREE.Bone)) {
      this.bagRetry = 30;
      return null;
    }
    this.bagPivot = pivot;
    const colliders: SphereCollider[] = [];
    const back = this.options.frames.back;
    if (back) {
      if (!this.bagColliderGroup) {
        this.bagColliderGroup = anchorGroup(back, this.options.fitScale, 'wardrobe-back-collider');
        markWardrobe(this.bagColliderGroup);
        this.attached.push(this.bagColliderGroup);
      }
      colliders.push({
        object: this.bagColliderGroup,
        offset: new THREE.Vector3(0, -0.1, 0),
        radius: 0.09,
      });
    }
    this.bagSprings = new SpringBoneSystem(
      [
        {
          bones: [pivot],
          tipOffset: new THREE.Vector3(0, -0.25, -0.05),
          settings: { stiffness: 2.6, drag: 0.45, gravity: 0.6, hitRadius: 0.02, maxAngle: 0.35 },
        },
      ],
      colliders,
      this.options.quality.springHz,
    );
    return this.bagSprings;
  }

  get springJoints(): number {
    return (
      (this.hair?.springs?.jointCount ?? 0) +
      (this.pendantSprings?.jointCount ?? 0) +
      (this.bagSprings?.jointCount ?? 0)
    );
  }

  get clothParticles(): number {
    return this.outfit?.cloths.reduce((sum, cloth) => sum + cloth.particles, 0) ?? 0;
  }

  /**
   * Moves the loose clothes, after the pose of the frame is final (TASK-096). Returns the steps
   * taken by all the particles.
   */
  updateCloth(frame: ClothFrame, isAllowed: boolean): number {
    const cloths = this.outfit?.cloths;
    if (!cloths?.length || !this.rig) return 0;
    const step = frame.delta / CLOTH_FADE_SECONDS;
    this.clothBlend = Math.min(1, Math.max(0, this.clothBlend + (isAllowed ? step : -step)));
    if (this.clothBlend > 0) this.options.scene.updateWorldMatrix(true, true);
    const blend = this.clothBlend > 0 ? this.clothBlend * (1 - crouchOf(this.rig)) : 0;
    if (blend === 0) {
      for (const cloth of cloths) cloth.stop();
      return 0;
    }
    const { skeleton } = this.rig;
    skeleton.update();
    let steps = 0;
    for (const cloth of cloths) steps += cloth.update(skeleton.boneMatrices!, frame, blend);
    return steps;
  }

  private readonly systems: SpringBoneSystem[] = [];

  private springSystems(): SpringBoneSystem[] {
    const systems = this.systems;
    systems.length = 0;
    if (this.hair?.springs) systems.push(this.hair.springs);
    if (this.pendantSprings) systems.push(this.pendantSprings);
    const bag = this.ensureBag();
    if (bag) systems.push(bag);
    return systems;
  }

  /**
   * Runs after the animation mixer. `allowed` is the scheduler's decision and the budget caps the rate.
   */
  update(delta: number, allowed: boolean, budget: MotionBudget, out: WardrobeStepStats): void {
    const simulate = allowed && budget.springHz > 0;
    const systems = this.springSystems();
    if (simulate !== this.simulating) {
      // Leaving the budget snaps to rest; joining re-seeds (no whip from stale tails).
      for (const system of systems) system.reset();
      this.simulating = simulate;
    }
    for (const system of systems) {
      system.setRate(simulate ? budget.springHz : 0);
      out.springSteps += system.update(delta);
    }
  }

  dispose(): void {
    this.outfit?.dispose();
    this.hair?.dispose();
    this.pendantSprings?.dispose();
    this.bagSprings?.dispose();
    // Garment geometry is cached per model and tier and the skeleton is the body's: neither is disposed here.
    for (const object of this.attached) object.removeFromParent();
    for (const entry of this.hidden) entry.object.visible = entry.visible;
    for (const material of this.owned) material.dispose();
    for (const geometry of this.ownedGeometry) geometry.dispose();
    this.garments.length = 0;
    this.attached.length = 0;
    this.hidden.length = 0;
    this.owned.length = 0;
    this.ownedGeometry.length = 0;
  }
}

/** UVs of the body vertices skinned mainly to the hands: always bare skin. */
function handUvs(rig: BodyRig): number[] {
  const skin = rig.parts.get('skin');
  const uv = skin?.geometry.getAttribute('uv');
  if (!skin || !uv) return [];
  const hands = new Set(
    (['LeftHand', 'RightHand'] as const)
      .map((bone) => rig.boneIndex.get(bone))
      .filter((index): index is number => index !== undefined),
  );
  const out: number[] = [];
  for (let i = 0; i < skin.dominant.length; i += 1) {
    if (hands.has(skin.dominant[i]!)) out.push(uv.getX(i), uv.getY(i));
  }
  return out;
}
