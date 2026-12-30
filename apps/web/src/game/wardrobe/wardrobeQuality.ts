import type { ClothDetail } from '../cloth/wornCloth';
import type { GraphicsSetting } from '../settings/GraphicsConfig';

/**
 * TASK-059 per-tier budgets for garments, hair cards and secondary motion.
 *
 * The preset is the ceiling: adaptive quality may only lower the simulation
 * budget (`effectiveMotionBudget`), never raise it, and it never changes
 * garment geometry or textures (like the other material consumers).
 */
export interface WardrobeQuality {
  /** Fabric maps used: albedo only, plus normal, plus normal and roughness. */
  readonly fabricMaps: 'albedo' | 'normal' | 'full';
  /** Fabric sheen and leather clearcoat (MeshPhysicalMaterial). */
  readonly physicalFabric: boolean;
  /** Ring segments around a garment tube (torso and limbs). */
  readonly garmentSegments: number;
  /** Rings per metre along a garment tube. */
  readonly garmentRingsPerMetre: number;
  /** Fraction of the full hair-card set that is built (1 = every card). */
  readonly hairCardDensity: number;
  /** Segments along one hair card. */
  readonly hairCardSegments: number;
  /** Spring-bone update rate in Hz; 0 freezes springs at rest. */
  readonly springHz: number;
  /** Garments that move as cloth (TASK-096); null leaves them on the bones. */
  readonly cloth: ClothDetail | null;
  /** The same for the characters of others, who are seen from farther away. */
  readonly clothOfOthers: ClothDetail | null;
  /** Characters whose clothes may be simulated at once (the local player counts). */
  readonly maxClothCharacters: number;
  /** Characters that may run secondary motion at once (the local player counts). */
  readonly maxSimulatedCharacters: number;
  /** Beyond this camera distance (metres) a character's motion freezes at rest. */
  readonly simulationDistance: number;
}

/** Columns and rows of the particles by kind of part. */
const SMALL_SIZES = {
  ends: [5, 9],
  legLeft: [8, 5],
  legRight: [8, 5],
  sleeveLeft: [7, 4],
  sleeveRight: [7, 4],
} as const;
const MEDIUM_CLOTH: ClothDetail = {
  sizes: { ...SMALL_SIZES, skirt: [16, 8], coat: [16, 8], hem: [14, 4] },
  stepSeconds: 1 / 60,
};
const HIGH_CLOTH: ClothDetail = {
  sizes: { ...SMALL_SIZES, skirt: [20, 10], coat: [20, 10], hem: [18, 5] },
  stepSeconds: 1 / 60,
};
const ULTRA_CLOTH: ClothDetail = {
  sizes: { ...SMALL_SIZES, skirt: [24, 12], coat: [24, 12], hem: [22, 6] },
  stepSeconds: 1 / 60,
};

const LOW: WardrobeQuality = Object.freeze({
  fabricMaps: 'albedo',
  physicalFabric: false,
  garmentSegments: 14,
  garmentRingsPerMetre: 14,
  hairCardDensity: 0.4,
  hairCardSegments: 3,
  springHz: 20,
  cloth: null,
  clothOfOthers: null,
  maxClothCharacters: 0,
  maxSimulatedCharacters: 1,
  simulationDistance: 8,
});

const MEDIUM: WardrobeQuality = Object.freeze({
  fabricMaps: 'normal',
  physicalFabric: false,
  garmentSegments: 18,
  garmentRingsPerMetre: 20,
  hairCardDensity: 0.65,
  hairCardSegments: 4,
  springHz: 30,
  cloth: MEDIUM_CLOTH,
  clothOfOthers: null,
  maxClothCharacters: 1,
  maxSimulatedCharacters: 4,
  simulationDistance: 12,
});

const HIGH: WardrobeQuality = Object.freeze({
  fabricMaps: 'full',
  physicalFabric: true,
  garmentSegments: 24,
  garmentRingsPerMetre: 28,
  hairCardDensity: 1,
  hairCardSegments: 5,
  springHz: 60,
  cloth: HIGH_CLOTH,
  clothOfOthers: MEDIUM_CLOTH,
  maxClothCharacters: 4,
  maxSimulatedCharacters: 8,
  simulationDistance: 16,
});

const ULTRA: WardrobeQuality = Object.freeze({
  fabricMaps: 'full',
  physicalFabric: true,
  garmentSegments: 32,
  garmentRingsPerMetre: 36,
  hairCardDensity: 1.35,
  hairCardSegments: 6,
  springHz: 60,
  cloth: ULTRA_CLOTH,
  clothOfOthers: MEDIUM_CLOTH,
  maxClothCharacters: 8,
  maxSimulatedCharacters: 14,
  simulationDistance: 22,
});

const QUALITY: Record<GraphicsSetting, WardrobeQuality> = {
  low: LOW,
  medium: MEDIUM,
  high: HIGH,
  ultra: ULTRA,
};

export function getWardrobeQuality(setting: GraphicsSetting): WardrobeQuality {
  return QUALITY[setting];
}

/** How finely the clothes of the own character or of another one move; null on their bones. */
export function clothDetailOf(quality: WardrobeQuality, isLocal: boolean): ClothDetail | null {
  return isLocal ? quality.cloth : quality.clothOfOthers;
}

export interface MotionBudget {
  readonly springHz: number;
  readonly maxClothCharacters: number;
  readonly maxSimulatedCharacters: number;
  readonly simulationDistance: number;
}

/**
 * The simulation budget after adaptive quality. Each adaptive rung halves the
 * number of simulated characters and trims the distance by 15%, with a floor
 * of the local player; the update rate never exceeds the preset. Level 0 returns the preset values unchanged.
 */
export function effectiveMotionBudget(
  setting: GraphicsSetting,
  adaptiveLevel: number,
): MotionBudget {
  const preset = QUALITY[setting];
  const level = Math.max(0, Math.floor(adaptiveLevel));
  if (level === 0) {
    return {
      springHz: preset.springHz,
      maxClothCharacters: preset.maxClothCharacters,
      maxSimulatedCharacters: preset.maxSimulatedCharacters,
      simulationDistance: preset.simulationDistance,
    };
  }
  return {
    springHz: Math.min(preset.springHz, level >= 3 ? 30 : preset.springHz),
    maxClothCharacters: Math.ceil(preset.maxClothCharacters / 2 ** level),
    maxSimulatedCharacters: Math.max(1, Math.floor(preset.maxSimulatedCharacters / 2 ** level)),
    simulationDistance: Math.max(6, preset.simulationDistance * 0.85 ** level),
  };
}
