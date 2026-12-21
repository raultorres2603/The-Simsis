import {
  SHOP_LAYOUTS,
  type ShopFacing,
  type ShopId,
  type ShopPiece,
  type ShopShelfBay,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import {
  PartBuilder,
  hashString,
  seededRandom,
  type MallSlot,
  type SlotGeometries,
} from './geometryKit';
import { SHOP_PALETTES, type ShopTheme } from './shopPalette';

/**
 * Fit-out of one ground-floor shop (TASK-069). The pieces and their footprints come from the shared
 * floor plan (`SHOP_LAYOUTS` in game-config, which also feeds the colliders), so what is drawn is
 * what blocks you. Each piece is modelled around its own origin facing +z and placed with
 * `PartBuilder.group`. Everything is built around x = 0 (the unit centre), with z in world
 * coordinates, so the scene places each shop with a single group translation. Colours come from
 * the shop's tinted material slots (`shopMaterials.ts`), not from this file.
 */

const CLOTH: readonly MallSlot[] = ['cloth1', 'cloth2', 'cloth3', 'cloth4'];

const BACK_Z = -20;
const UNIT_WIDTH = 9.7;

const FACING_ANGLE: Record<ShopFacing, number> = {
  s: 0,
  n: Math.PI,
  e: Math.PI / 2,
  w: -Math.PI / 2,
};

/** One piece in its own frame: `across` and `depth` are half extents, the front is +z. */
interface Piece {
  readonly b: PartBuilder;
  readonly theme: ShopTheme;
  readonly across: number;
  readonly depth: number;
  readonly random: () => number;
  /** Position among the shop's pieces of this kind, used to vary colours. */
  readonly index: number;
  readonly seed: number;
}

function sneaker(b: PartBuilder, x: number, y: number, z: number, ry: number, colour: MallSlot) {
  b.box('ceramic', 0.1, 0.03, 0.28, { x, y: y + 0.015, z, ry }, 0.012);
  b.box(colour, 0.09, 0.085, 0.21, { x, y: y + 0.07, z, ry }, 0.035);
  if (b.level !== 'low') {
    // Heel tab and tongue.
    b.box('dark', 0.07, 0.05, 0.05, { x, y: y + 0.075, z, ry }, 0.015);
  }
}

function shelfBay(b: PartBuilder, theme: ShopTheme, bay: ShopShelfBay, random: () => number): void {
  const { x, width } = bay;
  const depth = 0.34;
  const z = BACK_Z + depth / 2;
  const levels = [0.35, 1.0, 1.65, 2.3];
  const detailed = b.level !== 'low';
  b.box('metal', 0.04, 2.7, depth, { x: x - width / 2, y: 1.35, z });
  b.box('metal', 0.04, 2.7, depth, { x: x + width / 2, y: 1.35, z });
  levels.forEach((y, level) => {
    b.box('wood', width, 0.04, depth, { x, y, z }, 0.008);
    if (theme === 'shoes' && detailed) {
      // Backlit shelf edge: a thin lit line under every board.
      b.box('neon', width - 0.1, 0.02, 0.02, { x, y: y - 0.03, z: z + depth / 2 - 0.02 });
    }
    if (theme === 'barber') {
      // Bottles and jars in a row.
      const count = detailed ? 8 : 4;
      for (let index = 0; index < count; index += 1) {
        const bx = x - width / 2 + 0.2 + (index * (width - 0.4)) / Math.max(1, count - 1);
        const tall = 0.14 + random() * 0.1;
        b.cylinder(
          index % 3 === 0 ? 'glass' : CLOTH[index % 4]!,
          0.035,
          0.04,
          tall,
          { x: bx, y: y + 0.02 + tall / 2, z },
          10,
        );
        b.cylinder('metal', 0.02, 0.02, 0.03, { x: bx, y: y + 0.035 + tall, z }, 8);
      }
      return;
    }
    if (theme === 'shoes') {
      const pairs = detailed ? Math.max(2, Math.round(width / 0.5)) : 2;
      for (let index = 0; index < pairs; index += 1) {
        const sx = x - width / 2 + 0.25 + (index * (width - 0.5)) / Math.max(1, pairs - 1);
        sneaker(b, sx, y + 0.02, z + 0.02, Math.PI / 2 - 0.15, CLOTH[(index + level) % 4]!);
      }
      return;
    }
    // Folded stacks: each stack is a few slabs of the same colour.
    const stacks = detailed ? Math.max(2, Math.round(width / 0.7)) : 2;
    for (let index = 0; index < stacks; index += 1) {
      const sx = x - width / 2 + 0.25 + (index * (width - 0.5)) / Math.max(1, stacks - 1);
      const colour = CLOTH[(index + level * 2) % 4]!;
      const height = 3 + Math.floor(random() * 3);
      for (let fold = 0; fold < height; fold += 1) {
        b.box(
          colour,
          0.36,
          0.06,
          0.28,
          { x: sx + (random() - 0.5) * 0.015, y: y + 0.05 + fold * 0.062, z },
          0.02,
        );
      }
    }
  });
}

/** A mirror: a glossy pale panel. Chrome and glass both read as a black hole from above. */
function mirror(b: PartBuilder, width: number, height: number, x: number, y: number, z: number) {
  b.box('ceramic', width, height, 0.03, { x, y, z: z + 0.02 });
}

/** The painted back wall with its wainscot and the theme's own decoration. */
function backWall(b: PartBuilder, theme: ShopTheme, random: () => number): void {
  b.box('plaster', UNIT_WIDTH, 4.4, 0.03, { y: 2.2, z: BACK_Z + 0.015 });
  b.box('taupe', UNIT_WIDTH, 0.9, 0.05, { y: 0.45, z: BACK_Z + 0.04 });
  b.box('brass', UNIT_WIDTH, 0.025, 0.07, { y: 0.91, z: BACK_Z + 0.045 });
  const wallZ = BACK_Z + 0.05;
  switch (theme) {
    case 'sport':
      b.box('taupe', UNIT_WIDTH, 0.12, 0.04, { y: 2.85, z: wallZ });
      b.box('neon', UNIT_WIDTH - 0.3, 0.05, 0.03, { y: 3.4, z: wallZ });
      break;
    case 'shoes':
      b.box('neon', UNIT_WIDTH - 0.3, 0.05, 0.03, { y: 3.4, z: wallZ });
      b.box('neon', UNIT_WIDTH - 0.3, 0.05, 0.03, { y: 3.05, z: wallZ });
      break;
    case 'tailor': {
      // Brass-framed mirror behind the clerk and two pictures over the shelving.
      b.box('brass', 1.8, 2.4, 0.04, { y: 1.9, z: wallZ });
      mirror(b, 1.64, 2.24, 0, 1.9, wallZ);
      for (const side of [-1, 1]) {
        b.box('brass', 1.1, 0.74, 0.04, { x: side * 3.2, y: 3.5, z: wallZ });
        b.box(CLOTH[side < 0 ? 1 : 3]!, 0.98, 0.62, 0.05, { x: side * 3.2, y: 3.5, z: wallZ });
      }
      break;
    }
    case 'street': {
      // Hot pink lightning bolt and a row of skate decks.
      const points: [number, number][] = [
        [0.35, 3.75],
        [-0.25, 3.15],
        [0.25, 2.9],
        [-0.35, 2.25],
      ];
      for (let index = 0; index < points.length - 1; index += 1) {
        const [x0, y0] = points[index]!;
        const [x1, y1] = points[index + 1]!;
        const length = Math.hypot(x1 - x0, y1 - y0);
        b.box('neonPink', 0.06, length, 0.03, {
          x: (x0 + x1) / 2,
          y: (y0 + y1) / 2,
          z: wallZ,
          rz: Math.atan2(-(x1 - x0), y1 - y0),
        });
      }
      const decks = b.level === 'low' ? 4 : 8;
      for (let index = 0; index < decks; index += 1) {
        const x = -4.2 + (index * 8.4) / Math.max(1, decks - 1);
        if (Math.abs(x) < 1) continue;
        b.box(CLOTH[index % 4]!, 0.2, 0.8, 0.03, { x, y: 3.3 - random() * 0.1, z: wallZ }, 0.09);
      }
      break;
    }
    case 'barber':
      // A framed mirror and a lit bar over each cutting station.
      for (const side of [-1, 1]) {
        b.box('brass', 1.3, 1.8, 0.04, { x: side * 3.2, y: 1.95, z: wallZ });
        mirror(b, 1.14, 1.64, side * 3.2, 1.95, wallZ);
        b.box('light', 1.0, 0.06, 0.08, { x: side * 3.2, y: 3.0, z: wallZ + 0.04 });
      }
      b.box('neon', UNIT_WIDTH - 0.3, 0.05, 0.03, { y: 3.4, z: wallZ });
      break;
  }
}

/** Header line and door-frame tubes in the shop's accent colour, seen from the concourse. */
function storefront(b: PartBuilder): void {
  b.box('neon', 8.8, 0.05, 0.06, { y: 3.02, z: -12.2 });
  for (const side of [-1, 1]) b.box('neon', 0.05, 3.0, 0.04, { x: side * 3.2, y: 1.55, z: -12.1 });
}

/** The unit floor: stripes, runner, colour blocks or the black squares of a chequer. */
function floorDecor(b: PartBuilder, id: ShopId): void {
  const palette = SHOP_PALETTES[id];
  const y = 0.02;
  switch (palette.floor) {
    case 'rubber':
      // Track lines along both walls and a start line across the doorway.
      for (const side of [-1, 1]) b.floorPlane('cloth1', 0.1, 7.2, { x: side * 4.65, y, z: -16 });
      b.floorPlane('cloth1', 9.3, 0.1, { y, z: -13.1 });
      b.floorPlane('cloth2', 9.3, 0.04, { y, z: -13.28 });
      break;
    case 'resin':
      // A blue runway from the door to the sneaker bar, edged in white.
      b.floorPlane('cloth1', 1, 2.9, { y, z: -13.5 });
      for (const side of [-1, 1])
        b.floorPlane('cloth2', 0.05, 2.9, { x: side * 0.55, y, z: -13.5 });
      break;
    case 'concrete': {
      // Painted colour blocks, like a court that kept its old markings.
      const blocks: [number, number, number, number, MallSlot][] = [
        [-3.1, -13.7, 1.5, 1.2, 'cloth1'],
        [0.4, -14, 1, 1.4, 'cloth4'],
        [3.2, -13.3, 1.3, 0.9, 'cloth3'],
        [-3.9, -16.9, 0.9, 1.6, 'cloth2'],
        [-0.2, -18.9, 2.2, 0.8, 'cloth2'],
      ];
      for (const [x, z, w, d, slot] of blocks) b.floorPlane(slot, w, d, { x, y, z });
      break;
    }
    case 'chequer': {
      const tile = 0.6;
      const columns = Math.round(UNIT_WIDTH / tile);
      const rows = Math.round(8 / tile);
      for (let column = 0; column < columns; column += 1) {
        for (let row = 0; row < rows; row += 1) {
          if ((column + row) % 2 !== 0) continue;
          b.floorPlane('dark', tile, tile, {
            x: -UNIT_WIDTH / 2 + tile * (column + 0.5) + 0.05,
            y,
            z: BACK_Z + 0.2 + tile * (row + 0.5),
          });
        }
      }
      break;
    }
    case 'oak':
      // The warm planks stay; a woven runner marks the entrance.
      b.floorPlane('rug', 4.4, 2.2, { y: 0.014, z: -13.5 });
      break;
  }
}

function counter(p: Piece): void {
  const { b, theme, across: w, depth: d } = p;
  const detailed = b.level !== 'low';
  b.box('taupe', w * 2, 0.8, d * 2, { y: 0.48 }, 0.02);
  b.box('dark', w * 2 - 0.1, 0.08, d * 2 - 0.1, { y: 0.04 });
  b.box('wood', w * 2 + 0.08, 0.06, d * 2 + 0.1, { y: 0.91 }, 0.015);
  b.box('neon', Math.max(0.3, w * 2 - 0.3), 0.035, 0.02, { y: 0.66, z: d + 0.01 });
  // Till, with its screen turned to the clerk.
  const tillX = -Math.min(0.5, w * 0.45);
  b.box('dark', 0.42, 0.26, 0.32, { x: tillX, y: 1.07, z: -0.1 }, 0.02);
  b.box('dark', 0.34, 0.24, 0.03, { x: tillX, y: 1.3, z: -0.16, rx: -0.3 }, 0.01);
  if (!detailed) return;
  const propX = Math.min(0.55, w * 0.5);
  switch (theme) {
    case 'sport':
      for (const dx of [-0.1, 0.1, 0.3]) {
        b.cylinder('cloth3', 0.04, 0.04, 0.22, { x: propX + dx, y: 1.05, z: 0.05 }, 12);
      }
      break;
    case 'shoes':
      b.box('ceramic', 0.34, 0.08, 0.22, { x: propX, y: 0.98, z: 0.05 }, 0.02);
      sneaker(b, propX, 1.02, 0.05, 0.4, 'cloth1');
      break;
    case 'tailor':
      b.cylinder('cloth1', 0.07, 0.07, 0.07, { x: propX, y: 0.98, z: 0.1 }, 16);
      b.box('metal', 0.3, 0.015, 0.05, { x: propX - 0.3, y: 0.95, z: 0.12, ry: 0.5 });
      break;
    case 'street':
      b.box('dark', 0.5, 0.24, 0.18, { x: propX, y: 1.06, z: 0.05 }, 0.03);
      for (const dx of [-0.14, 0.14]) {
        b.cylinder(
          'metal',
          0.07,
          0.07,
          0.03,
          { x: propX + dx, y: 1.06, z: 0.15, rx: Math.PI / 2 },
          14,
        );
      }
      b.cylinder('metal', 0.006, 0.006, 0.3, { x: propX + 0.2, y: 1.3, z: 0.0 }, 5);
      break;
    case 'barber':
      b.cylinder('glass', 0.06, 0.06, 0.18, { x: propX, y: 1.04, z: 0.05 }, 12);
      b.box('ceramic', 0.2, 0.012, 0.06, { x: propX + 0.2, y: 0.95, z: 0.1, ry: 0.4 });
      break;
  }
}

function rail(p: Piece): void {
  const { b, random, depth } = p;
  const length = depth * 2;
  for (const dz of [-depth + 0.1, 0, depth - 0.1]) {
    b.box('metal', 0.05, 1.7, 0.05, { y: 0.85, z: dz });
    b.cylinder('metal', 0.2, 0.22, 0.03, { y: 0.015, z: dz });
  }
  b.cylinder('metal', 0.02, 0.02, length, { y: 1.6, rx: Math.PI / 2 }, 10);
  b.cylinder('metal', 0.02, 0.02, length, { y: 0.9, rx: Math.PI / 2 }, 10);
  const garments = b.level === 'low' ? 10 : b.level === 'medium' ? 18 : 28;
  for (let index = 0; index < garments; index += 1) {
    const z = -depth + 0.25 + (index * (length - 0.5)) / (garments - 1);
    const tall = index % 4 === 3;
    const colour = CLOTH[Math.floor(random() * 4)]!;
    const height = tall ? 1.05 : 0.7;
    b.box(
      colour,
      0.5,
      height,
      0.045,
      {
        x: index % 2 === 0 ? -0.09 : 0.09,
        y: 1.58 - 0.05 - height / 2,
        z,
        ry: (random() - 0.5) * 0.28 + Math.PI / 2,
      },
      0.018,
    );
    // Hanger hook above each garment.
    if (b.level !== 'low') b.cylinder('metal', 0.006, 0.006, 0.1, { y: 1.63, z }, 4);
  }
}

function table(p: Piece): void {
  const { b, theme, across: w, depth: d, random } = p;
  const top = theme === 'tailor' ? 'woodDark' : 'wood';
  b.box(top, w * 2, 0.06, d * 2, { y: 0.78 }, 0.015);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box('metal', 0.04, 0.76, 0.04, { x: sx * (w - 0.06), y: 0.38, z: sz * (d - 0.06) });
    }
  }
  if (theme === 'tailor') {
    // Bolt of cloth, a tape measure and a flat cut piece on the cutting table.
    b.cylinder(
      'cloth2',
      0.07,
      0.07,
      w * 1.5,
      { x: -0.1, y: 0.88, z: -d * 0.4, rz: Math.PI / 2 },
      14,
    );
    b.box('cloth4', w * 0.8, 0.012, d * 1.1, { x: w * 0.3, y: 0.815, z: d * 0.2, ry: 0.15 });
    b.cylinder('brass', 0.05, 0.05, 0.015, { x: -w * 0.7, y: 0.82, z: d * 0.4 }, 14);
    return;
  }
  const stacks = Math.max(1, Math.round(w / 0.4));
  const levels = b.level === 'low' ? 2 : 4;
  for (let index = 0; index < stacks; index += 1) {
    const sx = stacks === 1 ? 0 : -w + 0.3 + (index * (2 * w - 0.6)) / (stacks - 1);
    const colour = CLOTH[(index + p.seed) % 4]!;
    const count = 2 + Math.floor(random() * (levels - 1));
    for (let fold = 0; fold < count; fold += 1) {
      b.box(
        colour,
        0.36,
        0.06,
        0.3,
        { x: sx + (random() - 0.5) * 0.02, y: 0.84 + fold * 0.062, z: 0 },
        0.02,
      );
    }
  }
}

function plinth(p: Piece): void {
  const { b, theme, index, seed } = p;
  if (theme === 'shoes') {
    // A feature plinth with one hero sneaker.
    b.cylinder('stone', 0.3, 0.32, 0.4, { y: 0.2 });
    b.box('ceramic', 0.2, 0.04, 0.38, { y: 0.42, ry: 0.3 }, 0.015);
    sneaker(b, 0, 0.44, 0, 0.3, CLOTH[(seed + index) % 4]!);
    return;
  }
  const colour = CLOTH[(seed + index) % 4]!;
  b.cylinder('stone', 0.3, 0.32, 0.08, { y: 0.04 });
  b.cylinder('metal', 0.02, 0.02, 0.9, { y: 0.5 }, 8);
  // Legs, torso, shoulders, neck and head; the garment is the torso and upper legs.
  for (const side of [-1, 1]) {
    b.cylinder('ceramic', 0.06, 0.045, 0.82, { x: side * 0.1, y: 0.58, rz: side * 0.04 }, 10);
    b.cylinder('ceramic', 0.03, 0.025, 0.5, { x: side * 0.22, y: 1.28, rz: side * 0.12 }, 8);
  }
  b.cylinder(colour, 0.15, 0.18, 0.42, { y: 1.28, ry: index % 2 === 0 ? 0.2 : -0.2 }, 14);
  b.sphere(colour, 0.19, { y: 1.48 }, [1.1, 0.35, 0.65]);
  b.cylinder('ceramic', 0.035, 0.045, 0.1, { y: 1.62 }, 8);
  b.sphere('ceramic', 0.095, { y: 1.73 }, [0.9, 1.15, 1]);
}

function bench(p: Piece): void {
  const { b, theme, across: w, depth: d } = p;
  b.box('fabric', w * 2, 0.16, d * 2, { y: 0.4 }, 0.05);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.cylinder('metal', 0.02, 0.02, 0.32, { x: sx * (w - 0.08), y: 0.16, z: sz * (d - 0.06) }, 8);
    }
  }
  if (theme === 'barber') {
    // Waiting bench: a padded back along the wall.
    b.box('fabric', w * 2, 0.5, 0.1, { y: 0.72, z: -d + 0.05, rx: -0.1 }, 0.04);
  }
  if (theme === 'shoes' && b.level !== 'low') {
    // Shoe boxes with their lids half off.
    b.box('cloth2', 0.3, 0.1, 0.18, { x: -w * 0.5, y: 0.53, z: 0 }, 0.01);
    b.box('cloth1', 0.3, 0.03, 0.2, { x: -w * 0.5 + 0.04, y: 0.6, z: 0.02, ry: 0.2 }, 0.01);
    b.box('cloth2', 0.3, 0.1, 0.18, { x: w * 0.45, y: 0.53, z: 0 }, 0.01);
  }
}

function cabin(p: Piece): void {
  const { b, across: w, depth: d } = p;
  // Three wooden panels, a curtain drawn half open, its rod, a mirror and a stool.
  b.box('wood', w * 2, 1.9, 0.05, { y: 0.95, z: -d + 0.025 }, 0.01);
  for (const side of [-1, 1]) {
    b.box('wood', 0.05, 1.9, d * 2, { x: side * (w - 0.025), y: 0.95 }, 0.01);
  }
  b.cylinder('brass', 0.015, 0.015, w * 2, { y: 1.9, z: d - 0.04, rz: Math.PI / 2 }, 10);
  b.box('fabric', w * 1.15, 1.8, 0.05, { x: -w * 0.42, y: 0.95, z: d - 0.04 }, 0.02);
  mirror(b, 0.6, 1.2, 0, 1.05, -d + 0.05);
  b.cylinder('fabric', 0.17, 0.17, 0.38, { x: w * 0.25, y: 0.19, z: -d * 0.3 }, 14);
}

function chair(p: Piece): void {
  const { b } = p;
  // Barber chair: chrome base and pedestal, red leather seat, back, headrest and footrest.
  b.cylinder('chrome', 0.3, 0.32, 0.06, { y: 0.03 });
  b.cylinder('chrome', 0.07, 0.09, 0.42, { y: 0.27 });
  b.box('red', 0.62, 0.14, 0.62, { y: 0.52 }, 0.05);
  b.box('red', 0.58, 0.7, 0.12, { y: 0.95, z: -0.28, rx: -0.12 }, 0.05);
  b.box('red', 0.28, 0.2, 0.1, { y: 1.4, z: -0.32, rx: -0.12 }, 0.04);
  for (const side of [-1, 1]) {
    b.box('chrome', 0.05, 0.05, 0.46, { x: side * 0.34, y: 0.72, z: 0.0 }, 0.015);
    b.box('chrome', 0.04, 0.22, 0.04, { x: side * 0.34, y: 0.6, z: -0.2 });
  }
  b.box('chrome', 0.4, 0.04, 0.26, { y: 0.24, z: 0.42, rx: 0.3 }, 0.01);
  b.cylinder('chrome', 0.015, 0.015, 0.3, { y: 0.4, z: 0.3, rx: -0.9 }, 6);
}

function gondola(p: Piece): void {
  const { b, across: w, depth: d } = p;
  const detailed = b.level !== 'low';
  const pairs = detailed ? 4 : 2;
  b.box('wood', w * 2, 0.12, d * 2, { y: 0.06 }, 0.01);
  b.box('metal', 0.04, 1.5, d * 2, { y: 0.75 });
  b.box('taupe', w * 2, 0.1, d * 2, { y: 1.55 }, 0.015);
  for (const end of [-1, 1]) b.box('metal', w * 2, 1.5, 0.04, { y: 0.75, z: end * (d - 0.02) });
  if (detailed) {
    for (const side of [-1, 1]) {
      b.box('neon', 0.02, 0.03, d * 2 - 0.2, { x: side * (w - 0.01), y: 1.49 });
    }
  }
  [0.4, 0.8, 1.2].forEach((y, level) => {
    for (const side of [-1, 1]) {
      b.box('wood', w - 0.02, 0.03, d * 2 - 0.1, { x: side * (w / 2 + 0.01), y, rz: side * 0.06 });
      for (let index = 0; index < pairs; index += 1) {
        const z = -d + 0.35 + (index * (d * 2 - 0.7)) / Math.max(1, pairs - 1);
        sneaker(
          b,
          side * (w / 2 + 0.01),
          y + 0.02,
          z,
          (side * Math.PI) / 2,
          CLOTH[(index + level + (side > 0 ? 1 : 0)) % 4]!,
        );
      }
    }
  });
}

function basin(p: Piece): void {
  const { b, across: w, depth: d } = p;
  b.box('taupe', w * 2, 0.85, d * 2, { y: 0.425 }, 0.02);
  b.box('ceramic', w * 2 + 0.04, 0.05, d * 2 + 0.04, { y: 0.875 }, 0.015);
  b.cylinder('dark', 0.3, 0.26, 0.02, { y: 0.9, z: 0.02 }, 16);
  b.cylinder('chrome', 0.018, 0.018, 0.4, { y: 1.1, z: -d + 0.12 }, 8);
  b.cylinder('chrome', 0.014, 0.014, 0.2, { y: 1.3, z: -d + 0.22, rx: Math.PI / 2 }, 8);
}

function pole(p: Piece): void {
  const { b } = p;
  // Barber pole: ceramic column with alternating red and blue bands under a chrome cap.
  b.cylinder('chrome', 0.13, 0.15, 0.08, { y: 0.04 });
  b.cylinder('ceramic', 0.09, 0.09, 1.5, { y: 0.83 }, 16);
  for (let band = 0; band < 4; band += 1) {
    b.cylinder(band % 2 === 0 ? 'red' : 'cloth3', 0.097, 0.097, 0.16, { y: 0.3 + band * 0.32 }, 16);
  }
  b.cylinder('chrome', 0.11, 0.11, 0.06, { y: 1.61 }, 16);
  b.sphere('light', 0.1, { y: 1.72 });
}

function ramp(p: Piece): void {
  const { b, across: w, depth: d } = p;
  // A skate ramp rising toward the wall: a plank on tapering ribs with a steel coping on the lip.
  const rise = 0.95;
  const length = Math.hypot(d * 2, rise);
  b.box('wood', w * 2, 0.06, length, { y: rise / 2 + 0.03, rx: Math.atan2(rise, d * 2) }, 0.01);
  // Solid triangular cheeks close the sides under the plank.
  const cheek = new THREE.Shape([
    new THREE.Vector2(-d, 0),
    new THREE.Vector2(d, 0),
    new THREE.Vector2(d, rise),
  ]);
  for (const side of [-1, 1]) {
    const geometry = new THREE.ExtrudeGeometry(cheek, { depth: 0.05, bevelEnabled: false });
    geometry.translate(0, 0, -0.025);
    b.add('dark', geometry, { x: side * (w - 0.025), ry: Math.PI / 2 });
  }
  b.cylinder('metal', 0.03, 0.03, w * 2, { y: rise + 0.05, z: -d + 0.06, rz: Math.PI / 2 }, 10);
  if (b.level !== 'low') {
    // Two decks leaning on the slope.
    for (const dx of [-0.35, 0.3]) {
      b.box(
        dx < 0 ? 'cloth1' : 'cloth4',
        0.2,
        0.78,
        0.03,
        { x: dx, y: 0.55, z: -0.1, rx: Math.atan2(rise, d * 2) - 0.25 },
        0.09,
      );
    }
  }
}

function crates(p: Piece): void {
  const { b, across: w, depth: d, index, seed } = p;
  b.box('wood', w * 2 - 0.08, 0.4, d * 2 - 0.08, { y: 0.2 }, 0.02);
  b.box('woodDark', w * 2 - 0.04, 0.04, 0.03, { y: 0.28, z: d - 0.03 });
  b.box('woodDark', w * 2 - 0.04, 0.04, 0.03, { y: 0.12, z: d - 0.03 });
  b.box('wood', w * 1.3, 0.34, d * 1.3, { y: 0.57, ry: 0.35 }, 0.02);
  b.box(CLOTH[(seed + index) % 4]!, 0.46, 0.08, 0.36, { y: 0.78, ry: 0.35 }, 0.02);
}

const PIECES: Record<ShopPiece['kind'], (piece: Piece) => void> = {
  counter,
  rail,
  table,
  plinth,
  bench,
  cabin,
  chair,
  gondola,
  basin,
  pole,
  ramp,
  crates,
};

/** Ceiling fixtures at the height of the old track lights, different per shop. */
function lighting(b: PartBuilder, theme: ShopTheme, random: () => number): void {
  const y = 4.15;
  const low = b.level === 'low';
  switch (theme) {
    case 'sport': {
      b.box('metal', 9.2, 0.04, 0.06, { y, z: -15.5 });
      b.box('metal', 9.2, 0.04, 0.06, { y, z: -18.2 });
      const spots = low ? 3 : 6;
      for (let index = 0; index < spots; index += 1) {
        const x = -4 + (index * 8) / Math.max(1, spots - 1);
        const z = index % 2 === 0 ? -15.5 : -18.2;
        b.cylinder('metal', 0.07, 0.09, 0.2, { x, y: y - 0.12, z, rx: 0.5 });
        b.sphere('light', 0.055, { x, y: y - 0.26, z: z + 0.1 });
      }
      break;
    }
    case 'street': {
      // Bare bulbs on cords at uneven heights.
      const count = low ? 4 : 8;
      for (let index = 0; index < count; index += 1) {
        const x = -4 + (index * 8) / Math.max(1, count - 1);
        const z = -17.5 + (index % 3) * 1.8;
        const drop = 0.5 + random() * 0.9;
        b.cylinder('dark', 0.006, 0.006, drop, { x, y: 4.45 - drop / 2, z }, 4);
        b.sphere('light', 0.07, { x, y: 4.45 - drop - 0.05, z });
      }
      break;
    }
    case 'shoes':
      // Three long LED panels running toward the door.
      for (const x of [-3, 0, 3]) b.box('light', 0.1, 0.04, 3.2, { x, y: 4.1, z: -16 });
      break;
    case 'tailor':
      // Brass pendant shades over the cutting table, the counter and the cabins.
      for (const [x, z] of [
        [-2.2, -14.2],
        [0, -17.4],
        [2.4, -14.2],
      ] as const) {
        b.cylinder('metal', 0.006, 0.006, 1.1, { x, y: 3.95, z }, 4);
        b.cylinder('brass', 0.05, 0.26, 0.24, { x, y: 3.3, z }, low ? 10 : 18);
        b.sphere('light', 0.07, { x, y: 3.2, z });
      }
      break;
    case 'barber':
      // Globe pendants over the two cutting stations.
      for (const x of [-3.2, 3.2]) {
        b.cylinder('metal', 0.006, 0.006, 1.2, { x, y: 3.85, z: -17.6 }, 4);
        b.sphere('ceramic', 0.2, { x, y: 3.15, z: -17.6 });
        b.sphere('light', 0.12, { x, y: 3.15, z: -17.6 });
      }
      break;
  }
}

export function buildShopGeometry(id: ShopId, detail: DetailLevel): SlotGeometries {
  const b = new PartBuilder(detail);
  const seed = hashString(id);
  const random = seededRandom(seed);
  const layout = SHOP_LAYOUTS[id];
  const { theme } = SHOP_PALETTES[id];

  backWall(b, theme, random);
  for (const bay of layout.shelves) shelfBay(b, theme, bay, random);
  storefront(b);
  floorDecor(b, id);

  const seen = new Map<ShopPiece['kind'], number>();
  for (const piece of layout.pieces) {
    const index = seen.get(piece.kind) ?? 0;
    seen.set(piece.kind, index + 1);
    const turned = piece.facing === 'e' || piece.facing === 'w';
    b.group({ x: piece.x, z: piece.z, ry: FACING_ANGLE[piece.facing] }, () =>
      PIECES[piece.kind]({
        b,
        theme,
        across: turned ? piece.halfZ : piece.halfX,
        depth: turned ? piece.halfX : piece.halfZ,
        random,
        index,
        seed,
      }),
    );
  }

  lighting(b, theme, random);
  return b.build();
}
