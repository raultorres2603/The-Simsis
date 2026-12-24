import { getFinish, type FinishKind, type FinishSurface } from '@the-simsis/game-config';
import * as THREE from 'three';
import type { MaterialQuality } from '../../settings/GraphicsConfig';
import {
  hasTexture,
  loadFinishMaps,
  textureKey,
  type FinishMaps,
  type FinishTextureOptions,
} from './finishTextures';

/**
 * A finish as a material (TASK-077). `relief` is what stands out of a ceiling: the plaster of a
 * moulding, or the timber between two vaults.
 */
export type FinishSlot = `${FinishSurface}:${string}` | `ceiling:${string}:relief`;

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
  'ceiling-smooth': { roughness: 0.95 },
  moulding: { roughness: 0.9 },
  beams: { roughness: 0.95 },
  vault: { roughness: 1, normalScale: 1 },
};

/** How much of its own colour a ceiling gives back: no light of the scene comes from below. */
const CEILING_GLOW = 0.65;
const PLASTER = '#f6f4ef';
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

  private describe(slot: FinishSlot) {
    const [surface, code, relief] = slot.split(':') as [FinishSurface, string, string?];
    const finish = getFinish(surface, code) ?? getFinish(surface, 'a')!;
    const { kind } = finish;
    // Between the beams there is plaster, and between the vaults timber.
    const plaster = kind === 'moulding' || (kind === 'beams' && !relief);
    const timber = kind === 'vault' && relief !== undefined;
    return {
      kind: timber ? ('beams' as const) : kind,
      variant: timber ? 'wood-walnut' : finish.variant,
      colour: plaster ? PLASTER : timber ? '#6d4a33' : finish.colour,
      surface,
      plaster,
    };
  }

  private textureOf(slot: FinishSlot): string {
    const { kind, variant } = this.describe(slot);
    return textureKey(kind, variant);
  }

  private build(slot: FinishSlot): Shaded {
    const { kind, variant, colour, surface, plaster } = this.describe(slot);
    const { quality } = this.options;
    const look = LOOKS[kind];
    const glow = surface === 'ceiling' ? CEILING_GLOW : 0;
    const common = {
      color: colour,
      emissive: glow > 0 ? colour : '#000000',
      emissiveIntensity: glow > 0 ? glow : 1,
    };
    const standard = { ...common, roughness: look.roughness, metalness: 0 };
    const material =
      quality === 'basic'
        ? new THREE.MeshLambertMaterial(common)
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
    if (plaster || !hasTexture(kind, variant)) {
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
        if (glow > 0) {
          material.emissive.set(painted ? colour : '#ffffff');
          material.emissiveMap = loaded.map;
        }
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

function disposeMaps(maps: FinishMaps | null): void {
  maps?.map.dispose();
  maps?.normalMap?.dispose();
  maps?.roughnessMap?.dispose();
}
