import { EMPTY_EQUIPMENT, MAP_IDS, catalogEquipment, getWorld } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
// The plaza's NPCs are declared in the scene component, so read its source.
import characters from './Characters.tsx?raw';
// So are the workers of the home.
import workers from './home/delivery/DeliveryWorker.tsx?raw';
import { NPC_OUTFITS, npcEquipment } from './npcOutfits';

describe('NPC outfits (TASK-060)', () => {
  it('dresses only existing NPCs in catalog items of the right slot', () => {
    for (const mapId of MAP_IDS) {
      const world = getWorld(mapId);
      const clerks = [...world.shops, ...world.cafes].map((entry) => entry.npc.name);
      for (const [name, outfit] of Object.entries(NPC_OUTFITS[mapId] ?? {})) {
        if (mapId === 'plaza') expect(characters).toContain(`name: '${name}'`);
        else if (mapId === 'house') expect(workers).toContain(`name: '${name}'`);
        else expect(clerks).toContain(name);
        expect(catalogEquipment(outfit)).toEqual({ ...EMPTY_EQUIPMENT, ...outfit });
      }
    }
  });

  it('returns a stable object and nothing for everyone else', () => {
    expect(npcEquipment('plaza', 'Laura')).toBe(npcEquipment('plaza', 'Laura'));
    expect(npcEquipment('plaza', 'Laura').top).toBe('top.ateliernorte.linen-shirt');
    expect(npcEquipment('plaza', 'Nobody')).toBe(EMPTY_EQUIPMENT);
  });
});
