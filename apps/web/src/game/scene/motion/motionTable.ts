import table from './locomotionClips.json';

/**
 * TASK-089: what the gait controller knows about the clips of `locomotion.glb` without looking at a
 * skeleton. Distances are in hip heights of the character, so one table serves both bodies. Written by
 * `scripts/motion/pack-locomotion.mjs`.
 */

export type LocomotionClip = keyof typeof table.clips;

interface ClipEntry {
  readonly loop: boolean;
  readonly frames: number;
  /** Ground covered from the first frame to the last. */
  readonly distance: number;
  /** One-shot clips only: ground covered and heading (radians) at each frame. */
  readonly travel?: readonly number[];
  readonly heading?: readonly number[];
  /** `1` for each frame in which the left, then the right foot is down. */
  readonly down: readonly string[];
  /** Left and right ankle relative to the character: x, y, z, x, y, z. */
  readonly feet: readonly (readonly number[])[];
}

const CLIPS = table.clips as Readonly<Record<LocomotionClip, ClipEntry>>;
export const CLIP_FPS = table.fps;
export const LOCOMOTION_CLIPS = Object.keys(CLIPS) as LocomotionClip[];

export const clipOf = (clip: LocomotionClip): ClipEntry => CLIPS[clip];

/** Seconds from the first to the last pose; a loop ends where it starts. */
export function clipSeconds(clip: LocomotionClip): number {
  const { loop, frames } = CLIPS[clip];
  return (loop ? frames : frames - 1) / CLIP_FPS;
}

/** Value of a table of frames at a moment, straight between two frames. */
function between(values: readonly number[], seconds: number): number {
  const at = Math.min(values.length - 1, Math.max(0, seconds * CLIP_FPS));
  const low = Math.floor(at);
  const high = Math.min(values.length - 1, low + 1);
  return values[low]! + (values[high]! - values[low]!) * (at - low);
}

/** Ground covered by a one-shot clip at a moment. */
export const travelAt = (clip: LocomotionClip, seconds: number): number =>
  between(CLIPS[clip].travel!, seconds);

export const headingAt = (clip: LocomotionClip, seconds: number): number =>
  between(CLIPS[clip].heading!, seconds);

/** First moment at which a table that only grows (or only falls) reaches `value`. */
function momentOf(values: readonly number[], value: number): number {
  const sign = values.at(-1)! >= values[0]! ? 1 : -1;
  for (let i = 1; i < values.length; i += 1) {
    if (values[i]! * sign < value * sign) continue;
    const step = values[i]! - values[i - 1]!;
    const share = Math.abs(step) < 1e-6 ? 1 : (value - values[i - 1]!) / step;
    return (i - 1 + Math.min(1, Math.max(0, share))) / CLIP_FPS;
  }
  return (values.length - 1) / CLIP_FPS;
}

export const momentOfTravel = (clip: LocomotionClip, distance: number): number =>
  momentOf(CLIPS[clip].travel!, distance);

export const momentOfHeading = (clip: LocomotionClip, heading: number): number =>
  momentOf(CLIPS[clip].heading!, heading);

const frameAt = (clip: LocomotionClip, seconds: number): number => {
  const { loop, frames } = CLIPS[clip];
  const frame = Math.round(seconds * CLIP_FPS);
  return loop ? ((frame % frames) + frames) % frames : Math.min(frames - 1, Math.max(0, frame));
};

export const footDown = (clip: LocomotionClip, side: 0 | 1, seconds: number): boolean =>
  CLIPS[clip].down[side]![frameAt(clip, seconds)] === '1';

/** Where both ankles are and how they move, in hip heights and hip heights per second. */
export type FeetState = readonly number[];

export function feetAt(clip: LocomotionClip, seconds: number): FeetState {
  const { feet } = CLIPS[clip];
  const now = feet[frameAt(clip, seconds)]!;
  const next = feet[frameAt(clip, seconds + 1 / CLIP_FPS)]!;
  return [...now, ...now.map((value, k) => (next[k]! - value) * CLIP_FPS)];
}

/** Standing still with the feet side by side, as the idle clips do. */
export const STANDING_FEET: FeetState = [0.1, 0.08, 0, -0.1, 0.08, 0, 0, 0, 0, 0, 0, 0];

/** How much a speed difference of the feet counts next to a difference in place, in seconds. */
const SPEED_WEIGHT = 0.08;

function feetDistance(a: FeetState, b: FeetState): number {
  let sum = 0;
  for (let k = 0; k < a.length; k += 1) {
    const difference = (a[k]! - b[k]!) * (k < 6 ? 1 : SPEED_WEIGHT);
    sum += difference * difference;
  }
  return Math.sqrt(sum);
}

export interface Match {
  readonly clip: LocomotionClip;
  readonly seconds: number;
  readonly cost: number;
}

/**
 * The frame of these clips whose feet are closest to `feet`: a motion-matching search over the few
 * clips that make sense at this moment. `extra` adds the cost of what the feet do not say, such as the
 * ground that is left before a stop.
 */
export function matchFeet(
  feet: FeetState,
  clips: readonly LocomotionClip[],
  extra: (clip: LocomotionClip, seconds: number) => number = () => 0,
): Match {
  let best: Match | null = null;
  for (const clip of clips) {
    for (let frame = 0; frame < CLIPS[clip].frames; frame += 1) {
      const seconds = frame / CLIP_FPS;
      const cost = feetDistance(feet, feetAt(clip, seconds)) + extra(clip, seconds);
      if (!best || cost < best.cost) best = { clip, seconds, cost };
    }
  }
  if (!best) throw new Error('no clips to match');
  return best;
}
