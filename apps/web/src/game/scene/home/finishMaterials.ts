import {
  getFinish,
  type FinishDefinition,
  type FinishKind,
  type FinishSurface,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import type { MaterialQuality } from '../../settings/GraphicsConfig';
import {
  hasTexture,
  loadFinishMaps,
  textureKey,
  type FinishMaps,
  type FinishTextureOptions,
} from './finishTextures';

/** A finish as a material (TASK-077): its surface and its code. */
export type FinishSlot = `${FinishSurface}:${string}`;

interface Look {
  readonly roughness: number;
  readonly normalScale?: number;
  readonly clearcoat?: number;
  readonly clearcoatRoughness?: number;
  readonly sheen?: number;
}

const LOOKS: Readonly<Record<FinishKind, Look>> = {
  smooth: { roughness: 0.92 },
  'gotele-fine': { roughness: 0.9, normalScale: 0.75 },
  'gotele-thick': { roughness: 0.88, normalScale: 0.55 },
  stucco: { roughness: 0.3, normalScale: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.2 },
  brick: { roughness: 1, normalScale: 1 },
  wallpaper: { roughness: 0.82, normalScale: 0.8 },
  upholstery: { roughness: 0.95, normalScale: 0.9, sheen: 0.7 },
  'wall-tile': { roughness: 0.16, normalScale: 0.6, clearcoat: 0.7, clearcoatRoughness: 0.08 },
  'wall-wood': { roughness: 0.52, normalScale: 0.9, clearcoat: 0.15, clearcoatRoughness: 0.4 },
  parquet: { roughness: 0.6, normalScale: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.22 },
  'floor-tile': { roughness: 0.34, normalScale: 0.6, clearcoat: 0.4, clearcoatRoughness: 0.16 },
  terrazzo: { roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.1 },
  marble: { roughness: 0.2, normalScale: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.06 },
  carpet: { roughness: 1, normalScale: 1, sheen: 0.5 },
};

/** Faded this far, a wall leaves no depth behind that would hide or shade what it shows. */
export const CLEAR_ALPHA = 0.02;

export interface FinishMaterialOptions extends FinishTextureOptions {
  readonly quality: MaterialQuality;
}

type Shaded = THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;

/** The materials of the finishes in use, alive while somebody holds them. */
export class FinishMaterials {
  private readonly materials = new Map<string, Shaded>();
  private readonly textures = new Map<string, Promise<FinishMaps | null>>();
  private readonly ready = new Set<string>();
  private owners = 0;

  constructor(private readonly options: FinishMaterialOptions) {}

  /** `fading` is a copy with an opacity in each vertex, for the walls that hide the player. */
  get(slot: FinishSlot, fading = false): THREE.Material {
    const id = fading ? `${slot}|fading` : slot;
    let material = this.materials.get(id);
    if (!material) {
      material = this.build(slot);
      if (fading) {
        material.transparent = true;
        material.vertexColors = true;
        material.alphaTest = CLEAR_ALPHA;
      }
      this.materials.set(id, material);
    }
    return material;
  }

  /** True once a finish looks as it will: its textures are there, or are not coming. */
  isReady(slot: FinishSlot): boolean {
    this.get(slot);
    return this.ready.has(slot);
  }

  /** Lets go of every finish but some. */
  keep(slots: ReadonlySet<string>): void {
    const kept = new Set<string>();
    for (const [id, material] of this.materials) {
      const slot = id.split('|')[0] as FinishSlot;
      if (slots.has(slot)) {
        kept.add(this.textureOf(slot));
        continue;
      }
      material.dispose();
      this.materials.delete(id);
      this.ready.delete(slot);
    }
    for (const [key, maps] of this.textures) {
      if (kept.has(key)) continue;
      this.textures.delete(key);
      void maps.then(disposeMaps, () => undefined);
    }
  }

  /**
   * Holds them until the function it returns is called. React may let go and hold again at once: the
   * meshes keep their materials through that, so nothing is freed until nobody has come back.
   */
  hold(): () => void {
    this.owners += 1;
    return () => {
      this.owners -= 1;
      setTimeout(() => {
        if (this.owners === 0) this.keep(new Set());
      }, 0);
    };
  }

  private textureOf(slot: FinishSlot): string {
    const { kind, variant } = finishOf(slot);
    return textureKey(kind, variant);
  }

  private build(slot: FinishSlot): Shaded {
    const { kind, variant, colour } = finishOf(slot);
    const { quality } = this.options;
    const look = LOOKS[kind];
    const standard = { color: colour, roughness: look.roughness, metalness: 0 };
    const material =
      quality === 'basic'
        ? new THREE.MeshLambertMaterial({ color: colour })
        : quality === 'standard'
          ? new THREE.MeshStandardMaterial(standard)
          : new THREE.MeshPhysicalMaterial({
              ...standard,
              clearcoat: look.clearcoat ?? 0,
              clearcoatRoughness: look.clearcoatRoughness ?? 0,
              sheen: look.sheen ?? 0,
              sheenColor: new THREE.Color('#ffffff'),
              sheenRoughness: 0.6,
            });
    if (!hasTexture(kind, variant)) {
      this.ready.add(slot);
      return material;
    }
    const key = textureKey(kind, variant);
    let maps = this.textures.get(key);
    if (!maps) {
      maps = loadFinishMaps(kind, variant, this.options);
      this.textures.set(key, maps);
    }
    // A paint keeps its colour over the drawing; the rest have it in the texture.
    const painted = key === kind;
    void maps.then(
      (loaded) => {
        if (!loaded || this.textures.get(key) !== maps) return;
        material.map = loaded.map;
        if (!painted) material.color.set('#ffffff');
        if (material instanceof THREE.MeshStandardMaterial) {
          material.normalMap = loaded.normalMap;
          material.normalScale.setScalar(look.normalScale ?? 0);
          material.roughnessMap = loaded.roughnessMap;
        }
        material.needsUpdate = true;
        this.ready.add(slot);
      },
      () => this.ready.add(slot),
    );
    return material;
  }
}

function finishOf(slot: FinishSlot): FinishDefinition {
  const [surface, code] = slot.split(':') as [FinishSurface, string];
  return getFinish(surface, code) ?? getFinish(surface, 'a')!;
}

function disposeMaps(maps: FinishMaps | null): void {
  maps?.map.dispose();
  maps?.normalMap?.dispose();
  maps?.roughnessMap?.dispose();
}
