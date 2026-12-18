import type { CosmeticSlot, Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { equippedVisual, resolveCosmeticColors } from '../cosmetics/cosmeticVisuals';
import { bodySex, getWornAsset, type BodySex } from './wornCatalog';
import { FACIAL_HAIR_ASSETS, HAIR_STYLE_ASSETS } from './styleAssets';

export type BodyPart = 'top' | 'bottom' | 'shoes';
export type WornLookSlot = Exclude<CosmeticSlot, 'hairColor'> | 'beard';

/** One fitted MakeHuman item on a character. */
export interface WornLook {
  readonly slot: WornLookSlot;
  readonly asset: string;
  /** Palette colour for a tintable texture. */
  readonly color?: string;
  /** Default garments and worn slots this item replaces (a dress covers top and bottom). */
  readonly covers: readonly BodyPart[];
}

const GARMENTS: ReadonlySet<string> = new Set(['top', 'bottom', 'shoes']);

/** Slots that can show a MakeHuman item, in the order they are dressed. */
const WORN_SLOTS = [
  'top',
  'bottom',
  'shoes',
  'neck',
  'ears',
  'hands',
  'head',
  'face',
  'bag',
] as const satisfies readonly CosmeticSlot[];

/**
 * Everything MakeHuman the character wears. A one-piece in the `top` slot hides
 * whatever is equipped under it, so that item is not loaded either.
 */
export function resolveWornLooks(appearance: AvatarAppearance, equipment: Equipment): WornLook[] {
  const sex = bodySex(appearance.characterModel);
  const looks: WornLook[] = [];
  const covered = new Set<string>();
  for (const slot of WORN_SLOTS) {
    const visual = equippedVisual(equipment, slot);
    if (visual?.kind !== 'worn' || covered.has(slot) || !fits(visual.asset, sex)) continue;
    const covers = visual.covers ?? (GARMENTS.has(slot) ? [slot as BodyPart] : []);
    for (const part of covers) covered.add(part);
    looks.push({ slot, asset: visual.asset, color: visual.color, covers });
  }

  const color = resolveCosmeticColors(appearance, equipment).hair;
  const barber = equippedVisual(equipment, 'hairStyle');
  const hair =
    (barber?.kind === 'hairpiece' ? barber.asset : undefined) ??
    (HAIR_STYLE_ASSETS[appearance.hairStyle] ?? HAIR_STYLE_ASSETS[1])?.[sex];
  if (hair && fits(hair, sex)) looks.push({ slot: 'hairStyle', asset: hair, color, covers: [] });
  const beard = FACIAL_HAIR_ASSETS[appearance.facialHair ?? 0];
  if (beard && fits(beard, sex)) looks.push({ slot: 'beard', asset: beard, color, covers: [] });
  return looks;
}

function fits(asset: string, sex: BodySex): boolean {
  return getWornAsset(asset)?.bodies.includes(sex) ?? false;
}
