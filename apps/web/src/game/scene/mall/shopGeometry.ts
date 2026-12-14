import { SHOP_PLINTH_OFFSET_X, SHOP_PLINTH_Z, type ShopId } from '@the-simsis/game-config';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import {
  PartBuilder,
  hashString,
  seededRandom,
  type MallSlot,
  type SlotGeometries,
} from './geometryKit';

/**
 * Fit-out of one clothing shop: wall shelving with folded stacks, side rails with hanging
 * garments, mannequins and a lighting track. Built around x = 0 (the unit centre), with z in
 * world coordinates, so the scene places each shop with a single group translation.
 */

export type ShopTheme = 'sport' | 'shoes' | 'tailor' | 'street' | 'barber';

export const SHOP_THEMES: Record<ShopId, ShopTheme> = {
  kinetik: 'sport',
  strideLab: 'shoes',
  atelierNorte: 'tailor',
  olaStreet: 'street',
  barber: 'barber',
};

const CLOTH: readonly MallSlot[] = ['cloth1', 'cloth2', 'cloth3', 'cloth4'];

/** Plinth position comes from the world catalog so the colliders and the shapes agree. */
const MANNEQUIN_OFFSET_X = SHOP_PLINTH_OFFSET_X;
const MANNEQUIN_Z = SHOP_PLINTH_Z;

const BACK_Z = -20;

function shelfBay(
  builder: PartBuilder,
  theme: ShopTheme,
  x: number,
  width: number,
  random: () => number,
): void {
  const depth = 0.34;
  const z = BACK_Z + depth / 2;
  const levels = [0.35, 1.0, 1.65, 2.3];
  builder.box('metal', 0.04, 2.7, depth, { x: x - width / 2, y: 1.35, z });
  builder.box('metal', 0.04, 2.7, depth, { x: x + width / 2, y: 1.35, z });
  const detailed = builder.level !== 'low';
  levels.forEach((y, level) => {
    builder.box('wood', width, 0.04, depth, { x, y, z }, 0.008);
    if (theme === 'barber') {
      // Bottles and jars in a row.
      const count = detailed ? 8 : 4;
      for (let index = 0; index < count; index += 1) {
        const bx = x - width / 2 + 0.2 + (index * (width - 0.4)) / Math.max(1, count - 1);
        const tall = 0.14 + random() * 0.1;
        builder.cylinder(
          index % 3 === 0 ? 'glass' : CLOTH[index % 4]!,
          0.035,
          0.04,
          tall,
          {
            x: bx,
            y: y + 0.02 + tall / 2,
            z,
          },
          10,
        );
        builder.cylinder('metal', 0.02, 0.02, 0.03, { x: bx, y: y + 0.035 + tall, z }, 8);
      }
      return;
    }
    if (theme === 'shoes') {
      // Sneakers on little risers: a sole, an upper and a toe cap.
      const pairs = detailed ? 5 : 3;
      for (let index = 0; index < pairs; index += 1) {
        const sx = x - width / 2 + 0.2 + (index * (width - 0.4)) / Math.max(1, pairs - 1);
        const colour = CLOTH[(index + level) % 4]!;
        builder.box('ceramic', 0.13, 0.03, 0.3, { x: sx, y: y + 0.035, z, ry: 0.15 }, 0.012);
        builder.box(colour, 0.12, 0.09, 0.26, { x: sx, y: y + 0.095, z: z + 0.01, ry: 0.15 }, 0.04);
        if (detailed)
          builder.box(
            'dark',
            0.1,
            0.02,
            0.1,
            { x: sx, y: y + 0.145, z: z - 0.06, ry: 0.15 },
            0.008,
          );
      }
      return;
    }
    // Folded stacks: each stack is a few slabs of the same colour.
    const stacks = detailed ? 4 : 2;
    for (let index = 0; index < stacks; index += 1) {
      const sx = x - width / 2 + 0.25 + (index * (width - 0.5)) / Math.max(1, stacks - 1);
      const colour = CLOTH[(index + level * 2) % 4]!;
      const height = 3 + Math.floor(random() * 3);
      for (let fold = 0; fold < height; fold += 1) {
        builder.box(
          colour,
          0.36,
          0.06,
          0.28,
          {
            x: sx + (random() - 0.5) * 0.015,
            y: y + 0.05 + fold * 0.062,
            z,
          },
          0.02,
        );
      }
    }
  });
}

function sideRail(builder: PartBuilder, side: -1 | 1, random: () => number): void {
  // Matches the rack collider: x from 3.6 to 4.8, z from -19.4 to -13.6.
  const x = side * 4.2;
  const minZ = -19.4;
  const maxZ = -13.6;
  const length = maxZ - minZ;
  const midZ = (minZ + maxZ) / 2;
  for (const dz of [minZ + 0.1, midZ, maxZ - 0.1]) {
    builder.box('metal', 0.05, 1.7, 0.05, { x, y: 0.85, z: dz });
    builder.cylinder('metal', 0.2, 0.22, 0.03, { x, y: 0.015, z: dz });
  }
  builder.cylinder('metal', 0.02, 0.02, length, { x, y: 1.6, z: midZ, rx: Math.PI / 2 }, 10);
  builder.cylinder('metal', 0.02, 0.02, length, { x, y: 0.9, z: midZ, rx: Math.PI / 2 }, 10);
  const garments = builder.level === 'low' ? 10 : builder.level === 'medium' ? 18 : 28;
  for (let index = 0; index < garments; index += 1) {
    const z = minZ + 0.25 + (index * (length - 0.5)) / (garments - 1);
    const tall = index % 4 === 3;
    const colour = CLOTH[Math.floor(random() * 4)]!;
    const height = tall ? 1.05 : 0.7;
    builder.box(
      colour,
      0.5,
      height,
      0.045,
      {
        x: x + (index % 2 === 0 ? -0.09 : 0.09),
        y: 1.58 - 0.05 - height / 2,
        z,
        ry: (random() - 0.5) * 0.28 + Math.PI / 2,
      },
      0.018,
    );
    if (builder.level !== 'low') {
      // Hanger hook above each garment.
      builder.cylinder('metal', 0.006, 0.006, 0.1, { x, y: 1.63, z }, 4);
    }
  }
}

function mannequin(
  builder: PartBuilder,
  x: number,
  z: number,
  colour: MallSlot,
  turn: number,
): void {
  builder.cylinder('stone', 0.3, 0.32, 0.08, { x, y: 0.04, z });
  builder.cylinder('metal', 0.02, 0.02, 0.9, { x, y: 0.5, z }, 8);
  // Legs, torso, shoulders, neck and head; the garment is the torso and upper legs.
  for (const side of [-1, 1]) {
    builder.cylinder(
      'ceramic',
      0.06,
      0.045,
      0.82,
      { x: x + side * 0.1, y: 0.58, z, rz: side * 0.04 },
      10,
    );
  }
  builder.cylinder(colour, 0.15, 0.18, 0.42, { x, y: 1.28, z, ry: turn }, 14);
  builder.sphere(colour, 0.19, { x, y: 1.48, z }, [1.1, 0.35, 0.65]);
  builder.cylinder('ceramic', 0.035, 0.045, 0.1, { x, y: 1.62, z }, 8);
  builder.sphere('ceramic', 0.095, { x, y: 1.73, z }, [0.9, 1.15, 1]);
  for (const side of [-1, 1]) {
    builder.cylinder(
      'ceramic',
      0.03,
      0.025,
      0.5,
      { x: x + side * 0.22, y: 1.28, z, rz: side * 0.12 },
      8,
    );
  }
}

function trackLights(builder: PartBuilder): void {
  const y = 4.15;
  builder.box('metal', 9.2, 0.04, 0.06, { y, z: -15.5 });
  builder.box('metal', 9.2, 0.04, 0.06, { y, z: -18.2 });
  const spots = builder.level === 'low' ? 3 : 6;
  for (let index = 0; index < spots; index += 1) {
    const x = -4 + (index * 8) / Math.max(1, spots - 1);
    const z = index % 2 === 0 ? -15.5 : -18.2;
    builder.cylinder('metal', 0.07, 0.09, 0.2, { x, y: y - 0.12, z, rx: 0.5 });
    builder.sphere('light', 0.055, { x, y: y - 0.26, z: z + 0.1 });
  }
}

export function buildShopGeometry(
  id: ShopId,
  detail: DetailLevel,
  clerkSideColour: MallSlot = 'cloth1',
): SlotGeometries {
  const builder = new PartBuilder(detail);
  const random = seededRandom(hashString(id));
  const theme = SHOP_THEMES[id];

  for (const bayX of [-3.2, 0, 3.2]) {
    // The centre bay sits behind the counter, where only the clerk stands.
    shelfBay(builder, theme, bayX, 2.9, random);
  }
  sideRail(builder, -1, random);
  sideRail(builder, 1, random);
  if (theme === 'tailor' || theme === 'street' || theme === 'sport') {
    mannequin(builder, -MANNEQUIN_OFFSET_X, MANNEQUIN_Z, CLOTH[hashString(id) % 4]!, 0.2);
    mannequin(builder, MANNEQUIN_OFFSET_X, MANNEQUIN_Z, clerkSideColour, -0.2);
  } else {
    // Shoe and hair shops show a plinth with a feature display instead.
    for (const side of [-1, 1]) {
      builder.cylinder('stone', 0.3, 0.32, 0.4, {
        x: side * MANNEQUIN_OFFSET_X,
        y: 0.2,
        z: MANNEQUIN_Z,
      });
      builder.sphere(
        theme === 'barber' ? 'ceramic' : CLOTH[1]!,
        0.16,
        {
          x: side * MANNEQUIN_OFFSET_X,
          y: 0.56,
          z: MANNEQUIN_Z,
        },
        [1, 0.8, 1],
      );
    }
  }
  trackLights(builder);
  return builder.build();
}
