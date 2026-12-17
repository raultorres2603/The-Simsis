import {
  DEFAULT_APPEARANCE,
  EMPTY_EQUIPMENT,
  normalizeAppearance,
  type Equipment,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  BAG_PIVOT,
  BAG_PIVOT_NAME,
  applyCosmetics,
  captureAttachmentFrames,
} from '../cosmetics/applyCosmetics';
import { captureOriginalMaterials } from '../scene/characterTint';
import { analyzeBodyRig } from './bodyRig';
import {
  CharacterWardrobe,
  resolveWornGarments,
  wardrobeHairStyle,
  wardrobeStructureKey,
  type WardrobeStepStats,
} from './characterWardrobe';
import { setFabricImageFetcher } from './fabricMaterials';
import { buildGarment, clearGarmentCache } from './garmentBuilder';
import { DEFAULT_GARMENTS, garmentItemIds, getGarmentSpec } from './garmentCatalog';
import {
  APPEARANCE_HAIR_STYLES,
  buildHairGeometry,
  clearHairCache,
  measureHead,
  resolveHairStyle,
  type CardHairStyleId,
} from './hairCards';
import { createMannequin } from './mannequin.testutil';
import { motionSchedulerFor, registerMotionClient } from './motionScheduler';
import { effectiveMotionBudget, getWardrobeQuality } from './wardrobeQuality';

const FIT_SCALE = 0.01;

beforeAll(() => {
  // No network in tests: fabric maps never load, materials keep their flat look.
  setFabricImageFetcher(() => new Promise<TexImageSource>(() => undefined));
});

afterEach(() => {
  clearGarmentCache();
  clearHairCache();
});

function appearance(overrides: Partial<AvatarAppearance> = {}): AvatarAppearance {
  return { ...DEFAULT_APPEARANCE, characterModel: 'remy', ...overrides };
}

function equipment(overrides: Partial<Equipment> = {}): Equipment {
  return { ...EMPTY_EQUIPMENT, ...overrides };
}

function expectFinite(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  for (let i = 0; i < attribute.count * attribute.itemSize; i += 1) {
    const value = attribute.array[i] as number;
    if (!Number.isFinite(value)) throw new Error(`non-finite value at ${i}`);
  }
}

function wardrobeFor(
  look: AvatarAppearance,
  worn: Equipment,
  setting: 'low' | 'medium' | 'high' | 'ultra',
) {
  const mannequin = createMannequin();
  const wardrobe = new CharacterWardrobe({
    scene: mannequin.root,
    appearance: look,
    equipment: worn,
    frames: captureAttachmentFrames(mannequin.root),
    fitScale: FIT_SCALE,
    quality: getWardrobeQuality(setting),
    castShadow: false,
  });
  return { mannequin, wardrobe };
}

describe('hairstyle resolution', () => {
  it('maps appearance index 1 (the default) to the preset’s own haircut', () => {
    expect(APPEARANCE_HAIR_STYLES).toEqual(['short', 'native', 'ponytail', 'bun', 'long']);
    expect(resolveHairStyle(DEFAULT_APPEARANCE.hairStyle, null)).toBe('native');
    expect(resolveHairStyle(4, null)).toBe('long');
  });

  it('lets a worn barber cut win and clamps bad indexes', () => {
    expect(resolveHairStyle(1, 'hairStyle.barber.quiff')).toBe('quiff');
    expect(resolveHairStyle(4, 'hairStyle.barber.bun')).toBe('topknot');
    expect(resolveHairStyle(-3, null)).toBe('short');
    expect(resolveHairStyle(99, null)).toBe('long');
    expect(resolveHairStyle(Number.NaN, null)).toBe('native');
  });

  it('keeps the chosen hairstyle through appearance normalization (persistence)', () => {
    for (let style = 0; style < APPEARANCE_HAIR_STYLES.length; style += 1) {
      expect(normalizeAppearance({ ...DEFAULT_APPEARANCE, hairStyle: style }).hairStyle).toBe(
        style,
      );
    }
  });
});

describe('garment builds', () => {
  const specs = [
    ...Object.entries(DEFAULT_GARMENTS).map(([slot, spec]) => [`default:${slot}`, spec] as const),
    ...garmentItemIds().map((id) => [id, getGarmentSpec(id)!] as const),
  ];

  it.each(['low', 'ultra'] as const)(
    'builds every garment as valid skinned geometry on %s',
    (setting) => {
      const rig = analyzeBodyRig(createMannequin().root)!;
      expect(rig).not.toBeNull();
      const bones = rig.skeleton.bones.length;
      for (const [key, spec] of specs) {
        const build = buildGarment(rig, spec, key, getWardrobeQuality(setting));
        expect(build, key).not.toBeNull();
        const geometry = build!.geometry;
        expect(build!.triangles, key).toBeGreaterThan(20);
        expectFinite(geometry.getAttribute('position'));
        expectFinite(geometry.getAttribute('normal'));
        const index = geometry.getAttribute('skinIndex');
        const weight = geometry.getAttribute('skinWeight');
        for (let i = 0; i < weight.count; i += 1) {
          let sum = 0;
          for (let k = 0; k < 4; k += 1) {
            sum += weight.getComponent(i, k);
            expect(index.getComponent(i, k)).toBeLessThan(bones);
          }
          expect(Math.abs(sum - 1), `${key} vertex ${i}`).toBeLessThan(1e-3);
        }
        // Material groups cover every index.
        const covered = geometry.groups.reduce((total, group) => total + group.count, 0);
        expect(covered, key).toBe(geometry.getIndex()!.count);
      }
    },
  );

  it('spends more geometry on Ultra than on Low', () => {
    const rig = analyzeBodyRig(createMannequin().root)!;
    const low = buildGarment(rig, DEFAULT_GARMENTS.top, 'top', getWardrobeQuality('low'))!;
    const ultra = buildGarment(rig, DEFAULT_GARMENTS.top, 'top', getWardrobeQuality('ultra'))!;
    expect(ultra.triangles).toBeGreaterThan(low.triangles);
  });

  it('uses the shop garment only when the equipped item is a garment of that slot', () => {
    const worn = resolveWornGarments(
      appearance(),
      equipment({ bottom: 'bottom.ateliernorte.pleated-skirt' }),
    );
    const bottom = worn.find((look) => look.slot === 'bottom')!;
    expect(bottom.specKey).toBe('bottom.ateliernorte.pleated-skirt');
    const fallback = resolveWornGarments(appearance(), equipment());
    expect(fallback.map((look) => look.slot).sort()).toEqual(['bottom', 'shoes', 'top']);
  });
});

const cardTriangles = (geometry: { cards: THREE.BufferGeometry }) =>
  geometry.cards.getIndex()!.count / 3;

describe('hair cards', () => {
  const styles: CardHairStyleId[] = [
    'short',
    'ponytail',
    'bun',
    'long',
    'crop',
    'quiff',
    'topknot',
  ];

  it('grows finite cards for every card style and scales density with the tier', () => {
    const rig = analyzeBodyRig(createMannequin().root)!;
    const head = measureHead(rig);
    for (const style of styles) {
      const low = buildHairGeometry(rig.key, head, style, false, getWardrobeQuality('low'));
      const ultra = buildHairGeometry(rig.key, head, style, false, getWardrobeQuality('ultra'));
      expectFinite(ultra.cards.getAttribute('position'));
      expect(cardTriangles(ultra), style).toBeGreaterThan(cardTriangles(low));
    }
  });

  it('gives springs to long hair and the ponytail only', () => {
    const rig = analyzeBodyRig(createMannequin().root)!;
    const head = measureHead(rig);
    const quality = getWardrobeQuality('high');
    expect(buildHairGeometry(rig.key, head, 'long', false, quality).chains.length).toBeGreaterThan(
      1,
    );
    expect(buildHairGeometry(rig.key, head, 'ponytail', false, quality).chains.length).toBe(1);
    expect(buildHairGeometry(rig.key, head, 'short', false, quality).chains.length).toBe(0);
  });

  it('trims the cards under a hat', () => {
    const rig = analyzeBodyRig(createMannequin().root)!;
    const head = measureHead(rig);
    const quality = getWardrobeQuality('high');
    const bare = buildHairGeometry(rig.key, head, 'long', false, quality);
    const hat = buildHairGeometry(rig.key, head, 'long', true, quality);
    expect(cardTriangles(hat)).toBeLessThan(cardTriangles(bare));
  });
});

describe('character wardrobe', () => {
  it('keeps the preset’s own hair for the default style and restores everything on dispose', () => {
    const { mannequin, wardrobe } = wardrobeFor(appearance(), equipment(), 'high');
    expect(wardrobeHairStyle(appearance(), equipment())).toBe('native');
    expect(wardrobe.hair).toBeNull();
    expect(mannequin.meshes.get('Hair')!.visible).toBe(true);
    expect(wardrobe.garments).toHaveLength(3);
    for (const name of ['Tops', 'Bottoms', 'Shoes'])
      expect(mannequin.meshes.get(name)!.visible).toBe(false);
    for (const garment of wardrobe.garments) {
      expect(garment.skeleton).toBe(mannequin.meshes.get('Body')!.skeleton);
      expect(garment.userData.wardrobe).toBe(true);
    }

    wardrobe.dispose();
    for (const name of ['Tops', 'Bottoms', 'Shoes', 'Hair'])
      expect(mannequin.meshes.get(name)!.visible).toBe(true);
    let leftovers = 0;
    mannequin.root.traverse((object) => {
      if (object.userData.wardrobe) leftovers += 1;
    });
    expect(leftovers).toBe(0);
  });

  it('replaces the hair with cards for another style and simulates long hair', () => {
    const look = appearance({ hairStyle: 4 });
    const { mannequin, wardrobe } = wardrobeFor(look, equipment(), 'high');
    expect(wardrobe.hair).not.toBeNull();
    expect(mannequin.meshes.get('Hair')!.visible).toBe(false);

    const stats: WardrobeStepStats = { springSteps: 0, clothSteps: 0 };
    const budget = effectiveMotionBudget('high', 0);
    const hips = mannequin.bones.get('Hips')!;
    for (let frame = 0; frame < 60; frame += 1) {
      hips.position.x += 0.5;
      mannequin.root.updateMatrixWorld(true);
      wardrobe.update(1 / 60, true, budget, stats);
    }
    expect(stats.springSteps).toBeGreaterThan(50);
    mannequin.root.traverse((object) => {
      expect(Number.isFinite(object.quaternion.x + object.quaternion.w)).toBe(true);
    });
    wardrobe.dispose();
    expect(mannequin.meshes.get('Hair')!.visible).toBe(true);
  });

  it('stops simulating when the scheduler disallows it', () => {
    const { mannequin, wardrobe } = wardrobeFor(appearance({ hairStyle: 4 }), equipment(), 'high');
    const stats: WardrobeStepStats = { springSteps: 0, clothSteps: 0 };
    mannequin.root.updateMatrixWorld(true);
    wardrobe.update(1 / 60, false, effectiveMotionBudget('high', 0), stats);
    expect(stats.springSteps).toBe(0);
    expect(stats.clothSteps).toBe(0);
    wardrobe.dispose();
  });

  it('drapes the skirt over the lap when seated and keeps walking pure cloth', () => {
    const { mannequin, wardrobe } = wardrobeFor(
      appearance(),
      equipment({ bottom: 'bottom.ateliernorte.pleated-skirt' }),
      'high',
    );
    const skirt = wardrobe.skirt!;
    const budget = effectiveMotionBudget('high', 0);
    const stats: WardrobeStepStats = { springSteps: 0, clothSteps: 0 };
    const run = (frames: number) => {
      for (let frame = 0; frame < frames; frame += 1) {
        mannequin.root.updateMatrixWorld(true);
        wardrobe.update(1 / 60, true, budget, stats);
      }
    };
    run(30);
    expect(wardrobe.clothDrape).toBe(0);
    const { columns, rows, positions } = skirt.cloth;
    const hem = (rows - 1) * columns;
    let front = hem;
    for (let c = hem; c < hem + columns; c += 1) {
      if (positions[c * 3 + 2]! > positions[front * 3 + 2]!) front = c;
    }
    const hip = new THREE.Vector3().setFromMatrixPosition(
      mannequin.bones.get('LeftUpLeg')!.matrixWorld,
    );
    expect(positions[front * 3 + 1]!).toBeLessThan(hip.y);

    // A small walking swing stays below the drape threshold.
    mannequin.bones.get('LeftUpLeg')!.rotation.x = -0.4;
    run(10);
    expect(wardrobe.clothDrape).toBe(0);

    // Seated: thighs forward; the front hem rides on top of the lap.
    mannequin.bones.get('LeftUpLeg')!.rotation.x = -Math.PI / 2;
    mannequin.bones.get('RightUpLeg')!.rotation.x = -Math.PI / 2;
    run(120);
    expect(wardrobe.clothDrape).toBe(1);
    expect(positions[front * 3 + 1]!).toBeGreaterThan(hip.y);
    expect(positions[front * 3 + 2]!).toBeGreaterThan(hip.z);
    for (const value of positions) expect(Number.isFinite(value)).toBe(true);
    wardrobe.dispose();
  });

  it('switches tier at runtime by rebuilding: the structure key changes, Ultra is denser', () => {
    const look = appearance({ hairStyle: 4 });
    const worn = equipment({ bottom: 'bottom.ateliernorte.pleated-skirt' });
    expect(wardrobeStructureKey(look, worn, getWardrobeQuality('low'))).not.toBe(
      wardrobeStructureKey(look, worn, getWardrobeQuality('ultra')),
    );
    // A colour change keeps the structure (no shader recompile).
    expect(wardrobeStructureKey({ ...look, topColor: 3 }, worn, getWardrobeQuality('low'))).toBe(
      wardrobeStructureKey(look, worn, getWardrobeQuality('low')),
    );
    const low = wardrobeFor(look, worn, 'low');
    const ultra = wardrobeFor(look, worn, 'ultra');
    expect(ultra.wardrobe.triangles).toBeGreaterThan(low.wardrobe.triangles);
    expect(low.wardrobe.skirt).not.toBeNull();

    const stats: WardrobeStepStats = { springSteps: 0, clothSteps: 0 };
    low.mannequin.root.updateMatrixWorld(true);
    low.wardrobe.update(0.1, true, effectiveMotionBudget('low', 0), stats);
    expect(stats.clothSteps).toBe(0); // Verlet cloth is off on Low.
    ultra.mannequin.root.updateMatrixWorld(true);
    ultra.wardrobe.update(0.1, true, effectiveMotionBudget('ultra', 0), stats);
    expect(stats.clothSteps).toBeGreaterThan(0);
    low.wardrobe.dispose();
    ultra.wardrobe.dispose();
  });

  it('swings the bag from its pivot without moving its rest placement', () => {
    const mannequin = createMannequin();
    const worn = equipment({ bag: 'bag.kinetik.gym-sack' });
    const frames = captureAttachmentFrames(mannequin.root);
    const cosmetics = applyCosmetics(mannequin.root, worn, {
      originals: captureOriginalMaterials(mannequin.root),
      frames,
      fitScale: FIT_SCALE,
      castShadow: false,
      appearance: { hairColor: 1 },
      materialQuality: 'basic',
      detail: 'low',
      wardrobe: true,
    });
    const pivot = mannequin.root.getObjectByName(BAG_PIVOT_NAME)!;
    expect(pivot).toBeInstanceOf(THREE.Bone);
    expect(pivot.position.toArray()).toEqual([...BAG_PIVOT]);
    const rest = pivot.quaternion.clone();

    const wardrobe = new CharacterWardrobe({
      scene: mannequin.root,
      appearance: appearance(),
      equipment: worn,
      frames,
      fitScale: FIT_SCALE,
      quality: getWardrobeQuality('high'),
      castShadow: false,
    });
    const stats: WardrobeStepStats = { springSteps: 0, clothSteps: 0 };
    const spine = mannequin.bones.get('Spine2')!;
    for (let frame = 0; frame < 30; frame += 1) {
      spine.rotation.y += 0.05;
      mannequin.root.updateMatrixWorld(true);
      wardrobe.update(1 / 60, true, effectiveMotionBudget('high', 0), stats);
    }
    expect(stats.springSteps).toBeGreaterThan(0);
    expect(pivot.quaternion.angleTo(rest)).toBeGreaterThan(1e-4);

    // Disallowed (far or culled): the bag returns to its rest placement.
    wardrobe.update(1 / 60, false, effectiveMotionBudget('high', 0), stats);
    expect(pivot.quaternion.angleTo(rest)).toBeLessThan(1e-6);
    wardrobe.dispose();
    cosmetics.restore();
    expect(mannequin.root.getObjectByName(BAG_PIVOT_NAME)).toBeUndefined();
  });
});

describe('motion scheduler', () => {
  function character(x: number, z: number, scene: THREE.Scene): THREE.Object3D {
    const object = new THREE.Group();
    object.position.set(x, 0, z);
    scene.add(object);
    return object;
  }

  it('always simulates the local player first, then the nearest visible characters up to the cap', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 200);
    camera.position.set(0, 1.6, 6);
    camera.lookAt(0, 1, 0);
    scene.add(camera);
    const scheduler = motionSchedulerFor(camera);
    const local = registerMotionClient(scheduler, character(0, 30, scene), true); // far, behind the camera
    const near = registerMotionClient(scheduler, character(0, 0, scene), false);
    const mid = registerMotionClient(scheduler, character(1, -3, scene), false);
    const behind = registerMotionClient(scheduler, character(0, 12, scene), false);
    const far = registerMotionClient(scheduler, character(0, -40, scene), false);
    const extra = Array.from({ length: 12 }, (_, i) =>
      registerMotionClient(scheduler, character(-2 + (i % 4), -4 - i * 0.5, scene), false),
    );
    scene.updateMatrixWorld(true);

    scheduler.refresh(camera, 1, 'low', 0);
    expect(local.client.allowed).toBe(true);
    expect(near.client.allowed).toBe(false); // Low simulates one character: the local player.
    expect(scheduler.simulated).toBe(1);

    scheduler.refresh(camera, 2, 'ultra', 0);
    expect(local.client.allowed).toBe(true);
    expect(near.client.allowed).toBe(true);
    expect(mid.client.allowed).toBe(true);
    expect(behind.client.allowed).toBe(false); // outside the frustum
    expect(far.client.allowed).toBe(false); // beyond the simulation distance
    expect(scheduler.simulated).toBe(getWardrobeQuality('ultra').maxSimulatedCharacters);

    // Adaptive quality only lowers the cap.
    scheduler.refresh(camera, 3, 'ultra', 2);
    expect(scheduler.simulated).toBeLessThanOrEqual(
      effectiveMotionBudget('ultra', 2).maxSimulatedCharacters,
    );
    expect(local.client.allowed).toBe(true);

    // Hidden characters (LOD or warm compile) never simulate.
    near.client.object.visible = false;
    scheduler.refresh(camera, 4, 'ultra', 0);
    expect(near.client.allowed).toBe(false);

    for (const handle of [local, near, mid, behind, far, ...extra]) handle.unregister();
    expect(scheduler.clients.size).toBe(0);
  });

  it('ranks once per frame stamp', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const scheduler = motionSchedulerFor(camera);
    const handle = registerMotionClient(scheduler, character(0, -3, scene), false);
    scene.updateMatrixWorld(true);
    scheduler.refresh(camera, 7, 'high', 0);
    const first = handle.client.allowed;
    handle.client.allowed = !first;
    scheduler.refresh(camera, 7, 'high', 0);
    expect(handle.client.allowed).toBe(!first);
    handle.unregister();
  });
});
