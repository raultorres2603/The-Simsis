import { hashSeed } from '@the-simsis/game-config';
import {
  EXPRESSIONS,
  FACE_SHAPES,
  VISEMES,
  type Expression,
  type FaceShape,
  type FaceWeights,
  type Viseme,
} from './faceShapes';

/**
 * TASK-089: what a face does from moment to moment. Pure numbers: `faceRig.ts` puts them on the model.
 *
 * Everything comes from the seed of the character and its own clock, so two faces never blink together
 * and a test gets the same face twice.
 */

export interface FaceInput {
  readonly delta: number;
  readonly expression: Expression;
  /** Moves the lips as in speech. A voice will send `viseme` instead. */
  readonly talking: boolean;
  readonly viseme?: Viseme;
  /** 0 with the fork on the plate, 1 at the mouth. */
  readonly bite: number;
  readonly chewing: boolean;
  /** Fewer movements for people who asked for them: no wandering eyes, no lively brows. */
  readonly calm: boolean;
}

export interface Face {
  readonly weights: Readonly<Record<FaceShape, number>>;
  /** Radians the eyes are turned: to the left of the character, and down. */
  readonly gaze: { readonly yaw: number; readonly pitch: number };
}

export interface FaceController {
  readonly face: Face;
  update(input: FaceInput): Face;
}

/** Seconds of a blink: shutting, shut and opening. Eyes open slower than they shut. */
const BLINK = { shut: 0.07, hold: 0.04, open: 0.15 };
const BLINK_SECONDS = BLINK.shut + BLINK.hold + BLINK.open;
/** People blink every two to six seconds, and now and then twice in a row. */
const BLINK_PAUSE = { from: 2, to: 6 };
const DOUBLE_BLINK_SHARE = 0.12;
/** The eyes rest on something this long, in seconds, and then jump. */
const GAZE_REST = { from: 0.5, to: 2.8 };
const GAZE_REACH = { yaw: 0.16, pitch: 0.07 };
/** A jump of the eyes this big comes with a blink, in radians. */
const BLINKING_JUMP = 0.2;
const JUMP_HALF_LIFE = 0.018;
/** Seconds of one syllable, of a run of them, and of the breath after it. */
const SYLLABLE = { from: 0.11, to: 0.22 };
const PHRASE = { from: 1.1, to: 2.8 };
const BREATH = { from: 0.25, to: 0.7 };
/** Seconds until half of the way to a new expression is done; the mouth is faster. */
const HALF_LIFE = { face: 0.12, mouth: 0.035 };
/** Chews per second. */
const CHEWS = 1.45;
/** Wider than this, the inside of the mouth comes out through the chin. */
const WIDEST_JAW = 0.55;
/** From here on the mouth opens for the fork. */
const OPEN_FROM = 0.6;

const SPOKEN: readonly Viseme[] = [
  'aa',
  'E',
  'nn',
  'O',
  'DD',
  'I',
  'SS',
  'aa',
  'PP',
  'E',
  'RR',
  'U',
  'kk',
  'FF',
  'TH',
  'CH',
];

const fadeOf = (halfLife: number, delta: number): number => Math.pow(0.5, delta / halfLife);
const smooth = (value: number): number => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

/** Small deterministic generator, so that a seed always gives the same face. */
function randomOf(seed: number): () => number {
  let state = seed % 2147483647 || 1;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

/** How shut the lids are `t` seconds after a blink began. */
export function lidsAt(t: number): number {
  if (t < 0 || t > BLINK_SECONDS) return 0;
  if (t < BLINK.shut) return smooth(t / BLINK.shut);
  if (t < BLINK.shut + BLINK.hold) return 1;
  return 1 - smooth((t - BLINK.shut - BLINK.hold) / BLINK.open);
}

function createBlinks(random: () => number) {
  const pause = () => BLINK_PAUSE.from + random() * (BLINK_PAUSE.to - BLINK_PAUSE.from);
  let since = Infinity;
  let next = pause() * random();
  return {
    /** A big jump of the eyes brings the blink forward. */
    hurry: () => {
      next = Math.min(next, 0.02);
    },
    step(delta: number): number {
      since += delta;
      next -= delta;
      if (next <= 0) {
        since = 0;
        next = random() < DOUBLE_BLINK_SHARE ? BLINK_SECONDS + 0.06 : pause();
      }
      return lidsAt(since);
    },
  };
}

function createGaze(random: () => number, onJump: () => void) {
  const gaze = { yaw: 0, pitch: 0 };
  const goal = { yaw: 0, pitch: 0 };
  let rest = 1;
  const around = (reach: number) => (random() + random() - 1) * reach;
  return {
    gaze,
    step(delta: number, still: boolean): void {
      rest -= delta;
      if (still) {
        goal.yaw = 0;
        goal.pitch = 0;
      } else if (rest <= 0) {
        rest = GAZE_REST.from + random() ** 2 * (GAZE_REST.to - GAZE_REST.from);
        const yaw = around(GAZE_REACH.yaw);
        if (Math.abs(yaw - goal.yaw) > BLINKING_JUMP) onJump();
        goal.yaw = yaw;
        goal.pitch = around(GAZE_REACH.pitch);
      }
      const left = fadeOf(JUMP_HALF_LIFE, delta);
      gaze.yaw = goal.yaw + (gaze.yaw - goal.yaw) * left;
      gaze.pitch = goal.pitch + (gaze.pitch - goal.pitch) * left;
    },
  };
}

/** Syllables in runs with breaths in between: speech without a voice. */
function createSpeech(random: () => number) {
  const within = ({ from, to }: { from: number; to: number }) => from + random() * (to - from);
  let phrase = within(PHRASE);
  let breath = 0;
  let syllable = 0;
  let viseme: Viseme = 'sil';
  let stress = 1;
  return {
    step(delta: number): { viseme: Viseme; stress: number } {
      if (breath > 0) {
        breath -= delta;
        if (breath <= 0) phrase = within(PHRASE);
        return { viseme: 'sil', stress: 0 };
      }
      phrase -= delta;
      if (phrase <= 0) breath = within(BREATH);
      syllable -= delta;
      if (syllable <= 0) {
        syllable = within(SYLLABLE);
        viseme = SPOKEN[Math.floor(random() * SPOKEN.length)]!;
        stress = 0.55 + random() * 0.45;
      }
      return { viseme, stress };
    },
  };
}

const MOUTH = /^(jaw|mouth|cheek)/;

export function createFaceController(seed: string): FaceController {
  const hash = hashSeed(`${seed}|face`);
  const random = randomOf(hash);
  const blinks = createBlinks(random);
  const eyes = createGaze(random, blinks.hurry);
  const speech = createSpeech(random);
  /** Nobody's face is the same on both sides, or at rest. */
  const nature: FaceWeights = {
    mouthSmileLeft: 0.04 + ((hash >> 3) % 10) / 100,
    mouthSmileRight: 0.04 + ((hash >> 7) % 10) / 100,
    browOuterUpLeft: ((hash >> 11) % 8) / 100,
    browDown: ((hash >> 15) % 8) / 100,
  };
  const weights = Object.fromEntries(FACE_SHAPES.map((shape) => [shape, 0])) as Record<
    FaceShape,
    number
  >;
  const wanted = { ...weights };
  const face: Face = { weights, gaze: eyes.gaze };
  let clock = 0;

  const add = (shapes: FaceWeights, share: number): void => {
    for (const [shape, value] of Object.entries(shapes))
      wanted[shape as FaceShape] += value * share;
  };

  const speak = (input: FaceInput): void => {
    const said = input.viseme ? { viseme: input.viseme, stress: 1 } : speech.step(input.delta);
    add(VISEMES[said.viseme], said.stress);
    if (!input.calm && said.stress > 0.9) add({ browInnerUp: 0.18, browOuterUpLeft: 0.2 }, 1);
  };

  const eat = ({ bite, chewing }: FaceInput): void => {
    const open = smooth((bite - OPEN_FROM) / (1 - OPEN_FROM));
    add({ jawOpen: 0.42, mouthLowerDown: 0.15 }, open);
    if (!chewing || open > 0.1) return;
    // The jaw goes down and up behind closed lips, and one cheek is fuller.
    const chew = 0.5 - 0.5 * Math.cos(clock * CHEWS * 2 * Math.PI);
    add({ jawOpen: 0.13, mouthClose: 0.13, mouthPress: 0.18, cheekPuff: 0.1 }, chew);
  };

  return {
    face,
    update(input) {
      const { delta, expression, calm } = input;
      clock += delta;
      for (const shape of FACE_SHAPES) wanted[shape] = nature[shape] ?? 0;
      add(EXPRESSIONS[expression], 1);
      if (input.bite > 0 || input.chewing) eat(input);
      else if (input.talking || input.viseme) speak(input);

      const asleep = expression === 'asleep';
      eyes.step(delta, asleep || calm);
      const lids = blinks.step(delta);
      const left = { face: fadeOf(HALF_LIFE.face, delta), mouth: fadeOf(HALF_LIFE.mouth, delta) };
      for (const shape of FACE_SHAPES) {
        const goal = Math.min(shape === 'jawOpen' ? WIDEST_JAW : 1, Math.max(0, wanted[shape]));
        weights[shape] =
          goal + (weights[shape] - goal) * (MOUTH.test(shape) ? left.mouth : left.face);
      }
      // The upper lids follow the eyes down; a blink is faster than any expression.
      const lowered = Math.max(0, eyes.gaze.pitch) * 1.6;
      for (const shape of ['eyeBlinkLeft', 'eyeBlinkRight'] as const) {
        const open = 1 - Math.min(1, wanted[shape] + lowered);
        weights[shape] = Math.max(asleep ? weights[shape] : 0, 1 - open * (1 - lids));
      }
      weights.eyeWide *= 1 - lids;
      return face;
    },
  };
}
