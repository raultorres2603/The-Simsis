import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import shapes from '../../../../../../scripts/makehuman/face.json';
import { expressionOf, isSpeaking, mouthfulOf } from './expressionOf';
import { createFaceController, lidsAt, type FaceInput } from './faceController';
import { EXPRESSIONS, FACE_SHAPES, VISEMES } from './faceShapes';

const FRAME = 1 / 30;
const QUIET: FaceInput = {
  delta: FRAME,
  expression: 'neutral',
  talking: false,
  bite: 0,
  chewing: false,
  calm: false,
};

function watch(seed: string, seconds: number, input: Partial<FaceInput> = {}) {
  const controller = createFaceController(seed);
  return Array.from({ length: Math.round(seconds / FRAME) }, () => {
    const { weights, gaze } = controller.update({ ...QUIET, ...input });
    return { ...weights, yaw: gaze.yaw, pitch: gaze.pitch };
  });
}

function shapesInFile(body: string): string[] {
  const data = readFileSync(
    new URL(`../../../../public/assets/makehuman/bodies/${body}.glb`, import.meta.url),
  );
  const length = new DataView(data.buffer, data.byteOffset).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + length))) as {
    meshes: { name: string; extras?: { targetNames?: string[] } }[];
  };
  return json.meshes.find((mesh) => mesh.name === 'Face')?.extras?.targetNames ?? [];
}

describe('the shapes of a face', () => {
  it('are the ones both body files have', () => {
    expect(shapes.shapes.map(({ name }) => name)).toEqual([...FACE_SHAPES]);
    for (const body of ['male', 'female']) expect(shapesInFile(body)).toEqual([...FACE_SHAPES]);
  });

  it('are used with weights between 0 and 1', () => {
    for (const set of [...Object.values(VISEMES), ...Object.values(EXPRESSIONS)])
      for (const [shape, weight] of Object.entries(set)) {
        expect(FACE_SHAPES).toContain(shape);
        expect(weight).toBeGreaterThan(0);
        expect(weight).toBeLessThanOrEqual(1);
      }
  });
});

describe('a face over time', () => {
  it('blinks like a person: often, briefly and all the way', () => {
    const face = watch('ana', 60);
    const shut = face.map(({ eyeBlinkLeft }) => eyeBlinkLeft > 0.8);
    const blinks = shut.filter((now, i) => now && !shut[i - 1]).length;
    expect(blinks).toBeGreaterThan(8);
    expect(blinks).toBeLessThan(40);
    expect(shut.filter(Boolean).length / shut.length).toBeLessThan(0.08);
    expect(lidsAt(0.08)).toBe(1);
    expect(lidsAt(1)).toBe(0);
  });

  it('is the same for the same person and different for two', () => {
    expect(watch('ana', 5)).toEqual(watch('ana', 5));
    expect(watch('ana', 5)).not.toEqual(watch('luis', 5));
  });

  it('looks around a little, and not at all for who asked for calm', () => {
    const range = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(range(watch('ana', 20).map(({ yaw }) => yaw))).toBeGreaterThan(0.08);
    expect(Math.max(...watch('ana', 20).map(({ yaw }) => Math.abs(yaw)))).toBeLessThan(0.3);
    expect(range(watch('ana', 20, { calm: true }).map(({ yaw }) => yaw))).toBe(0);
  });

  it('moves the lips only while it talks, with pauses', () => {
    const jaw = watch('ana', 12, { talking: true }).map(({ jawOpen }) => jawOpen);
    expect(Math.max(...jaw)).toBeGreaterThan(0.2);
    expect(jaw.filter((value) => value < 0.01).length).toBeGreaterThan(10);
    expect(Math.max(...watch('ana', 12).map(({ jawOpen }) => jawOpen))).toBeLessThan(0.01);
  });

  it('takes the viseme of a voice instead of its own syllables', () => {
    const last = watch('ana', 0.5, { viseme: 'O' }).at(-1)!;
    expect(last.mouthFunnel).toBeCloseTo(VISEMES.O.mouthFunnel, 2);
  });

  it('opens for the fork, chews with closed lips and never tears the chin', () => {
    const bite = watch('ana', 1, { bite: 1, expression: 'laughing' }).at(-1)!;
    expect(bite.jawOpen).toBeGreaterThan(0.4);
    expect(bite.jawOpen).toBeLessThanOrEqual(0.55);
    const chew = watch('ana', 3, { chewing: true }).slice(30);
    expect(Math.max(...chew.map(({ jawOpen }) => jawOpen))).toBeGreaterThan(0.08);
    for (const { jawOpen, mouthClose } of chew) expect(mouthClose).toBeCloseTo(jawOpen, 3);
  });

  it('sleeps with shut eyes', () => {
    const asleep = watch('ana', 4, { expression: 'asleep' }).slice(60);
    expect(Math.min(...asleep.map(({ eyeBlinkLeft }) => eyeBlinkLeft))).toBeGreaterThan(0.95);
  });
});

describe('which face goes with what', () => {
  const standing = {
    clip: null,
    variant: null,
    waving: false,
    working: false,
    asleep: false,
    speed: 0,
  };

  it('follows the body', () => {
    expect(expressionOf(standing)).toBe('neutral');
    expect(expressionOf({ ...standing, waving: true })).toBe('happy');
    expect(expressionOf({ ...standing, clip: 'Sleeping' })).toBe('asleep');
    expect(expressionOf({ ...standing, clip: 'TalkLaugh' })).toBe('laughing');
    expect(expressionOf({ ...standing, variant: 'sigh' })).toBe('relieved');
    expect(expressionOf({ ...standing, working: true })).toBe('focused');
    expect(expressionOf({ ...standing, working: true, asleep: true })).toBe('asleep');
    expect(expressionOf({ ...standing, speed: 5.8 })).toBe('effort');
  });

  it('talks in conversation clips and not while laughing or listening', () => {
    expect(isSpeaking('Talking')).toBe(true);
    expect(isSpeaking('SittingChat')).toBe(true);
    expect(isSpeaking('TalkLaugh')).toBe(false);
    expect(isSpeaking('TalkingNod')).toBe(false);
    expect(isSpeaking(null)).toBe(false);
  });

  it('knows when the fork is at the mouth', () => {
    const moments = Array.from({ length: 200 }, (_, i) =>
      mouthfulOf('salad', { place: 'table', elapsedMs: i * 100 }),
    );
    expect(Math.max(...moments.map(({ bite }) => bite))).toBeCloseTo(1, 1);
    expect(moments.some(({ chewing }) => chewing)).toBe(true);
    expect(mouthfulOf(null, null)).toEqual({ bite: 0, chewing: false });
  });
});
