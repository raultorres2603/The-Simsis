import * as THREE from 'three';
import type { MaterialQuality } from '../../settings/GraphicsConfig';
import { MALL_SLOTS, type MallSlot } from './geometryKit';
import {
  createLawn,
  createPlankFloor,
  createRug,
  createTileFloor,
  createWeaveNormal,
  createWoodGrain,
} from './proceduralTextures';

/**
 * Materials of the mall for one realism level.
 * - `basic` (Low): flat-lit Lambert surfaces, no textures. Stylized and cheap.
 * - `standard` (Medium): PBR roughness/metalness with grain, weave and tile detail.
 * - `physical` (High, Ultra): clearcoat floors and stone, sheen fabric, reflective glass.
 */

export interface MallMaterials {
  readonly slots: Record<MallSlot, THREE.Material>;
  readonly tileFloor: THREE.Material;
  readonly plankFloor: THREE.Material;
  readonly wall: THREE.Material;
  readonly dispose: () => void;
}

const CLOTH_COLOURS = ['#c8553d', '#3b6ea5', '#d9b44a', '#5d8f6a'] as const;

export interface MaterialOptions {
  quality: MaterialQuality;
  anisotropy: number;
}

export function createMallMaterials(options: MaterialOptions): MallMaterials {
  const { quality, anisotropy } = options;
  const owned: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void } | null>(value: T): T => {
    if (value) owned.push(value);
    return value;
  };

  const textured = quality !== 'basic';
  const physical = quality === 'physical';
  const weave = textured ? track(createWeaveNormal(anisotropy)) : null;
  const grain = textured ? track(createWoodGrain(anisotropy)) : null;
  const lawn = textured ? track(createLawn(anisotropy)) : null;
  const rug = textured ? track(createRug(anisotropy)) : null;
  const tile = textured ? track(createTileFloor(anisotropy, 1 / 2.4, 1 / 2.4)) : null;
  const planks = textured ? track(createPlankFloor(anisotropy, 4, 3)) : null;

  type Params = {
    color: string;
    roughness?: number;
    metalness?: number;
    map?: THREE.Texture | null;
    normalMap?: THREE.Texture | null;
    transparent?: boolean;
    opacity?: number;
    emissive?: string;
    emissiveIntensity?: number;
    side?: THREE.Side;
    depthWrite?: boolean;
    clearcoat?: number;
    clearcoatRoughness?: number;
    sheen?: number;
    sheenColor?: string;
    sheenRoughness?: number;
    envMapIntensity?: number;
    normalScale?: number;
  };

  const make = (p: Params): THREE.Material => {
    if (quality === 'basic') {
      return track(
        new THREE.MeshLambertMaterial({
          color: p.color,
          transparent: p.transparent,
          opacity: p.opacity ?? 1,
          emissive: p.emissive ?? '#000000',
          emissiveIntensity: p.emissiveIntensity ?? 1,
          depthWrite: p.depthWrite,
          side: p.side,
        }),
      );
    }
    const common = {
      color: p.color,
      roughness: p.roughness ?? 0.7,
      metalness: p.metalness ?? 0,
      map: p.map ?? null,
      normalMap: p.normalMap ?? null,
      normalScale: new THREE.Vector2(p.normalScale ?? 0.6, p.normalScale ?? 0.6),
      transparent: p.transparent,
      opacity: p.opacity ?? 1,
      emissive: p.emissive ?? '#000000',
      emissiveIntensity: p.emissiveIntensity ?? 1,
      side: p.side,
      depthWrite: p.depthWrite,
      envMapIntensity: p.envMapIntensity ?? 1,
    };
    if (!physical) return track(new THREE.MeshStandardMaterial(common));
    return track(
      new THREE.MeshPhysicalMaterial({
        ...common,
        clearcoat: p.clearcoat ?? 0,
        clearcoatRoughness: p.clearcoatRoughness ?? 0.1,
        sheen: p.sheen ?? 0,
        sheenColor: new THREE.Color(p.sheenColor ?? '#ffffff'),
        sheenRoughness: p.sheenRoughness ?? 0.5,
      }),
    );
  };

  const light = track(
    quality === 'basic'
      ? new THREE.MeshBasicMaterial({ color: '#fff1cc' })
      : new THREE.MeshStandardMaterial({
          color: '#fff4dc',
          emissive: '#ffd89a',
          emissiveIntensity: physical ? 2.4 : 1.6,
          toneMapped: false,
        }),
  );

  const cloth = (index: number): THREE.Material =>
    make({
      color: CLOTH_COLOURS[index]!,
      roughness: 0.92,
      normalMap: weave,
      sheen: 0.8,
      sheenColor: '#ffffff',
      sheenRoughness: 0.6,
    });

  const slots: Record<MallSlot, THREE.Material> = {
    fabric: make({
      color: '#ffffff',
      roughness: 0.95,
      normalMap: weave,
      sheen: 1,
      sheenColor: '#f2eadf',
      sheenRoughness: 0.55,
      normalScale: 0.9,
    }),
    wood: make({
      color: textured ? '#ffffff' : '#a77b52',
      roughness: 0.55,
      map: grain,
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
    }),
    woodDark: make({
      color: '#8a6a50',
      roughness: 0.5,
      map: grain,
      clearcoat: 0.3,
      clearcoatRoughness: 0.3,
    }),
    metal: make({ color: '#2c2f34', roughness: 0.42, metalness: 0.85, envMapIntensity: 1.4 }),
    brass: make({ color: '#c9a24b', roughness: 0.28, metalness: 1, envMapIntensity: 1.6 }),
    stone: make({ color: '#ece7de', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
    glass: make({
      color: '#d4eaf0',
      roughness: 0.04,
      metalness: 0.1,
      transparent: true,
      opacity: quality === 'basic' ? 0.2 : 0.14,
      depthWrite: false,
      envMapIntensity: 2.2,
      side: THREE.DoubleSide,
    }),
    dark: make({ color: '#1c1e21', roughness: 0.75 }),
    leaf: make({ color: '#3d7a3a', roughness: 0.8, side: THREE.DoubleSide }),
    leafLight: make({ color: '#6fa14a', roughness: 0.8, side: THREE.DoubleSide }),
    soil: make({ color: '#4a3626', roughness: 1 }),
    lawn: make({ color: textured ? '#ffffff' : '#5c8f3c', roughness: 1, map: lawn }),
    plaster: make({ color: '#e0d9cc', roughness: 0.92 }),
    light,
    ceramic: make({ color: '#f6f3ec', roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.05 }),
    flowerA: make({ color: '#e0607e', roughness: 0.7 }),
    flowerB: make({ color: '#f1c84a', roughness: 0.7 }),
    rug: make({
      color: textured ? '#ffffff' : '#c9b99f',
      roughness: 1,
      map: rug,
      normalMap: weave,
      normalScale: 0.5,
    }),
    cloth1: cloth(0),
    cloth2: cloth(1),
    cloth3: cloth(2),
    cloth4: cloth(3),
    chrome: make({ color: '#dfe5ea', roughness: 0.12, metalness: 1, envMapIntensity: 1.8 }),
    water: make({
      color: '#4aa8cc',
      roughness: 0.05,
      metalness: 0.05,
      transparent: true,
      opacity: quality === 'basic' ? 0.78 : 0.68,
      depthWrite: false,
      envMapIntensity: 2,
    }),
    taupe: make({ color: '#a89a82', roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
    red: make({ color: '#b9252b', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
  };

  const tileFloor = make({
    color: textured ? '#ffffff' : '#ddd2ba',
    roughness: physical ? 0.32 : 0.55,
    map: tile,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.2,
  });
  const plankFloor = make({
    color: textured ? '#ffffff' : '#a98660',
    roughness: physical ? 0.42 : 0.6,
    map: planks,
    clearcoat: 0.5,
    clearcoatRoughness: 0.25,
  });
  const wall = make({ color: '#e3dccf', roughness: 0.93 });

  return {
    slots,
    tileFloor,
    plankFloor,
    wall,
    dispose: () => {
      for (const item of owned) item.dispose();
    },
  };
}

export { MALL_SLOTS };
