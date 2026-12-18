import {
  COSMETIC_SLOTS,
  EMPTY_EQUIPMENT,
  getShopItem,
  type CosmeticSlot,
  type Equipment,
} from '@the-simsis/game-config';

/**
 * Normalisers for ownership and equipment read from the account. The database
 * is the authority, but this build only renders catalog items it knows, so ids
 * that are unknown, in the wrong slot, or not owned are dropped instead of
 * reaching the renderer.
 */

/** Unique, known catalog ids in catalog order of first appearance. */
export function sanitizeOwnedItems(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string' || seen.has(entry) || !getShopItem(entry)) continue;
    seen.add(entry);
    items.push(entry);
  }
  return items;
}

/** Keeps only worn items that are in the catalog, fit their slot, and are owned. */
export function sanitizeEquipment(value: unknown, owned: readonly string[]): Equipment {
  const equipment: Equipment = { ...EMPTY_EQUIPMENT };
  if (typeof value !== 'object' || value === null) return equipment;
  const ownedSet = new Set(owned);
  const record = value as Record<string, unknown>;
  for (const slot of COSMETIC_SLOTS) {
    const id = record[slot];
    if (typeof id !== 'string' || !ownedSet.has(id)) continue;
    if (getShopItem(id)?.slot !== slot) continue;
    equipment[slot] = id;
  }
  return equipment;
}

/** Row shape of `character_equipment` as PostgREST returns it. */
export interface EquipmentRow {
  top?: unknown;
  bottom?: unknown;
  shoes?: unknown;
  head?: unknown;
  face?: unknown;
  bag?: unknown;
  neck?: unknown;
  ears?: unknown;
  hands?: unknown;
  hair_color?: unknown;
  hair_style?: unknown;
}

export function equipmentFromRow(
  row: EquipmentRow | null | undefined,
): Record<CosmeticSlot, unknown> {
  return {
    top: row?.top ?? null,
    bottom: row?.bottom ?? null,
    shoes: row?.shoes ?? null,
    head: row?.head ?? null,
    face: row?.face ?? null,
    bag: row?.bag ?? null,
    neck: row?.neck ?? null,
    ears: row?.ears ?? null,
    hands: row?.hands ?? null,
    hairColor: row?.hair_color ?? null,
    hairStyle: row?.hair_style ?? null,
  };
}
