import type { BodySex } from './wornCatalog';

/** Hair mesh per creator hairstyle (the order of `HAIR_STYLE_LABELS`) and body. */
export const HAIR_STYLE_ASSETS: readonly Readonly<Record<BodySex, string>>[] = [
  both('hair-sys-short01'),
  { male: 'hair-sys-short04', female: 'hair-sys-bob01' },
  both('hair-sys-ponytail01'),
  both('hair-2177'),
  both('hair-sys-long01'),
  both('hair-sys-bob02'),
  both('hair-sys-afro01'),
  both('hair-sys-braid01'),
  both('hair-575'),
  both('hair-3369'),
];

/** Beard mesh per creator facial hair option (the order of `FACIAL_HAIR_LABELS`). */
export const FACIAL_HAIR_ASSETS: readonly (string | null)[] = [
  null,
  'beard-1769',
  'beard-187',
  'beard-188',
  'beard-2356',
  'beard-2614',
  'beard-3659',
  'beard-2872',
  'beard-877',
  'beard-2611',
  'beard-2615',
];

function both(asset: string): Readonly<Record<BodySex, string>> {
  return { male: asset, female: asset };
}
