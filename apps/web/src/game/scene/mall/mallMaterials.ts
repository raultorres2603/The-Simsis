import * as THREE from 'three';
import type { MaterialQuality } from '../../settings/GraphicsConfig';
import { applyLeafCard, applyLeafSurface } from '../foliageSurface/leafSurface';
import { applyGlassSurface, GLASS_SKY_TINT } from '../glassSurface';
import {
  createWaterClock,
  createWaterMaterial,
  FLAT_POOL,
  type WaterClock,
  type WaterSurfaceLevel,
} from '../waterSurface';
import type { MallSlot } from './geometryKit';
import {
  createLawn,
  createLawnNormal,
  createLeafCluster,
  createMineralTexture,
  createPlankFloor,
  createPlankFloorNormal,
  createRug,
  createTileFloor,
  createTileFloorNormal,
  createWeaveNormal,
  withTextureScale,
  createWoodGrain,
  createWoodGrainNormal,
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
  /** Drives the animated water (Medium and up); the scene writes it once a frame. */
  readonly waterClock: WaterClock;
  readonly dispose: () => void;
}

const CLOTH_COLOURS = ['#c8553d', '#3b6ea5', '#d9b44a', '#5d8f6a'] as const;

export interface MaterialOptions {
  quality: MaterialQuality;
  anisotropy: number;
  /** GraphicsConfig.textureScale: 2 draws the procedural canvases at twice the pixel size. */
  textureScale?: number;
  /** Fountain water detail (TASK-058); Low (0) keeps the flat stylized water. */
  waterLevel?: WaterSurfaceLevel;
  /** Normal map of the animated water, owned by the caller (canvas-generated). */
  waterNormal?: THREE.Texture | null;
}

/** Indoor pool: ceiling lights only, so a weaker sparkle than the plaza sun. */
const MALL_POOL = { ...FLAT_POOL, sparkle: 0.2 } as const;

export function createMallMaterials(options: MaterialOptions): MallMaterials {
  const { quality, anisotropy, textureScale = 1, waterLevel = 0, waterNormal = null } = options;
  const owned: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void } | null>(value: T): T => {
    if (value) owned.push(value);
    return value;
  };

  const textured = quality !== 'basic';
  const waterClock = createWaterClock();
  const physical = quality === 'physical';
  const {
    weave,
    grain,
    lawn,
    lawnNormal,
    leafCluster,
    mineral,
    rug,
    tile,
    tileNormal,
    planks,
    planksNormal,
    grainNormal,
  } = withTextureScale(textureScale, () => ({
    weave: textured ? track(createWeaveNormal(anisotropy)) : null,
    grain: textured ? track(createWoodGrain(anisotropy)) : null,
    lawn: textured ? track(createLawn(anisotropy)) : null,
    lawnNormal: textured ? track(createLawnNormal(anisotropy)) : null,
    leafCluster: textured ? track(createLeafCluster(anisotropy)) : null,
    mineral: textured ? track(createMineralTexture(anisotropy)) : null,
    rug: textured ? track(createRug(anisotropy)) : null,
    tile: textured ? track(createTileFloor(anisotropy, 1 / 2.4, 1 / 2.4)) : null,
    tileNormal: textured ? track(createTileFloorNormal(anisotropy, 1 / 2.4, 1 / 2.4)) : null,
    planks: textured ? track(createPlankFloor(anisotropy, 4, 3)) : null,
    planksNormal: textured ? track(createPlankFloorNormal(anisotropy, 4, 3)) : null,
    grainNormal: textured ? track(createWoodGrainNormal(anisotropy)) : null,
  }));

  type Params = {
    color: string;
    roughness?: number;
    metalness?: number;
    map?: THREE.Texture | null;
    normalMap?: THREE.Texture | null;
    roughnessMap?: THREE.Texture | null;
    alphaTest?: number;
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

  const glassSurface = (material: THREE.Material): THREE.Material => {
    applyGlassSurface(material, {
      transparent: true,
      sky: quality === 'basic' ? GLASS_SKY_TINT : null,
    });
    return material;
  };

  const make = (p: Params): THREE.Material => {
    if (quality === 'basic') {
      return track(
        new THREE.MeshLambertMaterial({
          color: p.color,
          transparent: p.transparent ?? false,
          opacity: p.opacity ?? 1,
          emissive: p.emissive ?? '#000000',
          emissiveIntensity: p.emissiveIntensity ?? 1,
          alphaTest: p.alphaTest ?? 0,
          depthWrite: p.depthWrite ?? true,
          side: p.side ?? THREE.FrontSide,
        }),
      );
    }
    const common = {
      color: p.color,
      roughness: p.roughness ?? 0.7,
      metalness: p.metalness ?? 0,
      map: p.map ?? null,
      normalMap: p.normalMap ?? null,
      roughnessMap: p.roughnessMap ?? null,
      normalScale: new THREE.Vector2(p.normalScale ?? 0.6, p.normalScale ?? 0.6),
      alphaTest: p.alphaTest ?? 0,
      transparent: p.transparent ?? false,
      opacity: p.opacity ?? 1,
      emissive: p.emissive ?? '#000000',
      emissiveIntensity: p.emissiveIntensity ?? 1,
      side: p.side ?? THREE.FrontSide,
      depthWrite: p.depthWrite ?? true,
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

  /** Lit neon tube: always bright, never tone-mapped. */
  const glow = (colour: string): THREE.Material =>
    track(new THREE.MeshBasicMaterial({ color: colour, toneMapped: false }));

  const cloth = (index: number): THREE.Material =>
    make({
      color: CLOTH_COLOURS[index]!,
      roughness: 0.92,
      normalMap: weave,
      sheen: 0.8,
      sheenColor: '#ffffff',
      sheenRoughness: 0.6,
    });

  /** Crowns, shrubs and hedges; a flat colour on Low. */
  const leaves = (color: string): THREE.Material => {
    const material = make({ color, envMapIntensity: 0.55 });
    if (material instanceof THREE.MeshStandardMaterial) applyLeafSurface(material);
    return material;
  };

  const looseLeaves = make({
    color: '#6d9c4d',
    roughness: 0.72,
    map: leafCluster,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    envMapIntensity: 0.7,
  });
  if (looseLeaves instanceof THREE.MeshStandardMaterial) applyLeafCard(looseLeaves);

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
      roughness: 0.46,
      map: grain,
      normalMap: grainNormal,
      normalScale: 0.3,
      clearcoat: 0.32,
      clearcoatRoughness: 0.28,
    }),
    woodDark: make({
      color: '#8a6a50',
      roughness: 0.44,
      map: grain,
      normalMap: grainNormal,
      normalScale: 0.34,
      clearcoat: 0.35,
      clearcoatRoughness: 0.26,
    }),
    metal: make({ color: '#2c2f34', roughness: 0.3, metalness: 0.85, envMapIntensity: 1.6 }),
    brass: make({ color: '#c9a24b', roughness: 0.22, metalness: 1, envMapIntensity: 1.8 }),
    stone: make({
      color: textured ? '#f7f2e8' : '#ece7de',
      roughness: 0.34,
      map: mineral,
      clearcoat: 0.48,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.15,
    }),
    // TASK-058: dielectric glass whose reflection survives the low opacity
    // (see glassSurface.ts); no clearcoat, which doubled the specular lobe.
    glass: glassSurface(
      make({
        color: '#d4eaf0',
        roughness: 0.03,
        metalness: 0,
        transparent: true,
        opacity: quality === 'basic' ? 0.2 : 0.12,
        depthWrite: false,
        envMapIntensity: physical ? 1.5 : 1.3,
        side: THREE.DoubleSide,
      }),
    ),
    dark: make({ color: '#1c1e21', roughness: 0.68 }),
    leaf: leaves('#356d34'),
    leafLight: leaves('#78a94f'),
    leafCard: looseLeaves,
    soil: make({ color: '#4a3626', roughness: 1 }),
    lawn: make({
      color: textured ? '#ffffff' : '#5c8f3c',
      roughness: 0.94,
      map: lawn,
      normalMap: lawnNormal,
      normalScale: 0.42,
    }),
    plaster: make({
      color: textured ? '#f2ede3' : '#e0d9cc',
      roughness: 0.88,
      map: mineral,
    }),
    light,
    ceramic: make({
      color: textured ? '#ffffff' : '#f6f3ec',
      roughness: 0.18,
      map: mineral,
      clearcoat: 0.85,
      clearcoatRoughness: 0.05,
    }),
    flowerA: make({ color: '#e0607e', roughness: 0.7 }),
    flowerB: make({ color: '#f1c84a', roughness: 0.7 }),
    flowerC: make({ color: '#a982c8', roughness: 0.72 }),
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
    chrome: make({ color: '#dfe5ea', roughness: 0.08, metalness: 1, envMapIntensity: 2.2 }),
    // TASK-058: Medium and up share the plaza's animated water shading.
    water:
      quality === 'basic' || waterLevel === 0 || waterNormal === null
        ? make({
            color: '#62bad4',
            roughness: 0.035,
            metalness: 0.04,
            transparent: true,
            opacity: quality === 'basic' ? 0.78 : 0.64,
            depthWrite: false,
            envMapIntensity: 2.2,
            clearcoat: 1,
            clearcoatRoughness: 0.025,
          })
        : track(
            createWaterMaterial({
              level: waterLevel,
              normalMap: waterNormal,
              time: waterClock,
              pool: MALL_POOL,
            }),
          ),
    taupe: make({ color: '#a89a82', roughness: 0.24, clearcoat: 0.75, clearcoatRoughness: 0.08 }),
    red: make({ color: '#b9252b', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25 }),
    neon: glow('#38c8ff'),
    neonPink: glow('#ff5fb4'),
    steel: make({ color: '#c3c8cc', roughness: 0.36, metalness: 0.4, envMapIntensity: 1.3 }),
  };

  const tileFloor = make({
    color: textured ? '#ffffff' : '#ddd2ba',
    roughness: physical ? 0.22 : 0.46,
    map: tile,
    normalMap: tileNormal,
    normalScale: physical ? 0.16 : 0.28,
    clearcoat: 0.92,
    clearcoatRoughness: 0.055,
    envMapIntensity: physical ? 1.2 : 0.9,
  });
  const plankFloor = make({
    color: textured ? '#ffffff' : '#a98660',
    roughness: physical ? 0.34 : 0.56,
    map: planks,
    normalMap: planksNormal,
    normalScale: 0.3,
    clearcoat: 0.58,
    clearcoatRoughness: 0.2,
    envMapIntensity: 0.8,
  });
  const wall = make({
    color: textured ? '#f0e9dc' : '#e3dccf',
    roughness: 0.9,
    map: mineral,
  });

  return {
    slots,
    tileFloor,
    plankFloor,
    wall,
    waterClock,
    dispose: () => {
      for (const item of owned) item.dispose();
    },
  };
}
