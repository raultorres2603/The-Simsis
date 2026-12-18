import { EMPTY_EQUIPMENT, SHOP_ITEMS, type Equipment } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { captureOriginalMaterials } from '../scene/characterTint';
import {
  BAG_PIVOT_NAME,
  applyCosmetics,
  captureAttachmentFrames,
  getPatternTexture,
  type CosmeticsContext,
} from './applyCosmetics';
import { getProceduralVisual } from './cosmeticVisuals';

const FIT_SCALE = 0.01;
const MESH_NAMES = ['Tops', 'Bottoms', 'Shoes', 'Hair', 'Body'] as const;
type MeshName = (typeof MESH_NAMES)[number];

/** Mixamo-like rig: a 0.01-scaled armature, hips → spine2 → head, head turned 90° in rest. */
function createCharacter() {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.scale.setScalar(0.01);
  const hips = new THREE.Bone();
  hips.name = 'mixamorigHips';
  const spine2 = new THREE.Bone();
  spine2.name = 'mixamorigSpine2';
  spine2.position.set(0, 100, 0);
  const head = new THREE.Bone();
  head.name = 'mixamorigHead';
  head.position.set(0, 70, 0);
  head.rotation.set(0, Math.PI / 2, 0);
  const headTop = new THREE.Bone();
  headTop.name = 'mixamorigHeadTop_End';
  headTop.position.set(0, 20, 0);
  head.add(headTop);
  spine2.add(head);
  hips.add(spine2);
  armature.add(hips);
  root.add(armature);

  const sourceMaterials = {} as Record<MeshName, THREE.MeshStandardMaterial>;
  for (const name of MESH_NAMES) {
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    sourceMaterials[name] = material;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.name = name;
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  return { root, head, spine2, sourceMaterials };
}

function context(
  root: THREE.Object3D,
  overrides: Partial<CosmeticsContext> = {},
): CosmeticsContext {
  return {
    originals: captureOriginalMaterials(root),
    frames: captureAttachmentFrames(root),
    fitScale: FIT_SCALE,
    castShadow: false,
    appearance: { hairColor: 1 },
    materialQuality: 'basic',
    detail: 'low',
    ...overrides,
  };
}

function meshNamed(root: THREE.Object3D, name: string): THREE.Mesh {
  let found: THREE.Mesh | null = null;
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.name === name) found = object;
  });
  return found!;
}

const worn = (patch: Partial<Equipment>): Equipment => ({ ...EMPTY_EQUIPMENT, ...patch });

describe('captureAttachmentFrames', () => {
  it('finds the head and upper spine bones and never the head-top end bone', () => {
    const { root, head, spine2 } = createCharacter();
    const frames = captureAttachmentFrames(root);
    expect(frames.head?.bone).toBe(head);
    expect(frames.back?.bone).toBe(spine2);
    expect(frames.head?.restScale).toBeCloseTo(0.01, 6);
  });

  it('returns no frame for a rig without the bones', () => {
    expect(captureAttachmentFrames(new THREE.Group())).toEqual({});
  });
});

describe('applyCosmetics', () => {
  it('does nothing and returns a harmless handle when nothing is worn', () => {
    const { root, sourceMaterials } = createCharacter();
    const handle = applyCosmetics(root, EMPTY_EQUIPMENT, context(root));
    expect(handle.attachedMeshes).toBe(0);
    expect(meshNamed(root, 'Tops').material).toBe(sourceMaterials.Tops);
    expect(() => handle.restore()).not.toThrow();
  });

  it('swaps top, bottom and shoe materials for cached variants and restores them', () => {
    const { root, sourceMaterials } = createCharacter();
    const ctx = context(root);
    const equipment = worn({
      top: 'top.kinetik.track-tee',
      bottom: 'bottom.ateliernorte.pleated-skirt',
      shoes: 'shoes.stridelab.neon-kicks',
    });

    const first = applyCosmetics(root, equipment, ctx);
    const top = meshNamed(root, 'Tops').material as THREE.MeshStandardMaterial;
    expect(top).not.toBe(sourceMaterials.Tops);
    expect(top.color.getHexString()).toBe('e4572e');
    expect(top.map).toBe(getPatternTexture('stripes'));
    expect((meshNamed(root, 'Bottoms').material as THREE.MeshStandardMaterial).map).toBe(
      getPatternTexture('plaid'),
    );
    expect((meshNamed(root, 'Shoes').material as THREE.MeshStandardMaterial).map).toBeNull();
    expect(sourceMaterials.Tops.color.getHexString()).toBe('ffffff');

    first.restore();
    expect(meshNamed(root, 'Tops').material).toBe(sourceMaterials.Tops);

    // Re-applying reuses the cached variant instead of allocating another.
    const second = applyCosmetics(root, equipment, ctx);
    expect(meshNamed(root, 'Tops').material).toBe(top);
    second.restore();
  });

  it('adds woven-cloth detail and fabric sheen as the material quality rises', () => {
    const equipment = worn({
      top: 'top.kinetik.track-tee',
      shoes: 'shoes.stridelab.trail-boots',
    });
    const top = (quality: 'basic' | 'standard' | 'physical') => {
      const { root } = createCharacter();
      const handle = applyCosmetics(root, equipment, context(root, { materialQuality: quality }));
      const material = meshNamed(root, 'Tops').material as THREE.MeshStandardMaterial;
      const shoes = meshNamed(root, 'Shoes').material as THREE.MeshStandardMaterial;
      handle.restore();
      return { material, shoes };
    };

    const basic = top('basic');
    expect(basic.material.normalMap).toBeNull();
    expect(basic.material.map).toBe(getPatternTexture('stripes'));

    const standard = top('standard');
    expect(standard.material.normalMap).not.toBeNull();
    expect(standard.material.map).not.toBe(getPatternTexture('stripes'));
    expect(standard.material).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(standard.shoes.normalMap).not.toBeNull();

    const physical = top('physical');
    expect(physical.material).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect((physical.material as THREE.MeshPhysicalMaterial).sheen).toBeGreaterThan(0);
    expect((physical.shoes as THREE.MeshPhysicalMaterial).clearcoat).toBeGreaterThan(0);
  });

  it('leaves a slot on the creator tint when nothing is worn there', () => {
    const { root, sourceMaterials } = createCharacter();
    const tinted = new THREE.MeshStandardMaterial({ color: '#123456' });
    const bottoms = meshNamed(root, 'Bottoms');
    bottoms.material = tinted;
    const ctx = context(root);
    bottoms.material = tinted;

    const handle = applyCosmetics(root, worn({ top: 'top.kinetik.track-tee' }), ctx);
    expect(bottoms.material).toBe(tinted);
    expect(meshNamed(root, 'Shoes').material).toBe(sourceMaterials.Shoes);
    handle.restore();
  });

  it('dyes the hair and hides it under a hairpiece that follows the dye', () => {
    const { root } = createCharacter();
    const handle = applyCosmetics(
      root,
      worn({ hairColor: 'hairColor.barber.copper', hairStyle: 'hairStyle.barber.bun' }),
      context(root),
    );
    const hair = meshNamed(root, 'Hair');
    expect(hair.visible).toBe(false);
    expect(handle.attachedMeshes).toBe(2);
    const piece = meshNamed(root, 'Hair')
      .parent!.getObjectByName('mixamorigHead')!
      .getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    expect((piece.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('b5651d');

    handle.restore();
    expect(hair.visible).toBe(true);
  });

  it('keeps the natural hair under a hat instead of poking a hairpiece through it', () => {
    const { root } = createCharacter();
    const handle = applyCosmetics(
      root,
      worn({ head: 'head.olastreet.bucket-hat', hairStyle: 'hairStyle.barber.quiff' }),
      context(root),
    );
    expect(meshNamed(root, 'Hair').visible).toBe(true);
    // Only the hat parts (crown and brim) are attached, no hairpiece parts.
    expect(handle.attachedMeshes).toBe(2);
    handle.restore();
  });

  it('recolours the hair mesh with a dye alone', () => {
    const { root } = createCharacter();
    const handle = applyCosmetics(
      root,
      worn({ hairColor: 'hairColor.barber.teal' }),
      context(root),
    );
    const hair = meshNamed(root, 'Hair');
    expect(hair.visible).toBe(true);
    expect((hair.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('0f9d9a');
    expect(handle.attachedMeshes).toBe(0);
    handle.restore();
  });

  it('parents head and back accessories to their bones and removes them on restore', () => {
    const { root, head, spine2 } = createCharacter();
    const handle = applyCosmetics(
      root,
      worn({
        head: 'head.kinetik.sport-cap',
        face: 'face.stridelab.round-specs',
        bag: 'bag.kinetik.gym-sack',
      }),
      context(root),
    );
    // Modelled accessories add one mesh per material slot (cap + specs on the head, sack on the back).
    const headChildren = head.getObjectByName('cosmetic-head')?.children ?? [];
    // The bag hangs from a pivot bone the wardrobe's spring swings (TASK-059).
    const backAnchor = spine2.getObjectByName('cosmetic-back');
    const pivot = backAnchor?.getObjectByName(BAG_PIVOT_NAME);
    expect(pivot).toBeInstanceOf(THREE.Bone);
    const backMeshes: THREE.Mesh[] = [];
    backAnchor?.traverse((child) => {
      if (child instanceof THREE.Mesh) backMeshes.push(child);
    });
    expect(headChildren.length).toBeGreaterThanOrEqual(5);
    expect(backMeshes.length).toBeGreaterThanOrEqual(3);
    expect(headChildren.every((child) => child instanceof THREE.Mesh)).toBe(true);
    expect(handle.attachedMeshes).toBe(headChildren.length + backMeshes.length);

    handle.restore();
    expect(head.getObjectByName('cosmetic-head')).toBeUndefined();
    expect(spine2.getObjectByName('cosmetic-back')).toBeUndefined();
  });

  it('places a part in body-height metres whatever the bone scale and rotation', () => {
    const { root, head } = createCharacter();
    const ctx = context(root);
    root.updateMatrixWorld(true);
    const anchorWorld = head.getWorldPosition(new THREE.Vector3());

    const handle = applyCosmetics(root, worn({ head: 'head.olastreet.bucket-hat' }), ctx);
    root.updateMatrixWorld(true);
    const cap = head.getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    const world = cap.getWorldPosition(new THREE.Vector3());

    // The anchor cancels the bone's scale, so the part offset (body metres) maps
    // to 1 / FIT_SCALE scene units because this test root has no fit group.
    const visual = getProceduralVisual('head.olastreet.bucket-hat');
    if (visual?.kind !== 'accessory') throw new Error('expected an accessory visual');
    const [px, py, pz] = visual.parts[0]!.position;
    expect(world.x - anchorWorld.x).toBeCloseTo(px / FIT_SCALE, 4);
    expect(world.y - anchorWorld.y).toBeCloseTo(py / FIT_SCALE, 4);
    expect(world.z - anchorWorld.z).toBeCloseTo(pz / FIT_SCALE, 4);
    handle.restore();
  });

  it('keeps the accessory frame world-aligned until the bone moves, then follows the bone', () => {
    const { root, head } = createCharacter();
    const handle = applyCosmetics(
      root,
      worn({ face: 'face.olastreet.mirror-shades' }),
      context(root),
    );
    const lens = head.getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    root.updateMatrixWorld(true);
    const rest = lens.getWorldPosition(new THREE.Vector3());

    head.rotation.y += Math.PI / 2;
    root.updateMatrixWorld(true);
    const turned = lens.getWorldPosition(new THREE.Vector3());
    const anchor = head.getWorldPosition(new THREE.Vector3());

    expect(turned.distanceTo(anchor)).toBeCloseTo(rest.distanceTo(anchor), 4);
    expect(turned.distanceTo(rest)).toBeGreaterThan(1);
    handle.restore();
  });

  it('casts shadows from accessories only when asked', () => {
    const off = createCharacter();
    applyCosmetics(off.root, worn({ head: 'head.kinetik.sport-cap' }), context(off.root));
    const offCap = off.head.getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    expect(offCap.castShadow).toBe(false);

    const on = createCharacter();
    applyCosmetics(
      on.root,
      worn({ head: 'head.kinetik.sport-cap' }),
      context(on.root, { castShadow: true }),
    );
    const onCap = on.head.getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    expect(onCap.castShadow).toBe(true);
  });

  it('shares geometry and materials between characters', () => {
    const a = createCharacter();
    const b = createCharacter();
    applyCosmetics(a.root, worn({ head: 'head.kinetik.sport-cap' }), context(a.root));
    applyCosmetics(b.root, worn({ head: 'head.kinetik.sport-cap' }), context(b.root));
    const capA = a.head.getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    const capB = b.head.getObjectByName('cosmetic-head')!.children[0] as THREE.Mesh;
    expect(capA.geometry).toBe(capB.geometry);
    expect(capA.material).toBe(capB.material);
  });

  it('applies every catalog item without throwing and cleans up completely', () => {
    for (const item of SHOP_ITEMS) {
      const { root, head, spine2, sourceMaterials } = createCharacter();
      const handle = applyCosmetics(root, worn({ [item.slot]: item.id }), context(root));
      handle.restore();
      expect(head.getObjectByName('cosmetic-head'), item.id).toBeUndefined();
      expect(spine2.getObjectByName('cosmetic-back'), item.id).toBeUndefined();
      expect(meshNamed(root, 'Tops').material, item.id).toBe(sourceMaterials.Tops);
      expect(meshNamed(root, 'Hair').visible, item.id).toBe(true);
    }
  });

  it('skips accessories on a rig without the bone instead of throwing', () => {
    const root = new THREE.Group();
    const handle = applyCosmetics(root, worn({ head: 'head.kinetik.sport-cap' }), context(root));
    expect(handle.attachedMeshes).toBe(0);
  });

  it('builds a shared pattern texture once per pattern', () => {
    expect(getPatternTexture('dots')).toBe(getPatternTexture('dots'));
    expect(getPatternTexture('dots')).not.toBe(getPatternTexture('checker'));
    expect(getPatternTexture('stripes').image.width).toBeLessThanOrEqual(256);
  });
});
