import { SEATING_DEFINITIONS, type SeatingKind } from '@the-simsis/game-config';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, type SlotGeometries } from './geometryKit';

/**
 * Seating shapes, built once per kind and detail level. The local frame matches the seating
 * catalog: origin at the centre of the footprint, +Z is the front of the seat, +Y is up, and
 * the seat top sits at the catalog `surfaceHeight` so a sitting avatar rests on the cushion.
 */

function legs(
  builder: PartBuilder,
  halfX: number,
  halfZ: number,
  height: number,
  radius: number,
  slot: 'wood' | 'metal' | 'woodDark' = 'wood',
): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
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

  // Frame, arms and back in upholstery, raised on tapered wooden legs.
  builder.box(
    'fabric',
    innerWidth,
    seatTop - legHeight - 0.2,
    depth - 0.04,
    {
      y: legHeight + (seatTop - legHeight - 0.2) / 2,
    },
    0.03,
  );
  for (const side of [-1, 1]) {
    builder.box(
      'fabric',
      armWidth,
      seatTop + 0.14 - legHeight,
      depth,
      {
        x: side * (halfWidth - armWidth / 2),
        y: legHeight + (seatTop + 0.14 - legHeight) / 2,
      },
      0.07,
    );
  }
  builder.box(
    'fabric',
    innerWidth,
    0.5,
    0.2,
    {
      y: seatTop + 0.05,
      z: -halfDepth + 0.1,
    },
    0.07,
  );

  // Loose seat and back cushions, one per seat.
  for (let index = 0; index < seats; index += 1) {
    const x = -innerWidth / 2 + cushionWidth * (index + 0.5);
    builder.box(
      'fabric',
      cushionWidth - 0.02,
      0.2,
      depth - 0.3,
      {
        x,
        y: seatTop - 0.1,
        z: 0.05,
      },
      0.07,
    );
    builder.box(
      'fabric',
      cushionWidth - 0.04,
      0.4,
      0.15,
      {
        x,
        y: seatTop + 0.26,
        z: -halfDepth + 0.3,
        rx: -0.18,
      },
      0.07,
    );
  }

  legs(builder, halfWidth - 0.1, halfDepth - 0.1, legHeight + 0.02, 0.03);

  if (detailed) {
    // Scatter cushions in the accent tone and a brass foot cap on each leg.
    for (const side of [-1, 1]) {
      builder.box(
        'cloth2',
        0.34,
        0.34,
        0.1,
        {
          x: side * (halfWidth - armWidth - 0.24),
          y: seatTop + 0.3,
          z: -halfDepth + 0.45,
          rx: -0.3,
          ry: side * 0.35,
        },
        0.05,
      );
    }
  }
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
  // A bentwood cafe chair: round seat, black metal legs, slatted back.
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
  legs(builder, halfWidth - 0.07, halfDepth - 0.07, surfaceHeight - 0.04, 0.016, 'metal');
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
  legs(builder, halfWidth - 0.08, halfDepth - 0.08, 0.12, 0.03, 'woodDark');
  builder.box(
    'woodDark',
    length - 0.04,
    baseTop - 0.1,
    width - 0.02,
    {
      y: 0.1 + (baseTop - 0.1) / 2,
    },
    0.02,
  );
  builder.box(
    'fabric',
    length - 0.1,
    mattress,
    width - 0.08,
    {
      y: baseTop + mattress / 2,
    },
    0.06,
  );
  builder.box(
    'cloth2',
    length * 0.6,
    0.04,
    width - 0.02,
    {
      x: halfWidth * 0.36,
      y: surfaceHeight + 0.01,
    },
    0.015,
  );
  builder.box(
    'cloth1',
    0.34,
    0.1,
    width - 0.24,
    {
      x: -halfWidth + 0.3,
      y: surfaceHeight + 0.05,
    },
    0.04,
  );
  builder.box('wood', 0.08, 0.95, width, { x: -halfWidth + 0.04, y: 0.475 }, 0.02);
  if (builder.level !== 'low') {
    builder.box('wood', 0.06, 0.55, width, { x: halfWidth - 0.03, y: 0.275 }, 0.015);
  }
}

/** TASK-076: upholstered headboard, a mattress with a fold of white sheet, and two pillows. */
function buildDoubleBed(builder: PartBuilder): void {
  const { halfWidth, halfDepth, surfaceHeight } = SEATING_DEFINITIONS.doubleBed;
  const length = halfWidth * 2;
  const width = halfDepth * 2;
  const mattress = 0.24;
  const baseTop = surfaceHeight - mattress;
  legs(builder, halfWidth - 0.1, halfDepth - 0.1, 0.12, 0.03, 'woodDark');
  builder.box('wood', length - 0.04, baseTop - 0.1, width, { y: 0.1 + (baseTop - 0.1) / 2 }, 0.02);
  builder.box(
    'ceramic',
    length - 0.14,
    mattress,
    width - 0.08,
    { x: 0.03, y: baseTop + mattress / 2 },
    0.06,
  );
  // Duvet over the foot two thirds, hanging a little at the sides, with the sheet folded on it.
  builder.box(
    'cloth2',
    length * 0.62,
    0.17,
    width + 0.01,
    { x: halfWidth * 0.36, y: surfaceHeight - 0.06 },
    0.05,
  );
  builder.box(
    'ceramic',
    0.2,
    0.05,
    width + 0.015,
    { x: -halfWidth * 0.2, y: surfaceHeight + 0.012 },
    0.02,
  );
  for (const side of [-1, 1]) {
    builder.box(
      'ceramic',
      0.36,
      0.13,
      width / 2 - 0.12,
      { x: -halfWidth + 0.32, y: surfaceHeight + 0.055, z: side * (width / 4 - 0.01), rz: 0.12 },
      0.055,
    );
  }
  // Headboard in vertical padded panels.
  const panels = builder.level === 'low' ? 1 : 5;
  for (let index = 0; index < panels; index += 1) {
    builder.box(
      'fabric',
      0.09,
      0.85,
      width / panels - 0.006,
      { x: -halfWidth + 0.05, y: 0.6, z: -halfDepth + (width / panels) * (index + 0.5) },
      0.03,
    );
  }
}

const BUILDERS: Record<SeatingKind, (builder: PartBuilder) => void> = {
  sofa: buildSofa,
  softBench: buildSoftBench,
  armchair: buildArmchair,
  chair: buildChair,
  gardenBench: buildGardenBench,
  bed: buildBed,
  doubleBed: buildDoubleBed,
};

/** Builds the merged per-slot geometry of one seating kind. The caller owns disposal. */
export function buildSeatingGeometry(kind: SeatingKind, detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  BUILDERS[kind](builder);
  return builder.build();
}
