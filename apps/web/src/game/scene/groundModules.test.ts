import { describe, expect, it } from 'vitest';
import {
  GROUND_BATCHES,
  GROUND_CARRIAGEWAY_HALF,
  GROUND_CORRIDOR_C,
  GROUND_ENVELOPE_HALF,
  GROUND_FILE_LIMITS,
  GROUND_GROUP_CAP_BYTES,
  GROUND_INSTANCE_MATRICES,
  GROUND_INSTANCE_MATRIX_BYTES,
  GROUND_JUNCTION_MAX,
  GROUND_JUNCTION_MIN,
  GROUND_KERB_TOP,
  GROUND_MAIN_PASS_TRIANGLES,
  GROUND_MODULE_LENGTH,
  GROUND_MODULE_ROLES,
  GROUND_MODULE_SCALE,
  GROUND_OFFSET_Y,
  GROUND_PAVEMENT_TOP,
  GROUND_PLACEMENT_CAPACITY,
  GROUND_RUN_COUNTS,
  GROUND_SOURCE,
  GROUND_TEXTURE_BOUND_BYTES,
  GROUND_TIER_CALL_CAPS,
  GROUND_TIER_TRIANGLE_CAPS,
  GROUND_WHOLE_FRAME_CALL_DELTA,
  GROUND_WHOLE_FRAME_TRIANGLES,
  TASK_021_TEXTURE_HEADROOM_BYTES,
  TASK_021_TEXTURE_STEADY_BOUND_BYTES,
  groundModuleMatrix,
  groundModulePlacements,
  groundModuleSlots,
  isGullySlot,
} from './groundModules';

const EPSILON = 1e-9;

describe('TASK-021 ground module arithmetic', () => {
  it('keeps the locked scale and measured source constants', () => {
    expect(GROUND_MODULE_SCALE).toBe(0.92);
    expect(GROUND_SOURCE.xExtent).toBeCloseTo(4.0006, 4);
    expect(GROUND_SOURCE.carriagewayHalfWidth).toBe(2.5);
    expect(GROUND_MODULE_LENGTH).toBeCloseTo(GROUND_SOURCE.xExtent * GROUND_MODULE_SCALE, 12);
    expect(Math.abs(GROUND_MODULE_LENGTH - 3.680552)).toBeLessThan(0.001);
    expect(GROUND_ENVELOPE_HALF).toBeCloseTo(3.68, 12);
    expect(GROUND_CORRIDOR_C).toBe(19.2);
  });

  it('reproduces the locked section 4.4.2 run counts and junction square', () => {
    expect(GROUND_RUN_COUNTS.A).toBe(18);
    expect(GROUND_RUN_COUNTS.B).toBe(7);
    expect(GROUND_JUNCTION_MIN).toBeCloseTo(15.52, 12);
    expect(GROUND_JUNCTION_MAX).toBeCloseTo(22.88, 12);
  });

  it('places exactly 50 slots in the locked deterministic order', () => {
    const slots = groundModuleSlots();
    expect(slots).toHaveLength(50);
    expect(slots.map((slot) => slot.run)).toEqual([
      ...Array<string>(18).fill('horizontalA'),
      ...Array<string>(7).fill('horizontalB'),
      ...Array<string>(18).fill('verticalA'),
      ...Array<string>(7).fill('verticalB'),
    ]);
    expect(slots.map((slot) => slot.index)).toEqual([
      ...Array.from({ length: 18 }, (_, index) => index),
      ...Array.from({ length: 7 }, (_, index) => index),
      ...Array.from({ length: 18 }, (_, index) => index),
      ...Array.from({ length: 7 }, (_, index) => index),
    ]);
  });

  it('reproduces the run-A/run-B centres and the recorded run ends', () => {
    const slots = groundModuleSlots();
    const horizontalA = slots.filter((slot) => slot.run === 'horizontalA');
    const [firstA, , , , , , , , , , , , , , , , , lastA] = horizontalA;
    if (!firstA || !lastA) throw new Error('run A slots missing');
    expect(firstA.centreX).toBeCloseTo(15.52 - 0.5 * GROUND_MODULE_LENGTH, 12);
    expect(firstA.centreZ).toBeCloseTo(19.2, 12);
    expect(lastA.centreX).toBeCloseTo(15.52 - 17.5 * GROUND_MODULE_LENGTH, 12);
    // Recorded run-end coordinates (spec section 4.4.2): -50.730 and 48.644.
    expect(15.52 - 18 * GROUND_MODULE_LENGTH).toBeCloseTo(-50.7301077, 4);
    expect(Number((15.52 - 18 * GROUND_MODULE_LENGTH).toFixed(3))).toBe(-50.73);
    expect(Number((22.88 + 7 * GROUND_MODULE_LENGTH).toFixed(3))).toBe(48.644);

    const horizontalB = slots.filter((slot) => slot.run === 'horizontalB');
    const [firstB, , , , , , lastB] = horizontalB;
    if (!firstB || !lastB) throw new Error('run B slots missing');
    expect(firstB.centreX).toBeCloseTo(22.88 + 0.5 * GROUND_MODULE_LENGTH, 12);
    expect(lastB.centreX).toBeCloseTo(22.88 + 6.5 * GROUND_MODULE_LENGTH, 12);

    const verticalA = slots.filter((slot) => slot.run === 'verticalA');
    const firstVerticalA = verticalA[0];
    if (!firstVerticalA) throw new Error('vertical run A slots missing');
    expect(firstVerticalA.centreZ).toBeCloseTo(15.52 - 0.5 * GROUND_MODULE_LENGTH, 12);
    expect(firstVerticalA.centreX).toBeCloseTo(19.2, 12);
    expect(verticalA.every((slot) => slot.rotation === Math.PI / 2)).toBe(true);
    expect(horizontalA.every((slot) => slot.rotation === 0)).toBe(true);
    expect(horizontalB.every((slot) => slot.rotation === 0)).toBe(true);
    expect(verticalA.every((slot) => slot.rotation === Math.PI / 2)).toBe(true);
    const verticalB = slots.filter((slot) => slot.run === 'verticalB');
    expect(verticalB.every((slot) => slot.rotation === Math.PI / 2)).toBe(true);
  });

  it('puts the gully variant only on the four locked plaza-facing slots', () => {
    const slots = groundModuleSlots();
    const gully = slots.filter((slot) => slot.model === 'streetRoadGully');
    expect(gully).toHaveLength(4);
    const [gullyA3, gullyA9, gullyV3, gullyV9] = gully;
    if (!gullyA3 || !gullyA9 || !gullyV3 || !gullyV9) throw new Error('gully slots missing');
    expect(gully.map((slot) => `${slot.run}:${slot.index}`)).toEqual([
      'horizontalA:3',
      'horizontalA:9',
      'verticalA:3',
      'verticalA:9',
    ]);
    // Locked gully centres from the spec: 2.638 and -19.445.
    expect(Number(gullyA3.centreX.toFixed(3))).toBe(2.638);
    expect(Number(gullyA9.centreX.toFixed(3))).toBe(-19.445);
    expect(Number(gullyV3.centreZ.toFixed(3))).toBe(2.638);
    expect(Number(gullyV9.centreZ.toFixed(3))).toBe(-19.445);
    expect(isGullySlot('horizontalA', 3)).toBe(true);
    expect(isGullySlot('horizontalB', 3)).toBe(false);
    expect(isGullySlot('verticalA', 9)).toBe(true);
    expect(isGullySlot('verticalB', 9)).toBe(false);
  });

  it('keeps every module envelope outside the junction square', () => {
    const halfLength = GROUND_MODULE_LENGTH / 2;
    for (const slot of groundModuleSlots()) {
      const alongStart = slot.run.startsWith('horizontal')
        ? slot.centreX - halfLength
        : slot.centreZ - halfLength;
      const alongEnd = slot.run.startsWith('horizontal')
        ? slot.centreX + halfLength
        : slot.centreZ + halfLength;
      const intersects =
        alongEnd > GROUND_JUNCTION_MIN + EPSILON && alongStart < GROUND_JUNCTION_MAX - EPSILON;
      expect(intersects).toBe(false);
    }
  });

  it('never overlaps module instances on the same run', () => {
    const slots = groundModuleSlots();
    for (const run of ['horizontalA', 'horizontalB', 'verticalA', 'verticalB'] as const) {
      const centres = slots
        .filter((slot) => slot.run === run)
        .map((slot) => (run.startsWith('horizontal') ? slot.centreX : slot.centreZ))
        .sort((a, b) => a - b);
      for (let index = 1; index < centres.length; index += 1) {
        const current = centres[index];
        const previous = centres[index - 1];
        if (current === undefined || previous === undefined) throw new Error('missing centre');
        expect(current - previous).toBeCloseTo(GROUND_MODULE_LENGTH, 9);
      }
    }
  });

  it('keeps the locked clearances to walls, plaza ring, and the cherry trunk', () => {
    // House wall at 23.3, plaza sidewalk ring outer edge 14.8, south-center
    // trunk outer edge 15.47 (spec section 4.4.3).
    expect(23.3 - GROUND_JUNCTION_MAX).toBeCloseTo(0.42, 9);
    expect(GROUND_JUNCTION_MIN - 14.8).toBeCloseTo(0.72, 9);
    expect(GROUND_JUNCTION_MIN - 15.47).toBeCloseTo(0.05, 9);
  });

  it('keeps the decorative cars 0.05 clear of the kerb face', () => {
    expect(GROUND_CARRIAGEWAY_HALF).toBeGreaterThanOrEqual(2.3);
    expect(GROUND_CARRIAGEWAY_HALF).toBeCloseTo(2.3, 9);
    // Tire outer surface sits 0.65 from the lane centre (17.6 / 20.8).
    const kerbFace = GROUND_CORRIDOR_C - GROUND_CARRIAGEWAY_HALF;
    expect(17.6 - 0.65 - kerbFace).toBeGreaterThanOrEqual(0.05 - EPSILON);
  });

  it('lands the carriageway surface exactly at world y = 0', () => {
    const matrix = groundModuleMatrix(19.2, 19.2, 0);
    const topY = matrix.elements[5] * GROUND_SOURCE.carriagewayTopY + matrix.elements[13];
    expect(topY).toBeCloseTo(0, 9);
    expect(GROUND_OFFSET_Y).toBeCloseTo(-0.09204632778283, 9);
    expect(GROUND_KERB_TOP).toBeCloseTo(0.24839424510586, 9);
    expect(GROUND_PAVEMENT_TOP).toBeCloseTo(0.11047988024343, 9);
  });

  it('maps the rotation so the source gully side faces the plaza', () => {
    // R_y(pi/2): source +X -> world -Z and source +Z -> world +X.
    const matrix = groundModuleMatrix(0, 0, Math.PI / 2);
    const [m00, , , , , , , , m20] = matrix.elements;
    expect(m00).toBeCloseTo(0, 12);
    expect(m20).toBeCloseTo(GROUND_MODULE_SCALE, 12);
    // Source -Z therefore maps to world -X: plaza side of the vertical road.
  });

  it('splits placements so a missing gully never uncovers the corridor', () => {
    const withGully = groundModulePlacements(true);
    expect(withGully.plain).toHaveLength(46);
    expect(withGully.gully).toHaveLength(4);
    const withoutGully = groundModulePlacements(false);
    expect(withoutGully.plain).toHaveLength(50);
    expect(withoutGully.gully).toHaveLength(0);
    // The four fallback matrices equal the gully slot matrices.
    const gullyMatrices = withGully.gully.map((matrix) => matrix.elements);
    const fallbackMatrices = withoutGully.plain.filter((matrix) =>
      gullyMatrices.some((gully) =>
        gully.every((value, index) => value === matrix.elements[index]),
      ),
    );
    expect(fallbackMatrices).toHaveLength(4);
  });

  it('carries the intake-authored shadow roles with no palette tint', () => {
    expect(GROUND_MODULE_ROLES.streetRoadSection.shadows).toEqual({
      tarmac: 'receive-only',
      render: 'cast',
      concrete: 'cast',
    });
    expect(GROUND_MODULE_ROLES.streetRoadGully.shadows).toEqual({
      tarmac: 'receive-only',
      render: 'cast',
      concrete: 'cast',
      tile: 'cast',
      steel: 'cast',
    });
    expect(GROUND_PLACEMENT_CAPACITY).toEqual({ streetRoadSection: 50, streetRoadGully: 4 });
  });

  it('reproduces the section 4.8 and section 15 budgets', () => {
    expect(GROUND_MAIN_PASS_TRIANGLES).toBe(26_624);
    expect(GROUND_WHOLE_FRAME_TRIANGLES).toBe(53_248);
    expect(GROUND_BATCHES).toBe(8);
    expect(GROUND_WHOLE_FRAME_CALL_DELTA).toBe(16);
    expect(GROUND_INSTANCE_MATRICES).toBe(158);
    expect(GROUND_INSTANCE_MATRIX_BYTES).toBe(10_112);
    expect(GROUND_GROUP_CAP_BYTES).toBe(252_996);
    expect(GROUND_FILE_LIMITS).toEqual({ streetRoadSection: 120_200, streetRoadGully: 132_796 });
  });

  it('fits the section 15.4 texture ceiling', () => {
    expect(TASK_021_TEXTURE_STEADY_BOUND_BYTES).toBe(195_734_228);
    expect(TASK_021_TEXTURE_HEADROOM_BYTES).toBe(13_981_012);
    expect(GROUND_TEXTURE_BOUND_BYTES).toBe(2_796_204);
    expect(GROUND_TEXTURE_BOUND_BYTES).toBeLessThanOrEqual(TASK_021_TEXTURE_HEADROOM_BYTES);
  });

  it('carries the section 15.3 per-tier caps', () => {
    expect(GROUND_TIER_TRIANGLE_CAPS).toEqual({
      low: 177_654,
      medium: 1_079_391,
      high: 1_088_197,
      ultra: 1_094_723,
    });
    expect(GROUND_TIER_CALL_CAPS).toEqual({ low: 942, medium: 1_523, high: 1_519, ultra: 1_516 });
  });
});
