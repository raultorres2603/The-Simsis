import {
  EMPTY_EQUIPMENT,
  HAIR_COLORS,
  paletteColor,
  type Equipment,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import * as THREE from 'three';
import {
  classifyCharacterMesh,
  tintNativeHair,
  type CharacterMeshPart,
  type OriginalMaterials,
} from '../scene/characterTint';
import {
  HAIR_PART_COLOR,
  equippedProceduralVisual,
  equippedVisual,
  type AccessoryAnchor,
  type AccessoryMesh,
  type CosmeticPart,
  type MaterialVisual,
  type PatternId,
} from './cosmeticVisuals';
import { getAccessoryGeometry } from './accessoryMeshes';
import { instantiateAccessoryModel, type AccessoryModelSpec } from './accessoryModels';
import { getClothPattern, getGrainNormal, getWeaveNormal } from './surfaceMaps';
import type { DetailLevel, MaterialQuality } from '../settings/GraphicsConfig';

/**
 * Cosmetic layer on top of the creator tint.
 *
 * - Top/bottom/shoes variants and hair dyes swap a mesh's material for a cached
 *   variant derived from the shared original material.
 * - Head, face and bag items are rigid parts parented to a bone, expressed in
 *   body-height metres through a rest-pose compensation group.
 * - Everything cached (materials, unit geometries, pattern textures) is shared
 *   by every character and never disposed per instance, so swapping a preview
 *   allocates nothing after first use.
 */

// ---------------------------------------------------------------------------
// Shared caches
// ---------------------------------------------------------------------------

const PATTERN_SIZE = 32;
const patternTextures = new Map<PatternId, THREE.DataTexture>();

function patternValue(pattern: PatternId, x: number, y: number): number {
  switch (pattern) {
    case 'stripes':
      return Math.floor(y / 4) % 2 === 0 ? 255 : 196;
    case 'checker':
      return (Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0 ? 255 : 200;
    case 'plaid': {
      const vertical = Math.floor(x / 8) % 2 === 0;
      const horizontal = Math.floor(y / 8) % 2 === 0;
      return vertical && horizontal ? 190 : vertical || horizontal ? 225 : 255;
    }
    case 'dots': {
      const dx = (x % 8) - 4;
      const dy = (y % 8) - 4;
      return dx * dx + dy * dy < 5 ? 190 : 255;
    }
    case 'splatter': {
      // Deterministic hash so the pattern is identical on every client.
      const hash = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0;
      return hash % 11 < 2 ? 175 : 255;
    }
  }
}

/** A small shared grey map: it darkens the tint colour instead of replacing it. */
export function getPatternTexture(pattern: PatternId): THREE.DataTexture {
  const cached = patternTextures.get(pattern);
  if (cached) return cached;

  const data = new Uint8Array(PATTERN_SIZE * PATTERN_SIZE * 4);
  for (let y = 0; y < PATTERN_SIZE; y += 1) {
    for (let x = 0; x < PATTERN_SIZE; x += 1) {
      const value = patternValue(pattern, x, y);
      const offset = (y * PATTERN_SIZE + x) * 4;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, PATTERN_SIZE, PATTERN_SIZE, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  patternTextures.set(pattern, texture);
  return texture;
}

const variantMaterials = new WeakMap<THREE.Material, Map<string, THREE.MeshStandardMaterial>>();

function variantFor(
  source: THREE.Material,
  key: string,
  create: (source: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
): THREE.Material {
  if (!(source instanceof THREE.MeshStandardMaterial)) return source;
  let byKey = variantMaterials.get(source);
  if (!byKey) {
    byKey = new Map();
    variantMaterials.set(source, byKey);
  }
  let variant = byKey.get(key);
  if (!variant) {
    variant = create(source);
    byKey.set(key, variant);
  }
  return variant;
}

/** A Standard material cloned into a Physical one (for sheen and clearcoat) without losing its maps. */
function toPhysical(source: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  if (source instanceof THREE.MeshPhysicalMaterial) return source.clone();
  const physical = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(physical, source);
  // `copy` resets the shader defines of a Standard material; Physical needs its own back.
  physical.defines = { STANDARD: '', PHYSICAL: '' };
  return physical;
}

const fabricNormals = new Map<'weave' | 'grain', THREE.Texture>();

/** Shared normal maps with a repeat tuned for the character UV layout (cloth is finer than leather). */
function clothNormal(kind: 'weave' | 'grain'): THREE.Texture {
  let texture = fabricNormals.get(kind);
  if (!texture) {
    texture = (kind === 'weave' ? getWeaveNormal() : getGrainNormal()).clone();
    texture.repeat.set(kind === 'weave' ? 20 : 10, kind === 'weave' ? 20 : 10);
    texture.needsUpdate = true;
    fabricNormals.set(kind, texture);
  }
  return texture;
}

function lighter(color: string, amount: number): THREE.Color {
  return new THREE.Color(color).lerp(new THREE.Color('#ffffff'), amount);
}

/**
 * A worn garment variant. Surface realism follows the graphics tier:
 * - basic: tint colour and a coarse pattern, matte (cheapest)
 * - standard: smooth pattern, woven-cloth or leather normal map, fabric roughness
 * - physical: adds fabric sheen (cloth) or a light clearcoat (leather shoes)
 */
function materialVariant(
  source: THREE.Material,
  visual: MaterialVisual,
  quality: MaterialQuality,
): THREE.Material {
  return variantFor(
    source,
    `m:${quality}:${visual.color}:${visual.pattern ?? '-'}:${visual.roughness ?? ''}`,
    (original) => {
      const isShoe = visual.slot === 'shoes';
      const m = quality === 'physical' ? toPhysical(original) : original.clone();
      m.color.set(visual.color);
      m.metalness = 0;
      if (quality === 'basic') {
        m.roughness = visual.roughness ?? 0.85;
        m.map = visual.pattern ? getPatternTexture(visual.pattern) : null;
      } else {
        m.roughness = visual.roughness ?? (isShoe ? 0.58 : 0.86);
        m.map = visual.pattern ? getClothPattern(visual.pattern) : null;
        m.normalMap = clothNormal(isShoe ? 'grain' : 'weave');
        m.normalScale.set(isShoe ? 0.6 : 0.7, isShoe ? 0.6 : 0.7);
      }
      if (m instanceof THREE.MeshPhysicalMaterial) {
        if (isShoe) {
          m.clearcoat = 0.2;
          m.clearcoatRoughness = 0.4;
        } else {
          m.sheen = 0.65;
          m.sheenRoughness = 0.5;
          m.sheenColor = lighter(visual.color, 0.5);
        }
      }
      m.needsUpdate = true;
      return m;
    },
  );
}

function hairVariant(source: THREE.Material, color: string): THREE.Material {
  return variantFor(source, `h:${color}`, (original) => {
    const m = original.clone();
    tintNativeHair(m, color);
    return m;
  });
}

const unitGeometries = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 14, 10),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 16, 1),
} as const;

/** One shared vertex-colour material for every accessory GLB (spec 5.2). */
let meshMaterial: THREE.MeshStandardMaterial | null = null;

function accessoryMeshMaterial(): THREE.MeshStandardMaterial {
  meshMaterial ??= new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    metalness: 0,
  });
  return meshMaterial;
}

const partMaterials = new Map<string, THREE.MeshStandardMaterial>();

function partMaterial(color: string, roughness: number, metalness: number) {
  const key = `${color}:${roughness}:${metalness}`;
  let cached = partMaterials.get(key);
  if (!cached) {
    cached = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    partMaterials.set(key, cached);
  }
  return cached;
}

// ---------------------------------------------------------------------------
// Bone frames
// ---------------------------------------------------------------------------

/** Bone name patterns per anchor. `head` must not match `HeadTop_End`. */
const ANCHOR_BONES: Record<AccessoryAnchor, readonly RegExp[]> = {
  head: [/head$/i],
  back: [/spine2$/i, /spine1$/i, /chest$/i],
  /** Right wrist; the held drink rides here. */
  hand: [/righthand$/i, /hand_?r$/i],
};

export interface AttachmentFrame {
  readonly bone: THREE.Object3D;
  /** Bone rotation relative to the character root in the rest pose. */
  readonly restQuaternion: THREE.Quaternion;
  /** Mean bone scale relative to the character root in the rest pose. */
  readonly restScale: number;
}

export type AttachmentFrames = Partial<Record<AccessoryAnchor, AttachmentFrame>>;

/**
 * Captures the rest-pose frame of every anchor bone. Call once, right after the
 * scene is cloned and before any animation has been sampled; later (animated)
 * poses must not be used because the compensation is defined at rest.
 */
export function captureAttachmentFrames(root: THREE.Object3D): AttachmentFrames {
  root.updateMatrixWorld(true);
  const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const bones: THREE.Object3D[] = [];
  root.traverse((object) => {
    if ((object as THREE.Bone).isBone) bones.push(object);
  });

  const frames: AttachmentFrames = {};
  for (const anchor of Object.keys(ANCHOR_BONES) as AccessoryAnchor[]) {
    for (const pattern of ANCHOR_BONES[anchor]) {
      const bone = bones.find((candidate) => pattern.test(candidate.name));
      if (!bone) continue;
      const relative = new THREE.Matrix4().multiplyMatrices(inverseRoot, bone.matrixWorld);
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      relative.decompose(position, quaternion, scale);
      const mean = (Math.abs(scale.x) + Math.abs(scale.y) + Math.abs(scale.z)) / 3;
      if (!(mean > 0)) continue;
      frames[anchor] = { bone, restQuaternion: quaternion, restScale: mean };
      break;
    }
  }
  return frames;
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

export interface CosmeticsContext {
  readonly originals: OriginalMaterials;
  readonly frames: AttachmentFrames;
  /** The uniform scale that fits the GLB to the world height. */
  readonly fitScale: number;
  /** Accessories cast shadows only on High and Ultra. */
  readonly castShadow: boolean;
  readonly appearance: Pick<AvatarAppearance, 'hairColor'>;
  /** Surface realism of the current graphics tier. */
  readonly materialQuality: MaterialQuality;
  /** Geometry detail of the current graphics tier. */
  readonly detail: DetailLevel;
  /**
   * TASK-059: the character wardrobe draws the clothes and hair (garment meshes
   * and hair cards), so the material swaps, hair hiding and rigid hairpieces
   * are skipped; only the accessories are attached.
   */
  readonly wardrobe?: boolean;
}

/** The bag swings around this point of the upper back (body metres). */
export const BAG_PIVOT = [0, 0.12, -0.08] as const;
export const BAG_PIVOT_NAME = 'cosmetic-bag-pivot';

export interface CosmeticsHandle {
  /** Puts back every swapped material and visibility and removes attached parts. */
  restore: () => void;
  /** Number of rigid meshes this application added (for tests and dev tooling). */
  readonly attachedMeshes: number;
}

const NOOP_HANDLE: CosmeticsHandle = { restore: () => undefined, attachedMeshes: 0 };

function buildPart(part: CosmeticPart, hairColor: string, castShadow: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(
    unitGeometries[part.shape],
    partMaterial(
      part.color === HAIR_PART_COLOR ? hairColor : part.color,
      part.roughness ?? 0.8,
      part.metalness ?? 0,
    ),
  );
  mesh.position.set(...part.position);
  if (part.rotation) mesh.rotation.set(...part.rotation);
  // Unit geometries: the size is the scale (cylinder: radius X/Z, height Y).
  mesh.scale.set(...part.size);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  return mesh;
}

function buildAccessoryMesh(
  placement: AccessoryMesh,
  geometry: THREE.BufferGeometry,
  castShadow: boolean,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, accessoryMeshMaterial());
  mesh.position.set(...placement.position);
  if (placement.rotation) mesh.rotation.set(...placement.rotation);
  mesh.scale.setScalar(placement.scale);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Applies the worn items to a cloned character scene that already carries the
 * creator tint. Safe to call repeatedly: call `restore()` on the previous handle
 * first. With nothing worn it does no work and returns a no-op handle.
 */
export function applyCosmetics(
  root: THREE.Object3D,
  equipment: Equipment | undefined,
  context: CosmeticsContext,
): CosmeticsHandle {
  const worn = equipment ?? EMPTY_EQUIPMENT;
  // With the wardrobe the fitted MakeHuman items are its job; without it they fall back.
  const visualOf = context.wardrobe ? equippedVisual : equippedProceduralVisual;
  const slotVisual = {
    top: visualOf(worn, 'top'),
    bottom: visualOf(worn, 'bottom'),
    shoes: visualOf(worn, 'shoes'),
    hairColor: visualOf(worn, 'hairColor'),
    hairStyle: visualOf(worn, 'hairStyle'),
    head: visualOf(worn, 'head'),
    face: visualOf(worn, 'face'),
    bag: visualOf(worn, 'bag'),
  };
  if (Object.values(slotVisual).every((visual) => visual === null)) return NOOP_HANDLE;

  const swapped: {
    mesh: THREE.Mesh;
    material: THREE.Material | THREE.Material[];
    visible: boolean;
  }[] = [];
  const hairDye = slotVisual.hairColor?.kind === 'hairColor' ? slotVisual.hairColor : null;
  // A hat covers the hair: the rigid hairpiece would poke through the crown, so
  // with a head item worn the character keeps its own hair under the hat.
  const hairpieceShown =
    !context.wardrobe && slotVisual.hairStyle?.kind === 'hairpiece' && slotVisual.head === null;
  const hidesHair = hairpieceShown;
  const hairColor = hairDye?.color ?? paletteColor(HAIR_COLORS, context.appearance.hairColor);

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.wardrobe) return;
    const part: CharacterMeshPart = classifyCharacterMesh(object.name);
    if (part !== 'top' && part !== 'bottom' && part !== 'shoes' && part !== 'hair') return;
    // With the wardrobe the garments carry the shop materials; only the dye of
    // the preset's own hair (the 'native' style) is still applied here.
    if (context.wardrobe && part !== 'hair') return;

    const source = context.originals.get(object) ?? object.material;
    if (Array.isArray(source)) return;

    let next: THREE.Material | null = null;
    if (part === 'hair') {
      if (hairDye) next = hairVariant(source, hairDye.color);
    } else {
      const visual = slotVisual[part];
      if (visual?.kind === 'material')
        next = materialVariant(source, visual, context.materialQuality);
    }

    const hide = part === 'hair' && hidesHair;
    if (!next && !hide) return;

    swapped.push({ mesh: object, material: object.material, visible: object.visible });
    if (next) object.material = next;
    if (hide) object.visible = false;
  });

  const anchors = new Map<AccessoryAnchor, THREE.Group>();
  let attachedMeshes = 0;
  const attachParts = (
    anchor: AccessoryAnchor,
    parts: readonly CosmeticPart[],
    placement?: AccessoryMesh,
    model?: AccessoryModelSpec,
    pivot = false,
  ) => {
    const frame = context.frames[anchor];
    if (!frame) return;
    let anchorGroup = anchors.get(anchor);
    if (!anchorGroup) {
      anchorGroup = new THREE.Group();
      anchorGroup.name = `cosmetic-${anchor}`;
      // Cancel the bone's rest rotation/scale so children are in body metres.
      anchorGroup.quaternion.copy(frame.restQuaternion).invert();
      anchorGroup.scale.setScalar(1 / (frame.restScale * context.fitScale));
      frame.bone.add(anchorGroup);
      anchors.set(anchor, anchorGroup);
    }
    let group: THREE.Object3D = anchorGroup;
    if (pivot) {
      // The bag hangs from a pivot bone that the wardrobe's spring swings; at
      // rest the parts sit exactly where they did without it.
      const hinge = new THREE.Bone();
      hinge.name = BAG_PIVOT_NAME;
      hinge.position.set(...BAG_PIVOT);
      const offset = new THREE.Group();
      offset.position.set(-BAG_PIVOT[0], -BAG_PIVOT[1], -BAG_PIVOT[2]);
      hinge.add(offset);
      anchorGroup.add(hinge);
      group = offset;
    }
    const geometry = placement ? getAccessoryGeometry(placement.path) : undefined;
    if (placement && geometry) {
      // The CC0 mesh replaces the procedural stand-in once it has loaded.
      group.add(buildAccessoryMesh(placement, geometry, context.castShadow));
      attachedMeshes += 1;
      return;
    }
    if (model) {
      for (const mesh of instantiateAccessoryModel(
        model,
        context.detail,
        context.materialQuality,
        context.castShadow,
      )) {
        group.add(mesh);
        attachedMeshes += 1;
      }
      return;
    }
    for (const part of parts) {
      group.add(buildPart(part, hairColor, context.castShadow));
      attachedMeshes += 1;
    }
  };

  for (const slot of ['head', 'face', 'bag', 'hairStyle'] as const) {
    const visual = slotVisual[slot];
    if (visual?.kind === 'hairpiece' && !hairpieceShown) continue;
    if (visual?.kind === 'accessory' || visual?.kind === 'hairpiece') {
      attachParts(
        visual.anchor,
        visual.parts,
        visual.kind === 'accessory' ? visual.mesh : undefined,
        visual.kind === 'accessory' ? visual.model : undefined,
        slot === 'bag',
      );
    }
  }

  // Accessories own their materials: a later tint pass (a skin texture that
  // arrives) must leave them alone.
  for (const group of anchors.values()) {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) object.userData.wardrobe = true;
    });
  }

  return {
    attachedMeshes,
    restore: () => {
      for (const entry of swapped) {
        entry.mesh.material = entry.material;
        entry.mesh.visible = entry.visible;
      }
      for (const group of anchors.values()) {
        group.removeFromParent();
        group.clear();
      }
    },
  };
}
