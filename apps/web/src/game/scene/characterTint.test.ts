import { SKIN_TONES } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  applyCharacterTint,
  captureOriginalMaterials,
  classifyCharacterMesh,
  configureCharacterMeshes,
  disposeCharacterMaterials,
  resolveCharacterTint,
  skinTint,
} from './characterTint';
import { SKIN_KEY } from './subsurface';

const appearance: AvatarAppearance = {
  characterModel: 'remy',
  skinTone: 0,
  hairStyle: 1,
  hairColor: 0,
  topColor: 0,
  bottomColor: 0,
  shoeColor: 0,
};

const skinMap = new THREE.Texture();
const skinNormal = new THREE.Texture();

function sourceMaterial(map: THREE.Texture | null = skinMap): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map,
    normalMap: skinNormal,
  });
}

function mesh(name: string, material: THREE.Material): THREE.Mesh {
  const object = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), material);
  object.name = name;
  return object;
}

describe('character mesh classification', () => {
  it('maps every Remy and Kate mesh name to its tint part', () => {
    expect(classifyCharacterMesh('Body')).toBe('skin');
    expect(classifyCharacterMesh('Hair')).toBe('hair');
    expect(classifyCharacterMesh('Tops')).toBe('top');
    expect(classifyCharacterMesh('Bottoms')).toBe('bottom');
    expect(classifyCharacterMesh('Shoes')).toBe('shoes');
    expect(classifyCharacterMesh('Eyes')).toBe('eyes');
    expect(classifyCharacterMesh('Eyelashes')).toBe('eyes');

    expect(classifyCharacterMesh('Ch21_Body')).toBe('skin');
    expect(classifyCharacterMesh('Ch21_Hair')).toBe('hair');
    expect(classifyCharacterMesh('Ch21_Shirt')).toBe('top');
    expect(classifyCharacterMesh('Ch21_Pants')).toBe('bottom');
    expect(classifyCharacterMesh('Ch21_Shoes')).toBe('shoes');
    expect(classifyCharacterMesh('Ch21_Eyelasshes')).toBe('eyes');
  });

  it('falls back to unknown for anything else', () => {
    expect(classifyCharacterMesh('Cape')).toBe('unknown');
    expect(classifyCharacterMesh('')).toBe('unknown');
    expect(classifyCharacterMesh('Body_1')).toBe('unknown');
  });

  it('resolves the palette colors for the current appearance', () => {
    const palette = resolveCharacterTint(appearance);
    expect(palette.skin).toBe('#f6d3b5');
    expect(palette.hair).toBe('#2c211d');
    expect(palette.top).toBe('#3d5a80');
    expect(palette.bottom).toBe('#3b4a6b');
    expect(palette.shoes).toBe('#f7f3ea');
  });
});

describe('character material tinting', () => {
  it('lifts the darkest skin tones and keeps the six in order', () => {
    const luma = (color: THREE.Color) => 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
    const drawn = SKIN_TONES.map((tone) => luma(skinTint(tone)));
    const kept = SKIN_TONES.map((tone, i) => drawn[i]! / luma(new THREE.Color(tone)));
    expect(drawn).toEqual([...drawn].sort((a, b) => b - a));
    expect(kept.at(-1)! / kept[2]!).toBeGreaterThan(1.7);
  });

  it('lets light into the skin and into nothing else', () => {
    const root = new THREE.Group();
    for (const name of ['Body', 'Tops']) root.add(mesh(name, sourceMaterial()));
    applyCharacterTint(root, appearance, captureOriginalMaterials(root));
    const keys = root.children.map((child) =>
      ((child as THREE.Mesh).material as THREE.Material).customProgramCacheKey(),
    );
    expect(keys[0]).toBe(SKIN_KEY);
    expect(keys[1]).not.toBe(SKIN_KEY);
  });

  it('tints Remy body, hair, top, bottom, and shoes without cloning the eyeballs', () => {
    const root = new THREE.Group();
    const originals = new Map<string, THREE.MeshStandardMaterial>();
    for (const name of ['Body', 'Hair', 'Tops', 'Bottoms', 'Shoes', 'Eyes', 'Eyelashes']) {
      const material = sourceMaterial();
      originals.set(name, material);
      root.add(mesh(name, material));
    }

    const originalMaterials = captureOriginalMaterials(root);
    const owned = applyCharacterTint(root, appearance, originalMaterials);
    const byName = new Map(root.children.map((child) => [child.name, child as THREE.Mesh]));

    expect(owned).toHaveLength(6);

    const body = byName.get('Body')?.material as THREE.MeshStandardMaterial;
    expect(body).not.toBe(originals.get('Body'));
    expect(body.map).toBe(skinMap);
    expect(body.color.getHexString()).toBe('f6d3b5');
    expect(body.roughness).toBeCloseTo(0.75, 6);
    expect(body.metalness).toBe(0);

    for (const [name, color, roughness] of [
      ['Hair', '2c211d', 0.72],
      ['Tops', '3d5a80', 0.85],
      ['Bottoms', '3b4a6b', 0.85],
      ['Shoes', 'f7f3ea', 0.85],
    ] as const) {
      const material = byName.get(name)?.material as THREE.MeshStandardMaterial;
      expect(material).not.toBe(originals.get(name));
      expect(material.map).toBe(name === 'Hair' ? skinMap : null);
      expect(material.normalMap).toBe(skinNormal);
      expect(material.color.getHexString()).toBe(color);
      expect(material.roughness).toBeCloseTo(roughness, 6);
    }

    expect(byName.get('Eyes')?.material).toBe(originals.get('Eyes'));
    const lashes = byName.get('Eyelashes')?.material as THREE.MeshStandardMaterial;
    expect(lashes).not.toBe(originals.get('Eyelashes'));
    expect(lashes.map).toBe(skinMap);
    expect(lashes.alphaTest).toBeGreaterThan(0);
    expect(owned).not.toContain(originals.get('Eyes'));
    expect(owned).not.toContain(originals.get('Eyelashes'));
  });

  it("clones Kate's shared material so top, bottom, shoes, and body tint independently", () => {
    const root = new THREE.Group();
    const shared = sourceMaterial();
    for (const name of ['Ch21_Pants', 'Ch21_Shirt', 'Ch21_Body', 'Ch21_Shoes']) {
      root.add(mesh(name, shared));
    }
    const eyeSource = sourceMaterial();
    root.add(mesh('Ch21_Eyelasshes', eyeSource));

    const owned = applyCharacterTint(root, appearance, captureOriginalMaterials(root));
    const byName = new Map(
      root.children.map((child) => [
        child.name,
        (child as THREE.Mesh).material as THREE.MeshStandardMaterial,
      ]),
    );

    expect(owned).toHaveLength(5);
    expect(new Set(owned).size).toBe(5);

    const pants = byName.get('Ch21_Pants');
    const shirt = byName.get('Ch21_Shirt');
    const body = byName.get('Ch21_Body');
    const shoes = byName.get('Ch21_Shoes');
    expect(new Set([pants, shirt, body, shoes]).size).toBe(4);
    expect(pants?.color.getHexString()).toBe('3b4a6b');
    expect(shirt?.color.getHexString()).toBe('3d5a80');
    expect(shoes?.color.getHexString()).toBe('f7f3ea');
    expect(body?.map).toBe(skinMap);
    expect(pants?.map).toBeNull();
    expect(shirt?.map).toBeNull();
    expect(shoes?.map).toBeNull();
    const lashes = byName.get('Ch21_Eyelasshes');
    expect(lashes).not.toBe(eyeSource);
    expect(lashes?.map).toBe(eyeSource.map);
    expect(lashes?.alphaTest).toBeGreaterThan(0);
    expect(eyeSource.alphaTest).toBe(0);
  });

  it('preserves an unknown mesh material and warns in development', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const root = new THREE.Group();
    const material = sourceMaterial();
    root.add(mesh('Cape', material));

    const owned = applyCharacterTint(root, appearance, captureOriginalMaterials(root));
    expect(owned).toHaveLength(0);
    expect((root.children[0] as THREE.Mesh).material).toBe(material);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Cape'));
    warn.mockRestore();
  });

  it('disposes only the material clones it owns', () => {
    const root = new THREE.Group();
    for (const name of ['Body', 'Hair', 'Eyes']) {
      root.add(mesh(name, sourceMaterial()));
    }
    const eyeSource = (root.children[2] as THREE.Mesh).material as THREE.Material;
    const owned = applyCharacterTint(root, appearance, captureOriginalMaterials(root));
    const disposals = owned.map((material) => vi.spyOn(material, 'dispose'));
    const eyeDisposal = vi.spyOn(eyeSource, 'dispose');

    disposeCharacterMaterials(owned);

    for (const disposal of disposals) expect(disposal).toHaveBeenCalledTimes(1);
    expect(eyeDisposal).not.toHaveBeenCalled();
  });
});

describe('character shadow setup', () => {
  it('disables culling on skinned meshes and skips eye shadow casting', () => {
    const root = new THREE.Group();
    const body = new THREE.SkinnedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), sourceMaterial());
    body.name = 'Body';
    const eyes = mesh('Eyes', sourceMaterial());
    root.add(body, eyes);

    configureCharacterMeshes(root);

    expect(body.frustumCulled).toBe(false);
    expect(body.castShadow).toBe(true);
    expect(body.receiveShadow).toBe(true);
    expect(eyes.castShadow).toBe(false);
    expect(eyes.receiveShadow).toBe(true);
    expect(eyes.geometry.boundingSphere).not.toBeNull();
  });
});
