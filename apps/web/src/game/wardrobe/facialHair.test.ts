import { DEFAULT_APPEARANCE, EMPTY_EQUIPMENT } from '@the-simsis/game-config';
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { captureAttachmentFrames } from '../cosmetics/applyCosmetics';
import { analyzeBodyRig } from './bodyRig';
import { CharacterWardrobe, wardrobeStructureKey } from './characterWardrobe';
import { setFabricImageFetcher } from './fabricMaterials';
import {
  buildFacialHairGeometry,
  clearFacialHairCache,
  facialCoverage,
  facialHairStyle,
  measureFace,
  type FaceShape,
} from './facialHair';
import { clearGarmentCache } from './garmentBuilder';
import { createMannequin } from './mannequin.testutil';
import { getWardrobeQuality } from './wardrobeQuality';

/** The mannequin's head is a 10 cm sphere, which serves as a simple face. */
function mannequinRig() {
  const { root } = createMannequin();
  return analyzeBodyRig(root)!;
}

beforeAll(() => {
  setFabricImageFetcher(() => new Promise<TexImageSource>(() => undefined));
});

afterEach(() => {
  clearGarmentCache();
  clearFacialHairCache();
});

const face: FaceShape = { noseY: 0.04, noseZ: 0.13, chinY: -0.04 };
/** A point of the face: `u` = 0 at the nose tip, 1 at the chin. */
const at = (u: number, x = 0, z = 0.11) =>
  new THREE.Vector3(x, face.noseY - u * (face.noseY - face.chinY), z);

describe('facial hair', () => {
  it('maps the appearance index to a style', () => {
    expect([undefined, 0, 1, 2, 3, 4].map(facialHairStyle)).toEqual([
      null,
      null,
      'stubble',
      'moustache',
      'beard',
      null,
    ]);
  });

  it('covers the upper lip and jaw but not the lips, forehead or back of the head', () => {
    for (const style of ['stubble', 'moustache', 'beard'] as const) {
      expect(facialCoverage(style, face, at(0.34))).toBeGreaterThan(0.9);
      expect(facialCoverage(style, face, at(0.57))).toBe(0);
      expect(facialCoverage(style, face, at(-1))).toBe(0);
      expect(facialCoverage(style, face, at(1, 0, -0.08))).toBe(0);
    }
    expect(facialCoverage('beard', face, at(1))).toBeGreaterThan(0.9);
    expect(facialCoverage('stubble', face, at(1))).toBeGreaterThan(0.9);
    expect(facialCoverage('moustache', face, at(1))).toBe(0);
    // The cheek line rises towards the sideburn.
    expect(facialCoverage('beard', face, at(0.3, 0.07, 0.07))).toBeGreaterThan(0.5);
    expect(facialCoverage('beard', face, at(0.3, 0.045))).toBe(0);
    expect(facialCoverage('beard', face, at(0.3, 0.073, 0.032))).toBe(0);
  });

  it('finds the nose and chin on the head', () => {
    const shape = measureFace(mannequinRig())!;
    expect(shape.noseZ).toBeGreaterThan(0.1);
    expect(shape.noseY - shape.chinY).toBeGreaterThan(0.04);
  });

  it('builds finite, head-skinned geometry with more cards for a beard and higher tiers', () => {
    const rig = mannequinRig();
    const high = getWardrobeQuality('high');
    const stubble = buildFacialHairGeometry(rig, 'stubble', high)!;
    const moustache = buildFacialHairGeometry(rig, 'moustache', high)!;
    const beard = buildFacialHairGeometry(rig, 'beard', high)!;
    expect(stubble.cards).toBeNull();
    expect(moustache.cardCount).toBeGreaterThan(20);
    expect(beard.cardCount).toBeGreaterThan(moustache.cardCount);
    expect(
      buildFacialHairGeometry(rig, 'beard', getWardrobeQuality('low'))!.cardCount,
    ).toBeLessThan(buildFacialHairGeometry(rig, 'beard', getWardrobeQuality('ultra'))!.cardCount);
    expect(buildFacialHairGeometry(rig, 'beard', high)).toBe(beard);
    // The mannequin's neck cylinder reaches up under the chin.
    const bones = [rig.boneIndex.get('Head'), rig.boneIndex.get('Neck')];
    for (const geometry of [stubble.shell, beard.shell, beard.cards!]) {
      for (const name of ['position', 'normal', 'uv', 'color', 'skinWeight']) {
        const array = geometry.getAttribute(name).array as ArrayLike<number>;
        expect(Array.from(array).every(Number.isFinite)).toBe(true);
      }
      const skinIndex = geometry.getAttribute('skinIndex');
      for (let i = 0; i < skinIndex.count; i += 1) expect(bones).toContain(skinIndex.getX(i));
    }
  });

  it('is added to the character, changes the structure key and is removed on dispose', () => {
    const quality = getWardrobeQuality('high');
    const bare = { ...DEFAULT_APPEARANCE, characterModel: 'remy' as const };
    const bearded = { ...bare, facialHair: 3 };
    expect(wardrobeStructureKey(bearded, EMPTY_EQUIPMENT, quality)).not.toBe(
      wardrobeStructureKey(bare, EMPTY_EQUIPMENT, quality),
    );
    const { root } = createMannequin();
    const names = () => {
      const found: string[] = [];
      root.traverse((object) => {
        if (object.name.startsWith('wardrobe-facial')) found.push(object.name);
      });
      return found.sort();
    };
    const wardrobe = new CharacterWardrobe({
      scene: root,
      appearance: bearded,
      equipment: EMPTY_EQUIPMENT,
      frames: captureAttachmentFrames(root),
      fitScale: 0.01,
      quality,
      castShadow: false,
    });
    expect(names()).toEqual(['wardrobe-facial-cards', 'wardrobe-facial-shell']);
    wardrobe.dispose();
    expect(names()).toEqual([]);
  });
});
