import { existsSync, readFileSync } from 'node:fs';
import {
  EMPTY_EQUIPMENT,
  EYE_COLORS,
  FACIAL_HAIR_LABELS,
  HAIR_STYLE_LABELS,
  SHOP_ITEMS,
  type Equipment,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it } from 'vitest';
import { analyzeBodyRig, jointOf } from '../wardrobe/bodyRig';
import {
  BODY_VERTEX_COUNT,
  coveredBody,
  decodeVertexBits,
  disposeSharedGeometry,
  unionBits,
} from './bodyCoverage';
import { hairInHood, hairUnderHat, waistUnderTop } from './innerLayer';
import { FACIAL_HAIR_ASSETS, HAIR_STYLE_ASSETS } from './styleAssets';
import {
  bodyModelPath,
  EYE_TEXTURES,
  getWornAsset,
  makeHumanFilePaths,
  texturePath,
  wornModelPath,
  type BodySex,
} from './wornCatalog';
import {
  bakeWornGeometry,
  registerResource,
  resetResourcesForTests,
  type WornGeometry,
} from './wornLoader';
import wornAssets from './wornAssets.json';
import { MODESTY } from '../scene/modesty/modesty';
import { bareParts, resolveWornLooks, type WornLook } from './wornLooks';
import { createWornMaterial } from './wornMaterials';
import { WornOutfit } from './wornOutfit';
import { cutAtHeight, legCut, readShape } from './wornShape';

/** These tests read the shipped files: a repack that breaks the fit fails here. */

const publicFile = (path: string) => new URL(`../../../public${path}`, import.meta.url);

const appearance = (model: 'remy' | 'kate'): AvatarAppearance => ({
  hairStyle: 1,
  hairColor: 0,
  skinTone: 1,
  topColor: 0,
  bottomColor: 0,
  shoeColor: 0,
  characterModel: model,
});

async function parse(path: string): Promise<GLTF> {
  const bytes = readFileSync(publicFile(path));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buffer = new Uint8Array(bytes).buffer;
  return loader.parseAsync(buffer, '');
}

async function loadBody(sex: BodySex) {
  const { scene } = await parse(bodyModelPath(sex));
  scene.updateMatrixWorld(true);
  return { scene, rig: analyzeBodyRig(scene)! };
}

async function loadWorn(id: string, sex: BodySex): Promise<WornGeometry> {
  const { scene } = await parse(wornModelPath(id, sex));
  let mesh: THREE.Mesh | undefined;
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) mesh ??= object;
  });
  const worn = {
    geometry: bakeWornGeometry(mesh!),
    hidden: decodeVertexBits(scene.userData.hidden),
    shape: readShape(scene.userData),
  };
  registerResource(wornModelPath(id, sex), worn);
  const asset = getWornAsset(id)!;
  if (asset.texture.map) registerResource(texturePath(id), new THREE.Texture());
  if (asset.texture.normal) registerResource(texturePath(`${id}.normal`), new THREE.Texture());
  return worn;
}

const triangles = (geometry: THREE.BufferGeometry) => geometry.getIndex()!.count / 3;

/** Highest point of the vertices a geometry still draws. */
function drawnTop(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex()!;
  const position = geometry.getAttribute('position');
  let top = -Infinity;
  for (let i = 0; i < index.count; i += 1) top = Math.max(top, position.getY(index.getX(i)));
  return top;
}

afterEach(resetResourcesForTests);

describe('the shipped pack', () => {
  it('has every file the catalogue names', () => {
    const missing = makeHumanFilePaths().filter((path) => !existsSync(publicFile(path)));
    expect(missing).toEqual([]);
  });

  it('gives every creator option a fitted asset', () => {
    expect(HAIR_STYLE_ASSETS).toHaveLength(HAIR_STYLE_LABELS.length);
    expect(FACIAL_HAIR_ASSETS).toHaveLength(FACIAL_HAIR_LABELS.length);
    expect(EYE_TEXTURES).toHaveLength(EYE_COLORS.length);
    for (const style of HAIR_STYLE_ASSETS) {
      expect(getWornAsset(style.male)?.bodies).toContain('male');
      expect(getWornAsset(style.female)?.bodies).toContain('female');
    }
    for (const beard of FACIAL_HAIR_ASSETS.slice(1)) {
      expect(getWornAsset(beard!)?.bodies).toEqual(['male', 'female']);
    }
  });

  it('dresses both bodies with every item on sale', () => {
    const failures: string[] = [];
    for (const item of SHOP_ITEMS) {
      if (item.slot === 'hairColor' || item.slot === 'bag') continue;
      for (const model of ['remy', 'kate'] as const) {
        const equipment: Equipment = { ...EMPTY_EQUIPMENT, [item.slot]: item.id };
        const look = resolveWornLooks(appearance(model), equipment).find(
          (candidate) => candidate.slot === item.slot,
        );
        if (!look) failures.push(`${item.id} on ${model}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('lets a one-piece replace the trousers and skips the hidden item', () => {
    const dress = SHOP_ITEMS.find((item) => item.onePiece)!;
    const trousers = SHOP_ITEMS.find((item) => item.slot === 'bottom')!;
    const looks = resolveWornLooks(appearance('kate'), {
      ...EMPTY_EQUIPMENT,
      top: dress.id,
      bottom: trousers.id,
    });
    expect(looks.find((look) => look.slot === 'top')?.covers).toEqual(['top', 'bottom']);
    expect(looks.some((look) => look.slot === 'bottom')).toBe(false);
  });
});

describe('the material of a worn item', () => {
  // Alpha in the picture is opacity of the canvas: with less than 1 the bright page behind it shows
  // through as white pixels (TASK-085). three.js writes 1 only for a material that is all of this.
  it.each(['cloth', 'hair'] as const)('leaves no hole in the canvas, as %s', (kind) => {
    const holed = Object.keys(wornAssets).filter((id) => {
      const material = createWornMaterial(id, kind);
      return (
        material.transparent ||
        material.alphaToCoverage ||
        material.blending !== THREE.NormalBlending
      );
    });
    expect(holed).toEqual([]);
  });

  it('still cuts out the texture of hair and torn clothes', () => {
    expect(createWornMaterial('hair-sys-long01', 'hair').alphaTest).toBeGreaterThan(0);
    expect(createWornMaterial('bottom-pleated', 'cloth').alphaTest).toBeGreaterThan(0);
    expect(createWornMaterial('bottom-tailored', 'cloth').alphaTest).toBe(0);
  });
});

describe('body vertex bits', () => {
  it('decodes compact and full coverage masks identically', () => {
    const compact = btoa('\x00\x04\x80');
    const full = btoa('\x00\x04\x80'.padEnd(Math.ceil(BODY_VERTEX_COUNT / 8), '\x00'));
    expect(decodeVertexBits(compact)).toEqual(decodeVertexBits(full));
    expect(decodeVertexBits('')).toEqual(decodeVertexBits(undefined));
  });

  it('covers nothing when the value is malformed and joins sets', () => {
    for (const bad of [undefined, 7, '***']) {
      expect(decodeVertexBits(bad).every((byte) => byte === 0)).toBe(true);
    }
    const a = decodeVertexBits(btoa('\x01'));
    const b = decodeVertexBits(btoa('\x04\x80'));
    expect([...unionBits([a, b]).slice(0, 3)]).toEqual([5, 0x80, 0]);
  });
});

describe('cutting a shared geometry', () => {
  const shaped = () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('_vid', new THREE.BufferAttribute(new Uint16Array(count), 1));
    geometry.morphAttributes.position = [new THREE.BufferAttribute(new Float32Array(count * 3), 3)];
    geometry.morphTargetsRelative = true;
    return geometry;
  };

  it('always gives a copy that can be released without harming the source', () => {
    const source = shaped();
    const copy = cutAtHeight(source, -100, 'below');
    expect(copy).not.toBe(source);
    disposeSharedGeometry(copy);
    expect(source.getAttribute('position').count).toBe(24);
  });

  it('copies the skin only when something covers it, with the shapes of the face', () => {
    const source = shaped();
    expect(coveredBody(source, new Uint8Array(1))).toBe(source);
    const covered = coveredBody(source, new Uint8Array([1]));
    expect(covered).not.toBe(source);
    expect(covered.getIndex()!.count).toBe(0);
    expect(covered.morphAttributes.position).toBe(source.morphAttributes.position);
    expect(covered.morphTargetsRelative).toBe(true);
  });
});

describe('trousers and footwear', () => {
  it('tucks narrow trousers into a boot and puts other footwear inside the leg', () => {
    expect(legCut({ hem: -2 }, { shaft: 30 })).toEqual({ trousersBelow: 26 });
    expect(legCut({ hem: -2, wide: true }, { shaft: 30 })).toEqual({ shoesAbove: 6 });
    expect(legCut({ hem: 3 }, {})).toEqual({ shoesAbove: 9 });
    expect(legCut({}, { shaft: 30 })).toEqual({});
  });

  it('ignores extras that are not numbers', () => {
    expect(readShape({ shaft: 'x', hem: Number.NaN, wide: 1 })).toMatchObject({
      shaft: undefined,
      hem: undefined,
      wide: false,
    });
  });
});

describe.each(['male', 'female'] as const)('the %s body', (sex) => {
  it('keeps the rig, the scale and the parts the game relies on', async () => {
    const { rig } = await loadBody(sex);
    expect(rig).not.toBeNull();
    for (const part of ['skin', 'top', 'bottom', 'shoes'] as const) {
      expect(rig.parts.has(part)).toBe(true);
    }
    expect(rig.unitsPerMetre).toBeGreaterThan(85);
    expect(rig.unitsPerMetre).toBeLessThan(105);
  });

  it('keeps hair under a hat and frees only the copied positions', async () => {
    const { rig } = await loadBody(sex);
    const hat = await loadWorn('head-745', sex);
    for (const id of ['hair-sys-long01', 'hair-575', 'hair-sys-afro01']) {
      const hair = await loadWorn(id, sex);
      const under = hairUnderHat(hair.geometry, hat.geometry, rig);
      expect(triangles(under)).toBeGreaterThan(0);
      expect(triangles(under)).toBeLessThan(triangles(hair.geometry));
      // The crown of the hat is empty: what is left ends near its edge.
      expect(drawnTop(under)).toBeLessThan(hat.geometry.boundingBox!.max.y - 6);
      const own = under.getAttribute('position');
      expect(own).not.toBe(hair.geometry.getAttribute('position'));
      expect(under.getAttribute('uv')).toBe(hair.geometry.getAttribute('uv'));
      disposeSharedGeometry(under);
      expect(Object.keys(under.attributes)).toEqual(['position']);
      expect(hair.geometry.hasAttribute('uv')).toBe(true);
    }
  });

  it('leaves hair alone under a tiara and clears it out of a raised hood', async () => {
    const { rig } = await loadBody(sex);
    const tiara = await loadWorn('head-1383', sex);
    const hair = await loadWorn('hair-sys-long01', sex);
    if (!tiara.shape.open) {
      expect(hairUnderHat(hair.geometry, tiara.geometry, rig)).toBe(hair.geometry);
    }
    const inHood = hairInHood(hair.geometry, rig);
    const index = inHood.getIndex()!;
    const position = inHood.getAttribute('position');
    const head = jointOf(rig, 'Head');
    for (let i = 0; i < index.count; i += 1) {
      expect(position.getY(index.getX(i))).toBeGreaterThanOrEqual(head.y);
    }
  });

  it('cuts the waistband under a top and never below the hips', async () => {
    const { rig } = await loadBody(sex);
    const top = rig.parts.get('top')!.geometry;
    const trousers = await loadWorn('bottom-746', sex);
    const waist = waistUnderTop(trousers.geometry, top, rig);
    expect(triangles(waist)).toBeLessThan(triangles(trousers.geometry));
    expect(drawnTop(waist)).toBeGreaterThanOrEqual(jointOf(rig, 'Hips').y - 5);
    const below = cutAtHeight(trousers.geometry, 40, 'below');
    expect(triangles(below)).toBeLessThan(triangles(trousers.geometry));
  });

  it('wears an outfit, hides the skin under it and restores the body', async () => {
    const { scene, rig } = await loadBody(sex);
    await loadWorn('bottom-746', sex);
    const body = rig.reference;
    const source = body.geometry;
    const before = triangles(source);
    const looks: WornLook[] = [
      { slot: 'bottom', asset: 'bottom-746', covers: ['bottom'] },
      // Never loaded: the default shoes must stay.
      { slot: 'shoes', asset: 'shoes-11', covers: ['shoes'] },
    ];
    const outfit = new WornOutfit({
      scene,
      rig,
      appearance: appearance(sex === 'male' ? 'remy' : 'kate'),
      looks,
      castShadow: true,
    });
    expect([...outfit.covered]).toEqual(['bottom']);
    expect(outfit.meshes.map((mesh) => mesh.name)).toEqual(['worn-bottom']);
    expect(outfit.meshes[0]!.skeleton).toBe(rig.skeleton);
    expect(triangles(body.geometry)).toBeLessThan(before);
    outfit.dispose();
    expect(body.geometry).toBe(source);
    expect(triangles(source)).toBe(before);
    expect(scene.getObjectByName('worn-bottom')).toBeUndefined();
  });

  it('has nothing on where it is bare, and all of the skin (TASK-091)', async () => {
    const { scene, rig } = await loadBody(sex);
    await loadWorn('bottom-746', sex);
    const whole = triangles(rig.reference.geometry);
    const wear = (...bare: ('top' | 'bottom' | 'shoes')[]) =>
      new WornOutfit({
        scene,
        rig,
        appearance: appearance(sex === 'male' ? 'remy' : 'kate'),
        looks: [{ slot: 'bottom', asset: 'bottom-746', covers: ['bottom'] }],
        castShadow: true,
        bare: new Set(bare),
      });
    const naked = wear('top', 'bottom', 'shoes');
    // Not even the default garments, which the wardrobe hides by what is covered.
    expect([...naked.covered].sort()).toEqual(['bottom', 'shoes', 'top']);
    expect(naked.meshes).toEqual([]);
    expect(triangles(rig.reference.geometry)).toBe(whole);
    naked.dispose();
    const barefoot = wear('shoes');
    expect(barefoot.meshes.map((mesh) => mesh.name)).toEqual(['worn-bottom']);
    expect(triangles(rig.reference.geometry)).toBeLessThan(whole);
    barefoot.dispose();
  });

  // What is drawn has the last word: the wardrobe hides the default garment of each part that is
  // `covered`.
  it.each([true, false])(
    'agrees with the veil on what is bare, dress loaded: %s',
    async (isLoaded) => {
      const { scene, rig } = await loadBody(sex);
      const body = appearance(sex === 'male' ? 'remy' : 'kate');
      const looks = SHOP_ITEMS.filter((item) => item.onePiece)
        .map((item) => resolveWornLooks(body, { ...EMPTY_EQUIPMENT, top: item.id }))
        .map((all) => all.filter((look) => look.slot === 'top'))
        .find((all) => all.length > 0)!;
      if (isLoaded) await loadWorn(looks[0]!.asset, sex);
      for (const { bare } of Object.values(MODESTY)) {
        const outfit = new WornOutfit({
          scene,
          rig,
          appearance: body,
          looks,
          castShadow: true,
          bare,
        });
        const drawn = new Set(outfit.shown.flatMap((look) => look.covers));
        const uncovered = [...outfit.covered].filter((part) => !drawn.has(part));
        expect(new Set(uncovered)).toEqual(bareParts(looks, bare, () => isLoaded));
        outfit.dispose();
      }
    },
  );
});
