import { SEATING_DEFINITIONS, type SeatingKind } from '@the-simsis/game-config';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, type SlotGeometries } from './geometryKit';

/**
 * Seating shapes, built once per kind and detail level. The local frame matches the seating
 * catalog: origin at the centre of the footprint, +Z is the front of the seat, +Y is up, and
 * the seat top sits at the catalog `surfaceHeight` so a sitting avatar rests on the cushion.
 */

const BOTH = [-1, 1] as const;

function legs(
  builder: PartBuilder,
  halfX: number,
  halfZ: number,
  height: number,
  radius: number,
  slot: 'wood' | 'metal' | 'woodDark' = 'wood',
  /** Which of them: all four unless said. */
  only: { x?: readonly number[]; z?: readonly number[] } = {},
): void {
  for (const sx of only.x ?? BOTH) {
    for (const sz of only.z ?? BOTH) {
      // Slightly splayed, tapered legs read as furniture rather than posts.
      builder.cylinder(slot, radius, radius * 0.7, height, {
        x: sx * halfX,
        y: height / 2,
        z: sz * halfZ,
        rz: -sx * 0.06,
        rx: sz * 0.06,
      });
    }
  }
}

function sofaLike(builder: PartBuilder, halfWidth: number, halfDepth: number, seatTop: number) {
  const width = halfWidth * 2;
  const depth = halfDepth * 2;
  const armWidth = 0.22;
  const legHeight = 0.12;
  const innerWidth = width - armWidth * 2;
  const seats = Math.max(1, Math.round(innerWidth / 0.58));
  const cushionWidth = innerWidth / seats;
  const detailed = builder.level === 'high' || builder.level === 'ultra';

  // Arms in upholstery, raised on tapered wooden legs; then the frame and the back between them.
  for (const side of BOTH) {
    builder.step();
    const y = legHeight + (seatTop + 0.14 - legHeight) / 2;
    const at = { x: side * (halfWidth - armWidth / 2), y };
    builder.box('fabric', armWidth, seatTop + 0.14 - legHeight, depth, at, 0.07);
    legs(builder, halfWidth - 0.1, halfDepth - 0.1, legHeight + 0.02, 0.03, 'wood', { x: [side] });
  }
  builder.step();
  const frame = seatTop - legHeight - 0.2;
  builder.box('fabric', innerWidth, frame, depth - 0.04, { y: legHeight + frame / 2 }, 0.03);
  builder.step();
  builder.box('fabric', innerWidth, 0.5, 0.2, { y: seatTop + 0.05, z: -halfDepth + 0.1 }, 0.07);

  // Loose seat and back cushions, one per seat.
  const at = (index: number) => -innerWidth / 2 + cushionWidth * (index + 0.5);
  for (let index = 0; index < seats; index += 1) {
    builder.step({ fix: 'press' });
    const seat = { x: at(index), y: seatTop - 0.1, z: 0.05 };
    builder.box('fabric', cushionWidth - 0.02, 0.2, depth - 0.3, seat, 0.07);
  }
  builder.step({ fix: 'press' });
  for (let index = 0; index < seats; index += 1) {
    const cushion = { x: at(index), y: seatTop + 0.26, z: -halfDepth + 0.3, rx: -0.18 };
    builder.box('fabric', cushionWidth - 0.04, 0.4, 0.15, cushion, 0.07);
  }
  if (!detailed) return;

  // Scatter cushions in the accent tone.
  builder.dressing(() => {
    for (const side of BOTH) {
      const cushion = {
        x: side * (halfWidth - armWidth - 0.24),
        y: seatTop + 0.3,
        z: -halfDepth + 0.45,
        rx: -0.3,
        ry: side * 0.35,
      };
      builder.box('cloth2', 0.34, 0.34, 0.1, cushion, 0.05);
    }
  });
}

function buildSofa(builder: PartBuilder): void {
  const definition = SEATING_DEFINITIONS.sofa;
  sofaLike(builder, definition.halfWidth, definition.halfDepth, definition.surfaceHeight);
}

function buildArmchair(builder: PartBuilder): void {
  const definition = SEATING_DEFINITIONS.armchair;
  sofaLike(builder, definition.halfWidth, definition.halfDepth, definition.surfaceHeight);
}

function buildSoftBench(builder: PartBuilder): void {
  const { halfWidth, halfDepth, surfaceHeight } = SEATING_DEFINITIONS.softBench;
  const legHeight = 0.16;
  const detailed = builder.level === 'high' || builder.level === 'ultra';
  // An upholstered ottoman bench on a dark wooden plinth.
  builder.box(
    'woodDark',
    halfWidth * 2 - 0.12,
    legHeight,
    halfDepth * 2 - 0.1,
    {
      y: legHeight / 2,
    },
    0.02,
  );
  builder.box(
    'fabric',
    halfWidth * 2,
    surfaceHeight - legHeight,
    halfDepth * 2,
    {
      y: legHeight + (surfaceHeight - legHeight) / 2,
    },
    0.1,
  );
  if (detailed) {
    // Button tufting along the centre line, a stitched seam at each end.
    const buttons = builder.level === 'ultra' ? 7 : 4;
    for (let index = 0; index < buttons; index += 1) {
      builder.sphere(
        'dark',
        0.022,
        {
          x: -halfWidth + 0.2 + ((halfWidth * 2 - 0.4) * index) / (buttons - 1),
          y: surfaceHeight + 0.004,
        },
        [1, 0.55, 1],
      );
    }
  }
}

function buildChair(builder: PartBuilder): void {
  const { halfWidth, halfDepth, surfaceHeight } = SEATING_DEFINITIONS.chair;
  // A bentwood cafe chair: round seat, black metal legs, slatted back. The legs go in upside down.
  builder.step();
  builder.cylinder(
    'wood',
    halfWidth - 0.02,
    halfWidth - 0.03,
    0.04,
    {
      y: surfaceHeight - 0.02,
    },
    Math.max(12, 8),
  );
  for (const z of BOTH) {
    builder.step({ fix: 'twist' });
    const height = surfaceHeight - 0.04;
    legs(builder, halfWidth - 0.07, halfDepth - 0.07, height, 0.016, 'metal', { z: [z] });
  }
  builder.step({ turnsOver: true }).step();
  for (const side of [-1, 1]) {
    builder.cylinder(
      'metal',
      0.015,
      0.015,
      0.46,
      {
        x: side * (halfWidth - 0.08),
        y: surfaceHeight + 0.2,
        z: -halfDepth + 0.07,
        rx: -0.08,
      },
      8,
    );
  }
  builder.step();
  builder.box(
    'wood',
    halfWidth * 2 - 0.1,
    0.1,
    0.03,
    {
      y: surfaceHeight + 0.38,
      z: -halfDepth + 0.04,
      rx: -0.08,
    },
    0.012,
  );
  if (builder.level !== 'low') {
    builder.box(
      'wood',
      halfWidth * 2 - 0.1,
      0.05,
      0.025,
      {
        y: surfaceHeight + 0.2,
        z: -halfDepth + 0.055,
        rx: -0.08,
      },
      0.01,
    );
  }
}

function buildGardenBench(builder: PartBuilder): void {
  const { halfWidth, halfDepth, surfaceHeight } = SEATING_DEFINITIONS.gardenBench;
  const seatY = surfaceHeight - 0.03;
  const slats = builder.level === 'low' ? 3 : 5;
  // Hardwood seat slats on cast-iron ends.
  for (let index = 0; index < slats; index += 1) {
    const z = -halfDepth + 0.07 + ((halfDepth * 2 - 0.14) * index) / (slats - 1) + 0.04;
    builder.box(
      'wood',
      halfWidth * 2,
      0.035,
      0.075,
      { y: seatY, z: Math.min(z, halfDepth - 0.05) },
      0.01,
    );
  }
  for (let index = 0; index < 3; index += 1) {
    builder.box(
      'wood',
      halfWidth * 2 - 0.04,
      0.09,
      0.03,
      {
        y: surfaceHeight + 0.2 + index * 0.12,
        z: -halfDepth + 0.06 - index * 0.012,
        rx: -0.22,
      },
      0.01,
    );
  }
  for (const side of [-1, 1]) {
    const x = side * (halfWidth - 0.06);
    builder.box('metal', 0.04, seatY, 0.04, { x, y: seatY / 2, z: halfDepth - 0.07 });
    builder.box('metal', 0.04, seatY, 0.04, { x, y: seatY / 2, z: -halfDepth + 0.07 });
    builder.box('metal', 0.04, 0.04, halfDepth * 2 - 0.1, { x, y: seatY - 0.02 });
    builder.box('metal', 0.04, 0.04, halfDepth * 2 - 0.1, { x, y: seatY + 0.22, rx: -0.0 });
    builder.box('metal', 0.04, 0.5, 0.04, { x, y: seatY + 0.25, z: -halfDepth + 0.05, rx: -0.22 });
  }
}

function buildBed(builder: PartBuilder): void {
  const { halfWidth, halfDepth, surfaceHeight } = SEATING_DEFINITIONS.bed;
  // A single bed along local X with the headboard at -X (TASK-055). The mattress top matches the
  // catalog surface height, so the lying pose rests on it.
  const length = halfWidth * 2;
  const width = halfDepth * 2;
  const mattress = 0.2;
  const baseTop = surfaceHeight - mattress;
  builder.step();
  builder.box('wood', 0.08, 0.95, width, { x: -halfWidth + 0.04, y: 0.475 }, 0.02);
  builder.step();
  builder.box('wood', 0.06, 0.55, width, { x: halfWidth - 0.03, y: 0.275 }, 0.015);
  bedBase(builder, 'woodDark', 6, {
    halfLength: halfWidth - 0.02,
    halfDepth: halfDepth - 0.01,
    top: baseTop,
    legs: 0.08,
  });
  builder.step({ fix: 'press' });
  builder.box('fabric', length - 0.1, mattress, width - 0.08, { y: baseTop + mattress / 2 }, 0.06);
  builder.step({ fix: 'press' });
  const blanket = { x: halfWidth * 0.36, y: surfaceHeight + 0.01 };
  builder.box('cloth2', length * 0.6, 0.04, width - 0.02, blanket, 0.015);
  builder.step({ fix: 'press' });
  const pillow = { x: -halfWidth + 0.3, y: surfaceHeight + 0.05 };
  builder.box('cloth1', 0.34, 0.1, width - 0.24, pillow, 0.04);
}

/**
 * The two long sides of a bed with their legs, the beam in the middle, and the slats in `groups`. The
 * slats and the beam are under the mattress, so only who builds it sees them.
 */
function bedBase(
  builder: PartBuilder,
  slot: 'wood' | 'woodDark',
  groups: number,
  size: { halfLength: number; halfDepth: number; top: number; legs: number },
): void {
  const { halfLength, halfDepth, top } = size;
  const bottom = 0.1;
  const thick = 0.03;
  const y = (top + bottom) / 2;
  for (const side of BOTH) {
    builder.step();
    const z = side * (halfDepth - thick / 2);
    builder.box(slot, halfLength * 2, top - bottom, thick, { y, z }, 0.012);
    legs(builder, halfLength + 0.02 - size.legs, halfDepth - 0.07, 0.12, 0.03, 'woodDark', {
      z: [side],
    });
  }
  builder.step();
  builder.inside(() => {
    const beam = top - 0.05;
    builder.box('metal', halfLength * 2 - 0.1, 0.04, 0.04, { y: beam });
    builder.cylinder('metal', 0.018, 0.018, beam, { y: beam / 2 }, 10);
  });
  const slats = 3;
  const pitch = (halfLength * 2 - 0.16) / (groups * slats);
  for (let group = 0; group < groups; group += 1) {
    builder.step({ fix: 'press' });
    builder.inside(() => {
      for (let slat = 0; slat < slats; slat += 1) {
        const x = -halfLength + 0.08 + pitch * (group * slats + slat + 0.5);
        builder.box('wood', pitch * 0.62, 0.018, halfDepth * 2 - thick * 2, { x, y: top - 0.02 });
      }
      // The tape that keeps them apart.
      const x = -halfLength + 0.08 + pitch * slats * (group + 0.5);
      for (const z of BOTH) {
        const tape = { x, y: top - 0.0095, z: z * halfDepth * 0.6 };
        builder.box('dark', pitch * slats, 0.002, 0.02, tape);
      }
    });
  }
}

/** TASK-076: upholstered headboard, a mattress with a fold of white sheet, and two pillows. */
function buildDoubleBed(builder: PartBuilder): void {
  const { halfWidth, halfDepth, surfaceHeight } = SEATING_DEFINITIONS.doubleBed;
  const length = halfWidth * 2;
  const width = halfDepth * 2;
  const mattress = 0.24;
  const baseTop = surfaceHeight - mattress;
  // Headboard in vertical padded panels, on two posts that the bed hides.
  const panels = builder.level === 'low' ? 1 : 5;
  builder.step();
  for (let index = 0; index < panels; index += 1) {
    const z = -halfDepth + (width / panels) * (index + 0.5);
    const at = { x: -halfWidth + 0.05, y: 0.6, z };
    builder.box('fabric', 0.09, 0.85, width / panels - 0.006, at, 0.03);
  }
  builder.inside(() => {
    for (const side of BOTH) {
      builder.box('woodDark', 0.03, 0.3, 0.06, { x: -halfWidth + 0.05, y: 0.15, z: side * 0.45 });
    }
  });
  const halfLength = halfWidth - 0.02;
  builder.step();
  const foot = { x: halfLength - 0.015, y: 0.1 + (baseTop - 0.1) / 2 };
  builder.box('wood', 0.03, baseTop - 0.1, width - 0.002, foot, 0.012);
  builder.inside(() => {
    for (const side of BOTH) {
      const leg = { x: halfLength - 0.05, y: 0.06, z: side * 0.4 };
      builder.cylinder('woodDark', 0.02, 0.016, 0.12, leg, 10);
    }
  });
  bedBase(builder, 'wood', 5, { halfLength, halfDepth, top: baseTop, legs: 0.1 });
  builder.step({ fix: 'press' });
  const mattressAt = { x: 0.03, y: baseTop + mattress / 2 };
  builder.box('ceramic', length - 0.14, mattress, width - 0.08, mattressAt, 0.06);
  // Duvet over the foot two thirds, hanging a little at the sides, with the sheet folded on it.
  builder.step({ fix: 'press' });
  const duvet = { x: halfWidth * 0.36, y: surfaceHeight - 0.06 };
  builder.box('cloth2', length * 0.62, 0.17, width + 0.01, duvet, 0.05);
  const fold = { x: -halfWidth * 0.2, y: surfaceHeight + 0.012 };
  builder.box('ceramic', 0.2, 0.05, width + 0.015, fold, 0.02);
  for (const side of BOTH) {
    builder.step({ fix: 'press' });
    const pillow = {
      x: -halfWidth + 0.32,
      y: surfaceHeight + 0.055,
      z: side * (width / 4 - 0.01),
      rz: 0.12,
    };
    builder.box('ceramic', 0.36, 0.13, width / 2 - 0.12, pillow, 0.055);
  }
}

/** TASK-084: five wheels, a gas lift, a padded seat with arms and a mesh back. */
function buildOfficeChair(builder: PartBuilder): void {
  const { surfaceHeight } = SEATING_DEFINITIONS.officeChair;
  const reach = 0.24;
  builder.step();
  for (let arm = 0; arm < 5; arm += 1) {
    const turn = (arm * Math.PI * 2) / 5 + Math.PI / 2;
    builder.group({ ry: turn }, () => {
      builder.box('dark', reach, 0.028, 0.045, { x: reach / 2, y: 0.075, rz: -0.06 }, 0.008);
      const wheel = { x: reach + 0.005, y: 0.028, rx: Math.PI / 2 };
      builder.cylinder('dark', 0.028, 0.028, 0.045, wheel);
    });
  }
  builder.cylinder('dark', 0.04, 0.045, 0.05, { y: 0.09 });
  builder.step({ fix: 'twist' });
  builder.cylinder('dark', 0.03, 0.03, 0.18, { y: 0.2 });
  builder.cylinder('chrome', 0.017, 0.017, 0.12, { y: 0.35 });
  builder.step();
  builder.box('dark', 0.24, 0.03, 0.26, { y: surfaceHeight - 0.085 }, 0.01);
  builder.box('fabric', 0.48, 0.075, 0.46, { y: surfaceHeight - 0.0375, z: 0.02 }, 0.035);
  for (const side of BOTH) {
    builder.step();
    const x = side * 0.27;
    builder.box('dark', 0.03, 0.24, 0.04, { x, y: surfaceHeight + 0.05, z: -0.02 }, 0.008);
    builder.box('dark', 0.1, 0.02, 0.05, { x: side * 0.23, y: surfaceHeight - 0.065, z: -0.02 });
    builder.box('dark', 0.055, 0.028, 0.24, { x, y: surfaceHeight + 0.18, z: 0.01 }, 0.012);
  }
  builder.step();
  builder.box('dark', 0.06, 0.3, 0.025, { y: surfaceHeight + 0.06, z: -0.245, rx: -0.06 }, 0.008);
  builder.box('fabric', 0.42, 0.42, 0.05, { y: surfaceHeight + 0.31, z: -0.24, rx: -0.12 }, 0.024);
}

const BUILDERS: Record<SeatingKind, (builder: PartBuilder) => void> = {
  sofa: buildSofa,
  softBench: buildSoftBench,
  armchair: buildArmchair,
  chair: buildChair,
  gardenBench: buildGardenBench,
  bed: buildBed,
  doubleBed: buildDoubleBed,
  officeChair: buildOfficeChair,
};

/** Adds one seating kind to a builder. */
export function drawSeating(builder: PartBuilder, kind: SeatingKind): void {
  BUILDERS[kind](builder);
}

/** Builds the merged per-slot geometry of one seating kind. The caller owns disposal. */
export function buildSeatingGeometry(kind: SeatingKind, detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  drawSeating(builder, kind);
  return builder.build();
}
