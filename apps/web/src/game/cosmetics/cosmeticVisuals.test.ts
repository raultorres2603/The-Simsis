import {
  COSMETIC_SLOTS,
  EMPTY_EQUIPMENT,
  SHOP_ITEMS,
  isOnePiece,
  translations,
} from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { getWornAsset } from '../makehuman/wornCatalog';
import {
  auditCosmeticVisuals,
  equippedProceduralVisual,
  equippedVisual,
  getCosmeticVisual,
  getProceduralVisual,
  resolveCosmeticColors,
  visualSlot,
} from './cosmeticVisuals';

const HEX = /^#[0-9a-f]{6}$/i;

describe('cosmetic visuals catalog', () => {
  it('has a visual for every catalog item and none for unknown ids', () => {
    expect(auditCosmeticVisuals()).toEqual({ missing: [], orphaned: [] });
    // 30 items before TASK-062 plus the MakeHuman ones.
    expect(SHOP_ITEMS).toHaveLength(330);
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
      top: 'worn',
      bottom: 'worn',
      shoes: 'worn',
      neck: 'worn',
      ears: 'worn',
      hands: 'worn',
      head: 'worn',
      face: 'worn',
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
    let checked = 0;
    for (const item of SHOP_ITEMS) {
      const visual = getProceduralVisual(item.id);
      if (!visual) continue;
      checked += 1;
      expect(visual.kind, item.id).not.toBe('worn');
      if (visual.kind === 'worn') continue;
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
    expect(checked).toBe(30);
  });

  it('wears only packed files, with a colour exactly where the file takes one', () => {
    for (const item of SHOP_ITEMS) {
      const visual = getCosmeticVisual(item.id)!;
      if (visual.kind === 'hairpiece') {
        expect(getWornAsset(visual.asset ?? '')?.bodies, item.id).toEqual(['male', 'female']);
      }
      if (visual.kind !== 'worn') continue;
      const asset = getWornAsset(visual.asset);
      expect(asset?.bodies, item.id).toEqual(['male', 'female']);
      expect(visual.silhouette, item.id).toMatch(HEX);
      if (visual.color) {
        expect(visual.color, item.id).toMatch(HEX);
        expect(asset?.texture.tint, item.id).toBe(true);
      }
    }
  });

  it('covers top and bottom exactly for the items the shop sells as one piece', () => {
    for (const item of SHOP_ITEMS) {
      const visual = getCosmeticVisual(item.id)!;
      const covers = visual.kind === 'worn' ? visual.covers : undefined;
      expect(Boolean(covers?.includes('bottom')) && item.slot === 'top', item.id).toBe(
        isOnePiece(item.id),
      );
      if (isOnePiece(item.id)) expect(covers, item.id).toContain('top');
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
    ).toMatchObject({ kind: 'worn', slot: 'top' });
  });

  it('falls back to the model’s own meshes without a MakeHuman body', () => {
    const worn = { ...EMPTY_EQUIPMENT, top: 'top.kinetik.track-tee', bag: 'bag.kinetik.gym-sack' };
    expect(equippedProceduralVisual(worn, 'top')).toMatchObject({ kind: 'material' });
    expect(equippedProceduralVisual(worn, 'bag')).toBe(equippedVisual(worn, 'bag'));
    expect(equippedProceduralVisual(worn, 'bottom')).toBeNull();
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

  it('colours the legs with a one-piece, over any trousers worn under it', () => {
    const dress = SHOP_ITEMS.find((item) => isOnePiece(item.id))!;
    const visual = getCosmeticVisual(dress.id);
    const colors = resolveCosmeticColors(
      { hairColor: 1 },
      { ...EMPTY_EQUIPMENT, top: dress.id, bottom: 'bottom.kinetik.sprint-shorts' },
    );
    expect(colors.top).toBe(visual?.kind === 'worn' && visual.silhouette);
    expect(colors.bottom).toBe(colors.top);
    expect(colors.shoes).toBeUndefined();
  });
});
