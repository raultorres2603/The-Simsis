import { EMPTY_EQUIPMENT, type Equipment, type MapId } from '@the-simsis/game-config';

const CREW: Partial<Equipment> = {
  top: 'top.olastreet.denim-dungarees',
  shoes: 'shoes.stridelab.trail-boots',
};

/**
 * TASK-060: fixed NPC outfits from the existing shop catalog. Config only: NPCs own nothing and
 * no price or ownership rule is involved. Keyed by map because two maps have an NPC named Marta.
 */
const OUTFITS: Readonly<Partial<Record<MapId, Readonly<Record<string, Partial<Equipment>>>>>> = {
  plaza: {
    Laura: {
      top: 'top.ateliernorte.linen-shirt',
      bottom: 'bottom.ateliernorte.pleated-skirt',
      shoes: 'shoes.stridelab.canvas-lows',
    },
    Carlos: {
      top: 'top.olastreet.varsity-jacket',
      bottom: 'bottom.olastreet.cargo-pants',
      shoes: 'shoes.stridelab.trail-boots',
    },
    Marta: {
      top: 'top.ateliernorte.wool-sweater',
      bottom: 'bottom.ateliernorte.tailored-trousers',
      face: 'face.stridelab.round-specs',
      bag: 'bag.ateliernorte.leather-satchel',
    },
    Sofía: {
      top: 'top.olastreet.graffiti-tee',
      head: 'head.olastreet.bucket-hat',
      bag: 'bag.olastreet.mini-backpack',
    },
    Diego: {
      top: 'top.kinetik.zip-hoodie',
      bottom: 'bottom.kinetik.sprint-shorts',
      shoes: 'shoes.kinetik.pulse-runners',
      head: 'head.kinetik.sport-cap',
    },
  },
  // The workers who bring what is bought for the home (TASK-082).
  house: {
    Toni: { ...CREW, head: 'head.kinetik.sport-cap' },
    Merche: CREW,
    Óscar: { ...CREW, head: 'head.kinetik.sport-cap' },
  },
  mall: {
    Vera: {
      top: 'top.kinetik.zip-hoodie',
      bottom: 'bottom.kinetik.sprint-shorts',
      shoes: 'shoes.kinetik.pulse-runners',
    },
    Nico: {
      shoes: 'shoes.stridelab.neon-kicks',
      head: 'head.stridelab.knit-beanie',
      bag: 'bag.stridelab.crossbody',
    },
    Iris: {
      top: 'top.ateliernorte.linen-shirt',
      bottom: 'bottom.ateliernorte.tailored-trousers',
      head: 'head.ateliernorte.felt-hat',
    },
    Bruno: {
      top: 'top.olastreet.varsity-jacket',
      bottom: 'bottom.olastreet.cargo-pants',
      face: 'face.olastreet.mirror-shades',
    },
    Lola: {
      hairStyle: 'hairStyle.barber.bun',
    },
  },
};

export const NPC_OUTFITS = OUTFITS;

const cache = new Map<string, Readonly<Equipment>>();

/** The same object on every call, so a wardrobe is not rebuilt on re-render. */
export function npcEquipment(mapId: MapId, name: string): Readonly<Equipment> {
  const outfit = OUTFITS[mapId]?.[name];
  if (!outfit) return EMPTY_EQUIPMENT;
  const key = `${mapId}:${name}`;
  let equipment = cache.get(key);
  if (!equipment) {
    equipment = Object.freeze({ ...EMPTY_EQUIPMENT, ...outfit });
    cache.set(key, equipment);
  }
  return equipment;
}
