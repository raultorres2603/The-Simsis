import { COSMETIC_SLOTS, EMPTY_EQUIPMENT, SHOP_ITEMS, translations } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import {
  auditCosmeticVisuals,
  equippedVisual,
  getCosmeticVisual,
  resolveCosmeticColors,
  visualSlot,
} from './cosmeticVisuals';

const HEX = /^#[0-9a-f]{6}$/i;

describe('cosmetic visuals catalog', () => {
  it('has a visual for every catalog item and none for unknown ids', () => {
    expect(auditCosmeticVisuals()).toEqual({ missing: [], orphaned: [] });
    expect(SHOP_ITEMS).toHaveLength(30);
  });

  it('matches every visual to its catalog slot', () => {
    for (const item of SHOP_ITEMS) {
      const visual = getCosmeticVisual(item.id);
      expect(visual, item.id).toBeDefined();
      expect(visualSlot(visual!), item.id).toBe(item.slot);
    }
  });

  it('uses the right visual kind per slot', () => {
    const kinds: Record<string, string> = {
      top: 'material',
      bottom: 'material',
      shoes: 'material',
      head: 'accessory',
      face: 'accessory',
      bag: 'accessory',
      hairColor: 'hairColor',
      hairStyle: 'hairpiece',
    };
    for (const slot of COSMETIC_SLOTS) {
      for (const item of SHOP_ITEMS.filter((entry) => entry.slot === slot)) {
        expect(getCosmeticVisual(item.id)?.kind, item.id).toBe(kinds[slot]);
      }
    }
  });

  it('only uses valid colours and bounded part sizes', () => {
    for (const item of SHOP_ITEMS) {
      const visual = getCosmeticVisual(item.id)!;
      if (visual.kind === 'material' || visual.kind === 'hairColor') {
        expect(visual.color, item.id).toMatch(HEX);
      } else {
        expect(visual.parts.length, item.id).toBeGreaterThan(0);
        expect(visual.parts.length, item.id).toBeLessThanOrEqual(4);
        for (const part of visual.parts) {
          if (part.color !== 'hair') expect(part.color, item.id).toMatch(HEX);
          for (const size of part.size) {
            expect(size, item.id).toBeGreaterThan(0);
            expect(size, item.id).toBeLessThan(0.7);
          }
        }
      }
    }
  });

  it('has localized names in both languages for every item', () => {
    for (const item of SHOP_ITEMS) {
      expect(translations.es[item.nameKey], item.id).toBeTruthy();
      expect(translations.en[item.nameKey], item.id).toBeTruthy();
    }
  });

  it('avoids real brand names in ids and names', () => {
    const real = /nike|adidas|puma|reebok|gucci|zara|h&m|levi|supreme|vans|converse|champion/i;
    for (const item of SHOP_ITEMS) {
      expect(item.id).not.toMatch(real);
      expect(translations.en[item.nameKey]).not.toMatch(real);
    }
  });
});

describe('equippedVisual', () => {
  it('returns null for an empty slot, an unknown id and an item worn in the wrong slot', () => {
    expect(equippedVisual(EMPTY_EQUIPMENT, 'top')).toBeNull();
    expect(equippedVisual({ ...EMPTY_EQUIPMENT, top: 'nope' }, 'top')).toBeNull();
    expect(
      equippedVisual({ ...EMPTY_EQUIPMENT, bottom: 'top.kinetik.track-tee' }, 'bottom'),
    ).toBeNull();
  });

  it('returns the visual for a worn item', () => {
    expect(
      equippedVisual({ ...EMPTY_EQUIPMENT, top: 'top.kinetik.track-tee' }, 'top'),
    ).toMatchObject({ kind: 'material', slot: 'top' });
  });
});

describe('resolveCosmeticColors', () => {
  it('falls back to the creator hair colour and leaves clothes to the tint', () => {
    const colors = resolveCosmeticColors({ hairColor: 1 }, EMPTY_EQUIPMENT);
    expect(colors.hair).toMatch(HEX);
    expect(colors.top).toBeUndefined();
  });

  it('uses worn material and dye colours', () => {
    const colors = resolveCosmeticColors(
      { hairColor: 1 },
      {
        ...EMPTY_EQUIPMENT,
        top: 'top.kinetik.track-tee',
        hairColor: 'hairColor.barber.teal',
      },
    );
    expect(colors.top).toBe('#e4572e');
    expect(colors.hair).toBe('#0f9d9a');
  });
});
