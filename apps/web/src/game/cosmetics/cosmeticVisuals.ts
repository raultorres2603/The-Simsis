import {
  HAIR_COLORS,
  SHOP_ITEMS,
  getShopItem,
  paletteColor,
  type CosmeticSlot,
  type Equipment,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import wornVisuals from '../makehuman/wornVisuals.json';
import type { AccessoryModelId, AccessoryModelSpec } from './accessoryModels';

/**
 * Item id → what the character looks like while wearing it.
 *
 * Pure data: no three.js here, so the catalog can be checked in a node test.
 * Clothes, jewellery, hats, glasses and haircuts are MakeHuman items fitted to the
 * body (TASK-062), listed in `makehuman/wornVisuals.json`. `PROCEDURAL_VISUALS` holds
 * the bags and hair dyes, plus the look of the first 30 items on a model without a
 * MakeHuman body: colour, pattern and fabric variants of the model's own meshes.
 * Rigid accessories are one of three things, in order of preference:
 * - `mesh`: a CC0 rigid GLB (slice 40E) for four accessories;
 * - `model`: a procedural, tier-aware model (TASK-041) with real construction
 *   (straps, buckles, zips, stitching, panels, hinges) for bags, caps, hats, glasses;
 * - `parts`: boxes/spheres/cylinders in body-height metres, the fallback shown
 *   until a GLB has loaded.
 * No real brand, logo or slogan motifs.
 */

export type PatternId = 'stripes' | 'checker' | 'plaid' | 'dots' | 'splatter';

/** Where an accessory hangs: the rest-pose frame of one bone. */
export type AccessoryAnchor = 'head' | 'back' | 'hand';

export type PartShape = 'box' | 'sphere' | 'cylinder';

export interface CosmeticPart {
  readonly shape: PartShape;
  /**
   * box: width, height, depth. sphere: radii x, y, z. cylinder: radius x,
   * height, radius z. Metres on a 1.75 m body.
   */
  readonly size: readonly [number, number, number];
  /** Offset from the anchor bone, in the body frame (+Y up, +Z in front). */
  readonly position: readonly [number, number, number];
  /** Euler XYZ, radians. */
  readonly rotation?: readonly [number, number, number];
  /** A hex colour, or `hair` to follow the equipped hair colour. */
  readonly color: string;
  readonly roughness?: number;
  readonly metalness?: number;
}

/** A colour or pattern applied to the top, bottom or shoe meshes. */
export interface MaterialVisual {
  readonly kind: 'material';
  readonly slot: 'top' | 'bottom' | 'shoes';
  readonly color: string;
  readonly pattern?: PatternId;
  readonly roughness?: number;
}

/** A hair dye: recolours the character's own hair mesh. */
export interface HairColorVisual {
  readonly kind: 'hairColor';
  readonly color: string;
}

/**
 * A CC0 rigid mesh (slice 40E) standing in for `parts`. The GLB origin is the
 * mesh's resting point; `position`/`rotation`/`scale` place it on the anchor
 * bone in body metres, like a part.
 */
export interface AccessoryMesh {
  /** Same-origin registry path under `/assets/models/accessories/`. */
  readonly path: string;
  readonly position: readonly [number, number, number];
  /** Euler XYZ, radians. */
  readonly rotation?: readonly [number, number, number];
  /** Uniform scale from the GLB's native metres to body metres. */
  readonly scale: number;
}

/** A rigid accessory attached to a bone. */
export interface AccessoryVisual {
  readonly kind: 'accessory';
  readonly slot: 'head' | 'face' | 'bag';
  readonly anchor: AccessoryAnchor;
  /** Procedural geometry: the fallback while `mesh` loads, or the only look. */
  readonly parts: readonly CosmeticPart[];
  readonly mesh?: AccessoryMesh;
  /** Detailed procedural model; used when no `mesh` has loaded. Scales with graphics quality. */
  readonly model?: AccessoryModelSpec;
}

/** A MakeHuman item fitted to both bodies and bound to the skeleton (TASK-062). */
export interface WornVisual {
  readonly kind: 'worn';
  readonly slot: Exclude<CosmeticSlot, 'hairColor' | 'hairStyle'>;
  /** Id in `makehuman/wornAssets.json`. */
  readonly asset: string;
  /** Colour of a tintable asset. */
  readonly color?: string;
  /** Default garments it replaces, when that is not just its own slot. */
  readonly covers?: readonly ('top' | 'bottom' | 'shoes')[];
  /** Flat colour of the low-detail silhouette. */
  readonly silhouette?: string;
}

/** A barber cut: the fitted MakeHuman hair, and rigid parts for a model without one. */
export interface HairpieceVisual {
  readonly kind: 'hairpiece';
  readonly asset?: string;
  readonly slot: 'hairStyle';
  readonly anchor: 'head';
  readonly parts: readonly CosmeticPart[];
}

export type CosmeticVisual =
  MaterialVisual | HairColorVisual | AccessoryVisual | HairpieceVisual | WornVisual;

export const HAIR_PART_COLOR = 'hair';

function material(
  slot: MaterialVisual['slot'],
  color: string,
  pattern?: PatternId,
  roughness?: number,
): MaterialVisual {
  return { kind: 'material', slot, color, pattern, roughness };
}

function accessory(
  slot: AccessoryVisual['slot'],
  anchor: AccessoryAnchor,
  parts: readonly CosmeticPart[],
  mesh?: AccessoryMesh,
): AccessoryVisual {
  return { kind: 'accessory', slot, anchor, parts, mesh };
}

function modelled(
  slot: AccessoryVisual['slot'],
  anchor: AccessoryAnchor,
  model: AccessoryModelSpec,
  parts: readonly CosmeticPart[],
): AccessoryVisual {
  return { kind: 'accessory', slot, anchor, parts, model };
}

function model(
  id: AccessoryModelId,
  primary: string,
  secondary: string,
  trim: string,
): AccessoryModelSpec {
  return { id, primary, secondary, trim };
}

function hairpiece(parts: readonly CosmeticPart[]): HairpieceVisual {
  return { kind: 'hairpiece', slot: 'hairStyle', anchor: 'head', parts };
}

const HALF_PI = Math.PI / 2;

/** Registry directory of the slice 40E accessory GLBs. */
export const ACCESSORY_MODEL_DIR = '/assets/models/accessories';

function accessoryMesh(
  name: string,
  position: AccessoryMesh['position'],
  scale: number,
  rotation?: AccessoryMesh['rotation'],
): AccessoryMesh {
  return { path: `${ACCESSORY_MODEL_DIR}/${name}.glb`, position, rotation, scale };
}

const PROCEDURAL_VISUALS: Readonly<Record<string, CosmeticVisual>> = {
  // Kinetik Sportswear
  'top.kinetik.track-tee': material('top', '#e4572e', 'stripes'),
  'top.kinetik.zip-hoodie': material('top', '#2f4858', undefined, 0.95),
  'bottom.kinetik.sprint-shorts': material('bottom', '#1b9aaa'),
  'shoes.kinetik.pulse-runners': material('shoes', '#ff5a5f'),
  'head.kinetik.sport-cap': modelled(
    'head',
    'head',
    model('sport-cap', '#e4572e', '#c1431f', '#26262a'),
    [
      {
        shape: 'sphere',
        size: [0.105, 0.08, 0.115],
        position: [0, 0.15, -0.005],
        color: '#e4572e',
      },
      {
        shape: 'box',
        size: [0.15, 0.01, 0.09],
        position: [0, 0.135, 0.125],
        rotation: [0.12, 0, 0],
        color: '#c1431f',
      },
    ],
  ),
  'bag.kinetik.gym-sack': modelled(
    'bag',
    'back',
    model('gym-sack', '#2f4858', '#1b9aaa', '#e6dfcc'),
    [
      { shape: 'box', size: [0.25, 0.32, 0.1], position: [0, -0.07, -0.095], color: '#2f4858' },
      { shape: 'box', size: [0.26, 0.04, 0.11], position: [0, 0.11, -0.095], color: '#1b9aaa' },
    ],
  ),

  // Stride Lab
  'shoes.stridelab.canvas-lows': material('shoes', '#f1f1ee', undefined, 0.95),
  'shoes.stridelab.trail-boots': material('shoes', '#7a5c3e', undefined, 0.9),
  'shoes.stridelab.neon-kicks': material('shoes', '#9bff3d'),
  'bag.stridelab.crossbody': modelled(
    'bag',
    'back',
    model('crossbody', '#3a56c8', '#2b3a8f', '#222a63'),
    [
      { shape: 'box', size: [0.22, 0.16, 0.08], position: [0.12, -0.22, 0.0], color: '#4361ee' },
      {
        shape: 'box',
        size: [0.03, 0.5, 0.012],
        position: [0.04, -0.02, -0.045],
        rotation: [0, 0, 0.55],
        color: '#2b3a8f',
      },
      {
        shape: 'box',
        size: [0.035, 0.5, 0.03],
        position: [0.04, -0.02, 0.115],
        rotation: [0, 0, 0.55],
        color: '#2b3a8f',
      },
    ],
  ),

  'face.stridelab.round-specs': modelled(
    'face',
    'head',
    model('round-specs', '#1d1d1f', '#1d1d1f', '#9ec5d8'),
    [
      {
        shape: 'cylinder',
        size: [0.024, 0.008, 0.024],
        position: [-0.032, 0.085, 0.092],
        rotation: [HALF_PI, 0, 0],
        color: '#1d1d1f',
      },
      {
        shape: 'cylinder',
        size: [0.024, 0.008, 0.024],
        position: [0.032, 0.085, 0.092],
        rotation: [HALF_PI, 0, 0],
        color: '#1d1d1f',
      },
      { shape: 'box', size: [0.016, 0.004, 0.004], position: [0, 0.09, 0.094], color: '#1d1d1f' },
    ],
  ),
  'head.stridelab.knit-beanie': accessory(
    'head',
    'head',
    [
      {
        shape: 'sphere',
        size: [0.105, 0.09, 0.115],
        position: [0, 0.15, -0.005],
        color: '#f2a541',
      },
      {
        shape: 'sphere',
        size: [0.025, 0.025, 0.025],
        position: [0, 0.24, -0.005],
        color: '#f2a541',
      },
    ],
    accessoryMesh('knit-beanie', [0, 0.09, 0.004], 1.02),
  ),

  // Atelier Norte
  'top.ateliernorte.linen-shirt': material('top', '#e8dcc2', undefined, 0.95),
  'top.ateliernorte.wool-sweater': material('top', '#8c3b3b', 'stripes', 0.95),
  'bottom.ateliernorte.tailored-trousers': material('bottom', '#3b3b4f'),
  'bottom.ateliernorte.pleated-skirt': material('bottom', '#b5838d', 'plaid'),
  'head.ateliernorte.felt-hat': modelled(
    'head',
    'head',
    model('felt-hat', '#5c4a3a', '#5c4a3a', '#1f1a16'),
    [
      {
        shape: 'cylinder',
        size: [0.095, 0.075, 0.105],
        position: [0, 0.19, -0.005],
        color: '#5c4a3a',
      },
      { shape: 'cylinder', size: [0.17, 0.01, 0.18], position: [0, 0.15, 0], color: '#5c4a3a' },
    ],
  ),
  'bag.ateliernorte.leather-satchel': modelled(
    'bag',
    'back',
    model('leather-satchel', '#8b5a2b', '#6d4520', '#4a2f17'),
    [
      {
        shape: 'box',
        size: [0.3, 0.2, 0.09],
        position: [0.0, -0.18, -0.095],
        color: '#8b5a2b',
        roughness: 0.6,
      },
      { shape: 'box', size: [0.31, 0.05, 0.1], position: [0, -0.1, -0.095], color: '#6d4520' },
    ],
  ),

  // Ola Street
  'top.olastreet.graffiti-tee': material('top', '#f2c14e', 'splatter'),
  'top.olastreet.varsity-jacket': material('top', '#1f3a8a', 'stripes', 0.9),
  'bottom.olastreet.cargo-pants': material('bottom', '#6b705c', undefined, 0.95),
  'face.olastreet.mirror-shades': accessory(
    'face',
    'head',
    [
      {
        shape: 'box',
        size: [0.046, 0.03, 0.006],
        position: [-0.033, 0.085, 0.094],
        color: '#b8c4d6',
        metalness: 0.7,
        roughness: 0.2,
      },
      {
        shape: 'box',
        size: [0.046, 0.03, 0.006],
        position: [0.033, 0.085, 0.094],
        color: '#b8c4d6',
        metalness: 0.7,
        roughness: 0.2,
      },
      { shape: 'box', size: [0.13, 0.006, 0.005], position: [0, 0.096, 0.093], color: '#1d1d1f' },
    ],
    accessoryMesh('sport-sunglasses', [0, 0.046, 0.095], 1.1),
  ),
  'head.olastreet.bucket-hat': accessory(
    'head',
    'head',
    [
      {
        shape: 'cylinder',
        size: [0.095, 0.065, 0.105],
        position: [0, 0.18, 0.032],
        color: '#3a86ff',
      },
      { shape: 'cylinder', size: [0.15, 0.01, 0.16], position: [0, 0.14, 0.037], color: '#3a86ff' },
    ],
    accessoryMesh('bucket-hat', [0, 0.092, 0.041], 0.5),
  ),
  'bag.olastreet.mini-backpack': accessory(
    'bag',
    'back',
    [
      { shape: 'box', size: [0.24, 0.3, 0.1], position: [0, -0.02, -0.095], color: '#ff006e' },
      { shape: 'box', size: [0.2, 0.1, 0.03], position: [0, -0.07, -0.155], color: '#c4005a' },
    ],
    accessoryMesh('skate-backpack', [0, -0.24, -0.165], 0.7, [0, Math.PI, 0]),
  ),

  // Barbería Marea
  'hairColor.barber.copper': { kind: 'hairColor', color: '#b5651d' },
  'hairColor.barber.platinum': { kind: 'hairColor', color: '#e5e4e2' },
  'hairColor.barber.teal': { kind: 'hairColor', color: '#0f9d9a' },
  'hairStyle.barber.crop': hairpiece([
    {
      shape: 'sphere',
      size: [0.095, 0.08, 0.105],
      position: [0, 0.145, -0.005],
      color: HAIR_PART_COLOR,
    },
  ]),
  'hairStyle.barber.quiff': hairpiece([
    {
      shape: 'sphere',
      size: [0.095, 0.08, 0.105],
      position: [0, 0.145, -0.005],
      color: HAIR_PART_COLOR,
    },
    {
      shape: 'box',
      size: [0.08, 0.06, 0.1],
      position: [0, 0.205, 0.04],
      rotation: [-0.35, 0, 0],
      color: HAIR_PART_COLOR,
    },
  ]),
  'hairStyle.barber.bun': hairpiece([
    {
      shape: 'sphere',
      size: [0.095, 0.08, 0.105],
      position: [0, 0.145, -0.005],
      color: HAIR_PART_COLOR,
    },
    {
      shape: 'sphere',
      size: [0.04, 0.04, 0.04],
      position: [0, 0.225, -0.05],
      color: HAIR_PART_COLOR,
    },
  ]),
};

type WornEntry = Omit<WornVisual, 'kind' | 'slot'> & { readonly slot: CosmeticSlot };
const WORN_ENTRIES = wornVisuals as Readonly<Record<string, WornEntry>>;

function wornVisual(id: string, entry: WornEntry): CosmeticVisual {
  if (entry.slot !== 'hairStyle') return { ...entry, kind: 'worn' } as WornVisual;
  const cut = PROCEDURAL_VISUALS[id];
  return { ...hairpiece(cut?.kind === 'hairpiece' ? cut.parts : []), asset: entry.asset };
}

const VISUALS: ReadonlyMap<string, CosmeticVisual> = new Map([
  ...Object.entries(PROCEDURAL_VISUALS),
  ...Object.entries(WORN_ENTRIES).map(([id, entry]) => [id, wornVisual(id, entry)] as const),
]);

/** The visual for a catalog item, or `undefined` for an id this build does not know. */
export function getCosmeticVisual(itemId: string): CosmeticVisual | undefined {
  return VISUALS.get(itemId);
}

/** The look of an item on a model without a MakeHuman body. */
export function getProceduralVisual(itemId: string): CosmeticVisual | undefined {
  return Object.hasOwn(PROCEDURAL_VISUALS, itemId) ? PROCEDURAL_VISUALS[itemId] : undefined;
}

/** Catalog ids that have no visual, and visual ids that are not in the catalog. */
export function auditCosmeticVisuals(): { missing: string[]; orphaned: string[] } {
  const catalog = new Set(SHOP_ITEMS.map((item) => item.id));
  return {
    missing: SHOP_ITEMS.filter((item) => !VISUALS.has(item.id)).map((item) => item.id),
    orphaned: [...VISUALS.keys()].filter((id) => !catalog.has(id)),
  };
}

/** The slot a visual belongs to, used to reject a visual that does not match its catalog slot. */
export function visualSlot(visual: CosmeticVisual): CosmeticSlot {
  switch (visual.kind) {
    case 'material':
    case 'accessory':
    case 'hairpiece':
    case 'worn':
      return visual.slot;
    case 'hairColor':
      return 'hairColor';
  }
}

/** The visual of the item worn in `slot`, only when it is a valid visual for that slot. */
export function equippedVisual(equipment: Equipment, slot: CosmeticSlot): CosmeticVisual | null {
  const id = equipment[slot];
  if (!id) return null;
  const item = getShopItem(id);
  const visual = getCosmeticVisual(id);
  if (!item || !visual || item.slot !== slot || visualSlot(visual) !== slot) return null;
  return visual;
}

/** Like `equippedVisual`, for a model that cannot wear the fitted MakeHuman items. */
export function equippedProceduralVisual(
  equipment: Equipment,
  slot: CosmeticSlot,
): CosmeticVisual | null {
  const visual = equippedVisual(equipment, slot);
  return visual?.kind === 'worn' ? (getProceduralVisual(equipment[slot]!) ?? null) : visual;
}

/** The accessory GLB paths the worn items need (sorted, de-duplicated). */
export function wornMeshPaths(equipment: Equipment | undefined): string[] {
  if (!equipment) return [];
  const paths = new Set<string>();
  for (const slot of ['head', 'face', 'bag'] as const) {
    const visual = equippedVisual(equipment, slot);
    if (visual?.kind === 'accessory' && visual.mesh) paths.add(visual.mesh.path);
  }
  return [...paths].sort();
}

export interface CosmeticColors {
  readonly hair: string;
  readonly top?: string;
  readonly bottom?: string;
  readonly shoes?: string;
}

/**
 * Flat colours for the low-LOD silhouette: the hair colour and any worn garment.
 * A one-piece colours everything it covers. The silhouette has no accessories or patterns.
 */
export function resolveCosmeticColors(
  appearance: Pick<AvatarAppearance, 'hairColor'>,
  equipment: Equipment,
): CosmeticColors {
  const hair = equippedVisual(equipment, 'hairColor');
  const colors: { top?: string; bottom?: string; shoes?: string } = {};
  for (const slot of ['top', 'bottom', 'shoes'] as const) {
    const visual = equippedVisual(equipment, slot);
    if (visual?.kind === 'material') colors[slot] ??= visual.color;
    if (visual?.kind !== 'worn') continue;
    for (const part of visual.covers ?? [slot]) colors[part] ??= visual.silhouette;
  }
  return {
    ...colors,
    hair: hair?.kind === 'hairColor' ? hair.color : paletteColor(HAIR_COLORS, appearance.hairColor),
  };
}

/** Every accessory GLB path the procedural looks reference (for checks). */
export function accessoryMeshPaths(): string[] {
  const paths = new Set<string>();
  for (const visual of Object.values(PROCEDURAL_VISUALS)) {
    if (visual.kind === 'accessory' && visual.mesh) paths.add(visual.mesh.path);
  }
  return [...paths].sort();
}
