import type { PatternId } from '../cosmetics/cosmeticVisuals';

/**
 * TASK-059 garment construction per catalog item (pure data).
 *
 * Every existing top, bottom and shoe item maps to a real garment build: which
 * fabric, where sleeves and legs end, whether it is an outer layer, and its
 * construction details (hood, zip, buttons, cuffs, belt, pockets, sole, boot
 * shaft). Colours and patterns still come from `cosmeticVisuals`, so the shop
 * catalog and economy are unchanged. The default outfit (nothing equipped) is a
 * build too, so the creator colours also get fabric instead of a flat recolour.
 */

export type FabricId =
  | 'cotton_jersey'
  | 'fleece'
  | 'wool_knit'
  | 'denim'
  | 'wool_suiting'
  | 'leather'
  | 'synthetic'
  | 'linen';

export const FABRIC_IDS: readonly FabricId[] = [
  'cotton_jersey',
  'fleece',
  'wool_knit',
  'denim',
  'wool_suiting',
  'leather',
  'synthetic',
  'linen',
];

export interface FabricProfile {
  readonly roughness: number;
  readonly normalScale: number;
  /** Metres covered by one texture repeat. */
  readonly tileMetres: number;
  /** Physical tier: cloth sheen (0 = none). */
  readonly sheen: number;
  /** Physical tier: clearcoat (leather, coated synthetics). */
  readonly clearcoat: number;
  /** Garment thickness in metres (outer layers and hem turn-backs). */
  readonly thickness: number;
}

export const FABRICS: Readonly<Record<FabricId, FabricProfile>> = {
  cotton_jersey: {
    roughness: 0.9,
    normalScale: 0.55,
    tileMetres: 0.1,
    sheen: 0.45,
    clearcoat: 0,
    thickness: 0.0035,
  },
  fleece: {
    roughness: 0.96,
    normalScale: 0.5,
    tileMetres: 0.14,
    sheen: 0.8,
    clearcoat: 0,
    thickness: 0.009,
  },
  wool_knit: {
    roughness: 0.95,
    normalScale: 0.9,
    tileMetres: 0.12,
    sheen: 0.85,
    clearcoat: 0,
    thickness: 0.008,
  },
  denim: {
    roughness: 0.85,
    normalScale: 0.8,
    tileMetres: 0.16,
    sheen: 0.25,
    clearcoat: 0,
    thickness: 0.005,
  },
  wool_suiting: {
    roughness: 0.8,
    normalScale: 0.5,
    tileMetres: 0.12,
    sheen: 0.6,
    clearcoat: 0,
    thickness: 0.006,
  },
  leather: {
    roughness: 0.48,
    normalScale: 0.7,
    tileMetres: 0.22,
    sheen: 0,
    clearcoat: 0.35,
    thickness: 0.006,
  },
  synthetic: {
    roughness: 0.55,
    normalScale: 0.4,
    tileMetres: 0.12,
    sheen: 0.2,
    clearcoat: 0.12,
    thickness: 0.004,
  },
  linen: {
    roughness: 0.9,
    normalScale: 0.6,
    tileMetres: 0.15,
    sheen: 0.35,
    clearcoat: 0,
    thickness: 0.003,
  },
};

export interface TrimSpec {
  readonly fabric: FabricId;
  /** Hex colour, or `main` for the garment colour, `darker` for a shade of it. */
  readonly color: string;
}

export interface TopSpec {
  readonly kind: 'top';
  readonly fabric: FabricId;
  /** Arm coordinate where the sleeve ends: 0 shoulder, 1 elbow, 2 wrist. */
  readonly sleeve: number;
  /** Outer layer: the original top surface pushed out by the fabric thickness. */
  readonly outer: boolean;
  /** Fabric of the sleeves when it differs (varsity leather sleeves). */
  readonly sleeveFabric?: FabricId;
  readonly sleeveColor?: string;
  readonly collar: 'none' | 'rib' | 'shirt';
  readonly cuffs: 'none' | 'rib' | 'rolled' | 'hem';
  readonly hemBand: boolean;
  readonly hood: boolean;
  readonly closure: 'none' | 'zip' | 'buttons' | 'snaps';
  readonly trim?: TrimSpec;
}

export interface SkirtSpec {
  /** Length from the waist, metres. */
  readonly length: number;
  /** Hem radius growth over the length (0 = straight). */
  readonly flare: number;
  /** Number of knife pleats around the skirt (0 = plain). */
  readonly pleats: number;
}

export interface BottomSpec {
  readonly kind: 'bottom';
  readonly fabric: FabricId;
  /** Leg coordinate where the leg ends: 0 hip, 1 knee, 2 ankle. */
  readonly leg: number;
  readonly skirt?: SkirtSpec;
  readonly pockets: 'none' | 'cargo';
  readonly belt?: TrimSpec;
  readonly hem: 'plain' | 'rib' | 'cuffed';
  readonly crease: boolean;
  readonly sideStripe?: string;
}

export interface ShoeSpec {
  readonly kind: 'shoes';
  readonly fabric: FabricId;
  readonly sole: string;
  /** Sole height in metres. */
  readonly soleHeight: number;
  /** Boot shaft up to this leg coordinate (none when undefined). */
  readonly shaft?: number;
}

export type GarmentSpec = TopSpec | BottomSpec | ShoeSpec;

const tee = (fabric: FabricId = 'cotton_jersey'): TopSpec => ({
  kind: 'top',
  fabric,
  sleeve: 0.48,
  outer: false,
  collar: 'rib',
  cuffs: 'hem',
  hemBand: false,
  hood: false,
  closure: 'none',
});

const GARMENTS: Readonly<Record<string, GarmentSpec>> = {
  'top.kinetik.track-tee': tee('cotton_jersey'),
  'top.olastreet.graffiti-tee': tee('cotton_jersey'),
  'top.kinetik.zip-hoodie': {
    kind: 'top',
    fabric: 'fleece',
    sleeve: 1.93,
    outer: true,
    collar: 'none',
    cuffs: 'rib',
    hemBand: true,
    hood: true,
    closure: 'zip',
  },
  'top.ateliernorte.linen-shirt': {
    kind: 'top',
    fabric: 'linen',
    sleeve: 1.55,
    outer: false,
    collar: 'shirt',
    cuffs: 'rolled',
    hemBand: false,
    hood: false,
    closure: 'buttons',
  },
  'top.ateliernorte.wool-sweater': {
    kind: 'top',
    fabric: 'wool_knit',
    sleeve: 1.92,
    outer: true,
    collar: 'rib',
    cuffs: 'rib',
    hemBand: true,
    hood: false,
    closure: 'none',
  },
  'top.olastreet.varsity-jacket': {
    kind: 'top',
    fabric: 'wool_suiting',
    sleeve: 1.93,
    outer: true,
    sleeveFabric: 'leather',
    sleeveColor: '#ece6d6',
    collar: 'rib',
    cuffs: 'rib',
    hemBand: true,
    hood: false,
    closure: 'snaps',
    trim: { fabric: 'wool_knit', color: '#f2efe6' },
  },

  'bottom.kinetik.sprint-shorts': {
    kind: 'bottom',
    fabric: 'synthetic',
    leg: 0.55,
    pockets: 'none',
    hem: 'plain',
    crease: false,
    sideStripe: '#f4f4f0',
  },
  'bottom.ateliernorte.tailored-trousers': {
    kind: 'bottom',
    fabric: 'wool_suiting',
    leg: 1.94,
    pockets: 'none',
    belt: { fabric: 'leather', color: '#2b1d14' },
    hem: 'plain',
    crease: true,
  },
  'bottom.ateliernorte.pleated-skirt': {
    kind: 'bottom',
    fabric: 'wool_suiting',
    leg: 0.2,
    skirt: { length: 0.42, flare: 0.55, pleats: 14 },
    pockets: 'none',
    hem: 'plain',
    crease: false,
  },
  'bottom.olastreet.cargo-pants': {
    kind: 'bottom',
    fabric: 'denim',
    leg: 1.94,
    pockets: 'cargo',
    belt: { fabric: 'synthetic', color: '#1d1d1f' },
    hem: 'cuffed',
    crease: false,
  },

  'shoes.kinetik.pulse-runners': {
    kind: 'shoes',
    fabric: 'synthetic',
    sole: '#f2f2ef',
    soleHeight: 0.028,
  },
  'shoes.stridelab.canvas-lows': {
    kind: 'shoes',
    fabric: 'linen',
    sole: '#efe9dc',
    soleHeight: 0.022,
  },
  'shoes.stridelab.trail-boots': {
    kind: 'shoes',
    fabric: 'leather',
    sole: '#2a2420',
    soleHeight: 0.03,
    shaft: 1.62,
  },
  'shoes.stridelab.neon-kicks': {
    kind: 'shoes',
    fabric: 'synthetic',
    sole: '#ffffff',
    soleHeight: 0.03,
  },
};

/** What the character wears with nothing equipped in a slot. */
export const DEFAULT_GARMENTS = {
  top: { ...tee('cotton_jersey'), sleeve: -1 } as TopSpec,
  bottom: {
    kind: 'bottom',
    fabric: 'denim',
    leg: -1,
    pockets: 'none',
    hem: 'plain',
    crease: false,
  } as BottomSpec,
  shoes: { kind: 'shoes', fabric: 'synthetic', sole: '#ecebe6', soleHeight: 0.024 } as ShoeSpec,
} as const;

/** The build for an item id (undefined for unknown items). */
export function getGarmentSpec(itemId: string): GarmentSpec | undefined {
  return GARMENTS[itemId];
}

/** Catalog ids of every garment build (for tests). */
export function garmentItemIds(): string[] {
  return Object.keys(GARMENTS).sort();
}

export interface WornGarment {
  readonly spec: GarmentSpec;
  readonly color: string;
  readonly pattern?: PatternId;
}
