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
  /** Verlet cloth (skirt hems) on this tier. Off on Low: the skirt is kinematic. */
  readonly verletCloth: boolean;
  /** Constraint iterations per Verlet step. */
  readonly clothIterations: number;
  /** Verlet grid size around and down a skirt. */
  readonly clothColumns: number;
  readonly clothRows: number;
  /** Characters that may run secondary motion at once (the local player counts). */
  readonly maxSimulatedCharacters: number;
  /** Beyond this camera distance (metres) a character's motion freezes at rest. */
  readonly simulationDistance: number;
}

const LOW: WardrobeQuality = Object.freeze({
  fabricMaps: 'albedo',
  physicalFabric: false,
  garmentSegments: 14,
  garmentRingsPerMetre: 14,
  hairCardDensity: 0.4,
  hairCardSegments: 3,
  springHz: 20,
  verletCloth: false,
  clothIterations: 0,
  clothColumns: 16,
  clothRows: 4,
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
  verletCloth: true,
  clothIterations: 3,
  clothColumns: 20,
  clothRows: 5,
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
  verletCloth: true,
  clothIterations: 4,
  clothColumns: 28,
  clothRows: 7,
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
  verletCloth: true,
  clothIterations: 6,
  clothColumns: 36,
  clothRows: 9,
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

export interface MotionBudget {
  readonly springHz: number;
  readonly verletCloth: boolean;
  readonly clothIterations: number;
  readonly maxSimulatedCharacters: number;
  readonly simulationDistance: number;
}

/**
 * The simulation budget after adaptive quality. Each adaptive rung halves the
 * number of simulated characters and trims the distance by 15%, with a floor
 * of the local player; the update rate and cloth switch never exceed the
 * preset. Level 0 returns the preset values unchanged.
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
      verletCloth: preset.verletCloth,
      clothIterations: preset.clothIterations,
      maxSimulatedCharacters: preset.maxSimulatedCharacters,
      simulationDistance: preset.simulationDistance,
    };
  }
  return {
    springHz: Math.min(preset.springHz, level >= 3 ? 30 : preset.springHz),
    verletCloth: preset.verletCloth,
    clothIterations: Math.max(preset.verletCloth ? 2 : 0, preset.clothIterations - level),
    maxSimulatedCharacters: Math.max(1, Math.floor(preset.maxSimulatedCharacters / 2 ** level)),
    simulationDistance: Math.max(6, preset.simulationDistance * 0.85 ** level),
  };
}
