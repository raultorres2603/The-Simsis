import type { CosmeticSlot, Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { equippedVisual, resolveCosmeticColors } from '../cosmetics/cosmeticVisuals';
import { PYJAMA, bodySex, getWornAsset, type BodySex } from './wornCatalog';
import { FACIAL_HAIR_ASSETS, HAIR_STYLE_ASSETS } from './styleAssets';

export type BodyPart = 'top' | 'bottom' | 'shoes';
export type WornLookSlot = Exclude<CosmeticSlot, 'hairColor'> | 'beard';

/** One fitted MakeHuman item on a character. */
export interface WornLook {
  readonly slot: WornLookSlot;
  readonly asset: string;
  /** Palette colour for a tintable texture. */
  readonly color?: string;
  /** A texture instead of the one of the asset. */
  readonly texture?: string;
  readonly isPyjama?: boolean;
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

/** The pyjama of somebody who is going to bed or up from it (TASK-098). */
export const PYJAMA_LOOKS: readonly WornLook[] = PYJAMA.map(({ part, asset, texture }) => ({
  slot: part,
  asset,
  texture,
  isPyjama: true,
  covers: [part],
}));

/** What somebody has off of their own clothes, and on of the pyjama. */
export interface Undress {
  readonly bare: ReadonlySet<BodyPart>;
  readonly pyjama: ReadonlySet<BodyPart> | null;
}

const NOTHING: ReadonlySet<BodyPart> = new Set();
export const DRESSED: Undress = { bare: NOTHING, pyjama: null };

/** Slots that have no part of their own and come off with the top. */
const WITH_TOP: ReadonlySet<WornLookSlot> = new Set(['neck', 'head', 'face', 'bag']);

/**
 * Whether an item is off. A one-piece comes off with the top, and stays on without its trousers.
 */
export function isOff({ slot, covers, isPyjama }: WornLook, { bare, pyjama }: Undress): boolean {
  if (isPyjama) return !covers.some((part) => pyjama?.has(part));
  if (WITH_TOP.has(slot) || covers.includes('top')) return bare.has('top');
  return covers.some((part) => bare.has(part));
}

/**
 * The parts of the body with nothing over them, not even the default garment, when those of `undress`
 * are taken off (TASK-094). What has not loaded covers nothing. The clothes and the veil both go by
 * it, so they agree.
 */
export function bareParts(
  looks: readonly WornLook[],
  undress: Undress,
  isLoaded: (look: WornLook) => boolean,
): ReadonlySet<BodyPart> {
  const parts = new Set(undress.bare);
  for (const look of looks) {
    // A pyjama that is not on uncovers nothing.
    if (!look.isPyjama && isOff(look, undress)) for (const part of look.covers) parts.add(part);
  }
  for (const look of looks) {
    if (!isOff(look, undress) && isLoaded(look)) for (const part of look.covers) parts.delete(part);
  }
  return parts;
}
