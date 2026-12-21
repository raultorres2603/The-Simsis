import type { ShopId } from '@the-simsis/game-config';

/**
 * Identity of each ground-floor shop (TASK-069): one colour story and one floor treatment, carried
 * by tinted copies of a few mall material slots (see `shopMaterials.ts`) and by the shop's own
 * fit-out geometry. The floor plan lives in `@the-simsis/game-config` (`shopLayouts.ts`) because
 * the colliders depend on it. Brand names are invented; nothing here is translated copy.
 */

export type ShopTheme = 'sport' | 'shoes' | 'tailor' | 'street' | 'barber';

/** How the unit floor is dressed over the shared oak planks. */
export type ShopFloor = 'oak' | 'rubber' | 'resin' | 'concrete' | 'chequer';

export interface ShopPalette {
  readonly theme: ShopTheme;
  readonly floor: ShopFloor;
  /** Base colour of the floor overlay (unused for `oak`). */
  readonly floorColour: string;
  /** Paint on the back wall of the unit. */
  readonly wall: string;
  /** Counter body, wainscot and trim. */
  readonly trim: string;
  /** Shelf frames and rail posts. */
  readonly frame: string;
  /** Lit accent: door-frame tubes, header line, sign band. */
  readonly accent: string;
  /** Upholstery of benches, chairs and curtains. */
  readonly fabric: string;
  /** Folded stock and hanging garments (also the floor stripes, first colour). */
  readonly cloth: readonly [string, string, string, string];
  /** Background of the name sign over the entrance. */
  readonly signBackground: string;
}

export const SHOP_PALETTES: Record<ShopId, ShopPalette> = {
  // Training studio: graphite, signal orange, rubber floor with lane stripes.
  kinetik: {
    theme: 'sport',
    floor: 'rubber',
    floorColour: '#2a2d33',
    wall: '#343942',
    trim: '#ff6a2b',
    frame: '#202327',
    accent: '#ff6a2b',
    fabric: '#3a3f47',
    cloth: ['#ff6a2b', '#f2f2ee', '#4a505a', '#c8e04a'],
    signBackground: '#14171b',
  },
  // Sneaker bar: bright white resin floor, electric blue, backlit shoe wall.
  strideLab: {
    theme: 'shoes',
    floor: 'resin',
    floorColour: '#e2e9ef',
    wall: '#eaf1f6',
    trim: '#f6f8fa',
    frame: '#aab6c0',
    accent: '#1f9bd6',
    fabric: '#2c5d7c',
    cloth: ['#1f9bd6', '#f4f6f8', '#f2c14e', '#e4572e'],
    signBackground: '#0f2433',
  },
  // Tailor: sage walls, walnut trim, bronze light and the warm oak floor left as it was.
  atelierNorte: {
    theme: 'tailor',
    floor: 'oak',
    floorColour: '#a98660',
    wall: '#56685a',
    trim: '#3b2a20',
    frame: '#40362b',
    accent: '#c9964a',
    fabric: '#7a2e3f',
    cloth: ['#e8dcc4', '#7a2e3f', '#2f3e55', '#a68a64'],
    signBackground: '#1f1a14',
  },
  // Streetwear: concrete, deep violet walls, hot pink and violet neon.
  olaStreet: {
    theme: 'street',
    floor: 'concrete',
    floorColour: '#76787d',
    wall: '#46315f',
    trim: '#1c1c22',
    frame: '#1c1c22',
    accent: '#b36bff',
    fabric: '#ff4fa3',
    cloth: ['#ff4fa3', '#b36bff', '#f1e04a', '#36d1c4'],
    signBackground: '#17121f',
  },
  // Barber: black and white chequer floor, teal walls, cream desk, red leather.
  barber: {
    theme: 'barber',
    floor: 'chequer',
    floorColour: '#f1efe9',
    wall: '#1f6f6a',
    trim: '#f2eee6',
    frame: '#d8d2c4',
    accent: '#3fd0bf',
    fabric: '#c8403b',
    cloth: ['#c8403b', '#f2eee6', '#1f4e79', '#2a9d8f'],
    signBackground: '#10201f',
  },
};
