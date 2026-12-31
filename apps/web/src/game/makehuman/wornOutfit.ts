import * as THREE from 'three';
import {
  coveredBody,
  decodeVertexBits,
  disposeSharedGeometry,
  sinkSkin,
  unionBits,
  withoutBits,
} from './bodyCoverage';
import { bodySex } from './wornCatalog';
import { WornCloth, type ClothDetail } from '../cloth/wornCloth';
import { getCloth, getWorn } from './wornLoader';
import { DRESSED, bareParts, isOff, type BodyPart, type Undress, type WornLook } from './wornLooks';
import { createWornMaterial, type WornKind } from './wornMaterials';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { hairInHood, hairUnderHat, waistUnderTop } from './innerLayer';
import { jointOf, type BodyRig } from '../wardrobe/bodyRig';
import { moveWithFace } from './beardShapes';
import { twistGarment } from './twistGarment';
import { cutAtHeight, legCut, readShape } from './wornShape';

const PART_MESH: Readonly<Record<BodyPart, string>> = {
  top: 'Tops',
  bottom: 'Bottoms',
  shoes: 'Shoes',
};

function kindOf(slot: WornLook['slot']): WornKind {
  if (slot === 'hairStyle' || slot === 'beard') return 'hair';
  if (slot === 'ears' || slot === 'hands') return 'jewellery';
  return slot === 'face' ? 'glass' : 'cloth';
}

export interface WornOutfitInput {
  readonly scene: THREE.Object3D;
  readonly rig: BodyRig;
  readonly appearance: AvatarAppearance;
  readonly looks: readonly WornLook[];
  readonly castShadow: boolean;
  /** What is off: not even the default garment covers it (TASK-091). */
  readonly undress?: Undress;
  /** Null: every garment follows the bones. */
  readonly cloth?: ClothDetail | null;
}

/**
 * TASK-062: binds the loaded MakeHuman items to one character's skeleton and
 * cuts the skin they cover. An item that has not loaded is skipped, so the
 * default garment of that part keeps showing. `dispose` restores the body.
 */
export class WornOutfit {
  readonly meshes: THREE.SkinnedMesh[] = [];
  /** The garments with loose parts (TASK-096). */
  readonly cloths: WornCloth[] = [];
  /** Default garments and worn slots that a loaded item replaces. */
  readonly covered: ReadonlySet<BodyPart>;
  /** The looks that are on screen. */
  readonly shown: readonly WornLook[];
  readonly triangles: number;
  private readonly materials: THREE.Material[] = [];
  private readonly ownGeometry: THREE.BufferGeometry[] = [];
  /** Meshes of the body file whose triangles were cut, with their own geometry. */
  private readonly cut: { mesh: THREE.Mesh; source: THREE.BufferGeometry }[] = [];

  constructor(input: WornOutfitInput) {
    const { scene, rig } = input;
    const undress = input.undress ?? DRESSED;
    const looks = input.looks.filter((look) => !isOff(look, undress));
    const sex = bodySex(input.appearance.characterModel);
    const parent = rig.reference.parent ?? scene;
    const covered = new Set<BodyPart>();
    const shown: WornLook[] = [];
    const hidden: Uint8Array[] = [];
    const underCloth: Uint8Array[] = [];
    let triangles = 0;

    const hat = looks.find((look) => look.slot === 'head');
    const hatItem = hat ? getWorn(hat.asset, sex) : null;
    const hatShape = hatItem && !hatItem.shape.open ? hatItem.geometry : undefined;
    const isWorn = (part: BodyPart) =>
      looks.find((l) => l.covers.includes(part) && getWorn(l.asset, sex));
    const trousers = isWorn('bottom');
    const shoes = isWorn('shoes');
    const ankle = jointOf(rig, 'LeftFoot').y;
    const legs = legCut(
      trousers ? getWorn(trousers.asset, sex)!.shape : readShape(scene.userData),
      shoes ? getWorn(shoes.asset, sex)!.shape : {},
    );
    const top = isWorn('top');
    const hooded = Boolean(top && getWorn(top.asset, sex)!.shape.hood);
    const defaultTop = undress.bare.has('top') ? undefined : rig.parts.get('top')?.mesh.geometry;
    const topShape = top ? getWorn(top.asset, sex)!.geometry : defaultTop;
    const fitLegs = (geometry: THREE.BufferGeometry, part: BodyPart) => {
      if (part === 'bottom') {
        const waist = topShape ? waistUnderTop(geometry, topShape, rig) : geometry;
        if (legs.trousersBelow === undefined) return waist;
        const cut = cutAtHeight(waist, ankle + legs.trousersBelow, 'below');
        if (waist !== geometry) disposeSharedGeometry(waist);
        return cut;
      }
      if (part === 'shoes' && legs.shoesAbove !== undefined)
        return cutAtHeight(geometry, ankle + legs.shoesAbove, 'above');
      return geometry;
    };
    const found = scene.getObjectByName('Face');
    const face = found instanceof THREE.SkinnedMesh ? found : null;
    for (const look of looks) {
      const worn = getWorn(look.asset, sex);
      if (!worn || (hooded && look.slot === 'head')) continue;
      const kind = kindOf(look.slot);
      twistGarment(worn.geometry, rig);
      if (look.slot === 'beard' && face) moveWithFace(worn.geometry, face);
      let geometry = worn.geometry;
      if (hooded && look.slot === 'hairStyle') {
        geometry = hairInHood(geometry, rig);
      } else if (hatShape && look.slot === 'hairStyle') {
        geometry = hairUnderHat(geometry, hatShape, rig);
      } else if (look === trousers && look !== top) geometry = fitLegs(geometry, 'bottom');
      else if (look === shoes) geometry = fitLegs(geometry, 'shoes');
      if (geometry !== worn.geometry) this.ownGeometry.push(geometry);
      const material = createWornMaterial(look.asset, kind, look);
      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.name = `worn-${look.slot}`;
      mesh.userData.wardrobe = true;
      mesh.userData.wornAsset = look.asset;
      mesh.bind(rig.skeleton, rig.reference.bindMatrix);
      mesh.frustumCulled = false;
      mesh.castShadow = kind === 'cloth' || (kind === 'hair' && input.castShadow);
      mesh.receiveShadow = true;
      parent.add(mesh);
      this.meshes.push(mesh);
      this.materials.push(material);
      triangles += (geometry.getIndex()?.count ?? 0) / 3;
      shown.push(look);
      const file = input.cloth ? getCloth(look.asset, sex) : null;
      if (file && input.cloth) {
        const source = worn.geometry;
        underCloth.push(file.bare);
        this.cloths.push(new WornCloth({ mesh, source, file, rig, detail: input.cloth }));
      }
      hidden.push(file ? withoutBits(worn.hidden, file.bare) : worn.hidden);
      for (const part of look.covers) covered.add(part);
    }

    // Nothing takes the place of what is off: neither do the default garments.
    const isLoaded = (look: WornLook): boolean => getWorn(look.asset, sex) !== null;
    for (const part of bareParts(input.looks, undress, isLoaded)) covered.add(part);
    // What is left of the default outfit covers its own skin.
    const defaults = scene.userData.hidden as Record<string, string> | undefined;
    for (const part of ['top', 'bottom', 'shoes'] as const) {
      if (covered.has(part)) continue;
      hidden.push(decodeVertexBits(defaults?.[PART_MESH[part]]));
    }
    const covers = unionBits(hidden);
    for (const mesh of [rig.reference, face]) {
      if (mesh) this.replaceGeometry(mesh, coveredBody(mesh.geometry, covers));
    }
    // Only a cut body has vertices of its own to move.
    if (this.cut.some(({ mesh }) => mesh === rig.reference))
      sinkSkin(rig.reference.geometry, unionBits(underCloth));
    for (const part of ['bottom', 'shoes'] as const) {
      const mesh = rig.parts.get(part)?.mesh;
      if (mesh && !covered.has(part)) this.replaceGeometry(mesh, fitLegs(mesh.geometry, part));
    }
    this.covered = covered;
    this.shown = shown;
    this.triangles = triangles;
  }

  private replaceGeometry(mesh: THREE.Mesh, geometry: THREE.BufferGeometry): void {
    if (geometry === mesh.geometry) return;
    this.cut.push({ mesh, source: mesh.geometry });
    mesh.geometry = geometry;
  }

  dispose(): void {
    for (const { mesh, source } of this.cut) {
      disposeSharedGeometry(mesh.geometry);
      mesh.geometry = source;
    }
    this.cut.length = 0;
    for (const cloth of this.cloths) cloth.dispose();
    this.cloths.length = 0;
    for (const mesh of this.meshes) mesh.removeFromParent();
    for (const material of this.materials) material.dispose();
    for (const geometry of this.ownGeometry) disposeSharedGeometry(geometry);
    this.meshes.length = 0;
  }
}
