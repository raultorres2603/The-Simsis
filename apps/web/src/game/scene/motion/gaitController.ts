import { hashSeed } from '@the-simsis/game-config';
import { fadeOf } from '../locomotion';
import {
  STANDING_FEET,
  clipOf,
  clipSeconds,
  feetAt,
  footDown,
  headingAt,
  matchFeet,
  momentOfHeading,
  momentOfTravel,
  travelAt,
  type FeetState,
  type LocomotionClip,
} from './motionTable';

/**
 * TASK-089: which locomotion clips play, at which moment and how strongly. It only follows: the game
 * moves the character and this decides what the legs do about it.
 *
 * - Walking and running are one family of loops that always share the same moment of the step, so any
 *   mix of them is a valid step. The mix comes from the speed and its cadence from the stride of the
 *   mix, so the feet cover exactly the ground the character covers.
 * - Starting, stopping and turning on the spot are recorded motions, played by the ground covered or
 *   the angle turned instead of by the clock.
 * - Every change jumps to the frame whose feet are nearest and reports it as a cut. `inertialBlend.ts`
 *   hides the cut.
 */

export type GaitMode = 'still' | 'start' | 'move' | 'stop' | 'turn';

interface GaitInput {
  /** Seconds. */
  readonly delta: number;
  /** Ground speed in metres per second; 0 when the character does not walk. */
  readonly speed: number;
  /**
   * Metres really covered towards where the character faces since the last frame. Negative while it
   * already moves back but has not turned yet, and 0 against a wall.
   */
  readonly covered: number;
  /** Turn of the character since the last frame, in radians. Left is positive. */
  readonly turned: number;
}

interface PlayedClip {
  readonly clip: LocomotionClip;
  weight: number;
  seconds: number;
}

export interface GaitController {
  readonly mode: GaitMode;
  /** Clips to play now. Empty while the character stands: the idle clips have the body. */
  readonly played: readonly PlayedClip[];
  /** Whether each foot should hold its place on the floor. */
  readonly planted: readonly [left: boolean, right: boolean];
  /** The character does not go anywhere now, though it may still be coming to rest. */
  readonly resting: boolean;
  /** Radians the body still has to turn to face where the character faces. */
  readonly bodyLag: number;
  /** True on the frame in which the pose jumps to another motion. */
  readonly cut: boolean;
  update(input: GaitInput): void;
  /** Leaves the body to somebody else at once. */
  release(): void;
}

const WALK_FAMILY = ['Walk', 'WalkEasy'] as const;
const JOG_FAMILY = ['Jog', 'JogEasy'] as const;
const RUN_FAMILY = ['Run', 'RunEasy'] as const;
const JOG_STARTS = ['JogStartLeft', 'JogStartRight'] as const;
const JOG_STOPS = ['JogStopA', 'JogStopB', 'JogStopC', 'JogStopD'] as const;
const WALK_STOPS = ['WalkStopA', 'WalkStopB'] as const;
const TURNS = ['TurnLeft90', 'TurnRight90', 'TurnLeft180', 'TurnRight180'] as const;

/** Metres per second. Slower than this is standing. */
const STILL_SPEED = 0.05;
/** Between these speeds a walk becomes a jog; people change a little over 2 m/s. */
const WALK_LIMIT = 2;
const JOG_FROM = 2.5;
/** Braking or speeding up harder than this is stopping or setting off, in m/s². */
const HARD_CHANGE = 5;
/** Speeding up harder than this from standing is setting off at a jog, in m/s². */
const JOG_PUSH = 8;
/** A speed that is there from one frame to the next is what it says, however hard that would be. */
const AT_ONCE = 0.9;
/** A turn on the spot smaller than this needs no steps, in radians. */
const SMALL_TURN = 0.6;
const HALF_TURN = 2.2;
/** How much faster or slower than recorded a start, stop or turn may play. */
const SLOWEST = 0.7;
const FASTEST = 2.2;
/** Playback of the last part of a stop, when the character already stands. */
const SETTLE_RATE = 1.2;
/** A character that is told to stand from one frame to the next still coasts for this long. */
const COAST_SECONDS = 0.08;
/** Cost of each hip height between the ground left to cover and the ground left in a stop clip. */
const GROUND_LEFT_WEIGHT = 0.6;
/** Covering less than this share of the ground for this long means that something is in the way. */
const STUCK_SHARE = 0.15;
const STUCK_SECONDS = 0.25;
/** Seconds a steady speed may differ from that of the start clip before the loops take over. */
const STEADY_SECONDS = 0.1;

/** Seconds until the body has made up half of the turn it is behind. */
const BODY_HALF_LIFE = { standing: 0.25, walking: 0.06 };

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** How a character walks by nature. */
interface Nature {
  /** Between two recorded ways of walking, from 0 to 1. */
  readonly ease: number;
  readonly leftFirst: boolean;
}

/** Walking, jogging and running clips at one speed, all at the same share `phase` of the step. */
function loopsAt(speed: number, phase: number, ease: number, natural: Speeds): PlayedClip[] {
  const jog = clamp((speed - WALK_LIMIT) / (JOG_FROM - WALK_LIMIT), 0, 1);
  const run = clamp((speed - natural.jog) / (natural.run - natural.jog), 0, 1);
  const shares = [
    [WALK_FAMILY, 1 - jog],
    [JOG_FAMILY, jog * (1 - run)],
    [RUN_FAMILY, jog * run],
  ] as const;
  return shares.flatMap(([[plain, easy], share]) =>
    share < 0.001
      ? []
      : [
          { clip: plain, weight: share * (1 - ease), seconds: phase * clipSeconds(plain) },
          { clip: easy, weight: share * ease, seconds: phase * clipSeconds(easy) },
        ],
  );
}

interface Speeds {
  readonly jog: number;
  readonly run: number;
}

class Gait implements GaitController {
  mode: GaitMode = 'still';
  played: PlayedClip[] = [];
  planted: [boolean, boolean] = [true, true];
  bodyLag = 0;
  cut = false;
  /** Share of the two steps done, 0 when the left foot lands. */
  private phase = 0;
  private speed = 0;
  private covered = 0;
  /** Loss of speed, in m/s²; negative while speeding up. */
  private braking = 0;
  private blocked = 0;
  private steady = 0;
  private travelled = 0;
  private wantedTurn = 0;
  private starts = 0;
  /** Speeds at which the clips were recorded, for this body. */
  private readonly natural: Speeds;

  constructor(
    private readonly nature: Nature,
    private readonly hipHeight: number,
  ) {
    const natural = (clip: LocomotionClip) =>
      (clipOf(clip).distance * hipHeight) / clipSeconds(clip);
    this.natural = { jog: natural('Jog'), run: natural('Run') };
  }

  update(input: GaitInput): void {
    this.cut = false;
    if (!(input.delta > 0)) return;
    const before = this.speed;
    this.speed = this.speedOf(input);
    this.covered = input.covered;
    this.braking = (before - this.speed) / input.delta;
    if (this.mode !== 'turn' && this.mode !== 'still')
      this.bodyLag *= fadeOf(BODY_HALF_LIFE.walking, input.delta);
    this[this.mode](input, before);
    this.markFeet();
  }

  release(): void {
    this.stand();
    this.speed = 0;
    this.blocked = 0;
    this.bodyLag = 0;
    this.planted = [true, true];
    this.cut = false;
  }

  /** Who pushes against a wall stands in front of it instead of running on the spot. */
  private speedOf({ speed, covered, delta }: GaitInput): number {
    const wanted = Math.max(0, Number.isFinite(speed) ? speed : 0);
    const stuck = wanted > STILL_SPEED && Math.abs(covered) < wanted * delta * STUCK_SHARE;
    this.blocked = stuck ? this.blocked + delta : 0;
    return this.blocked > STUCK_SECONDS ? 0 : wanted;
  }

  get resting(): boolean {
    return this.mode === 'still' || (this.mode === 'stop' && !this.walking);
  }

  private get walking(): boolean {
    return this.speed > STILL_SPEED;
  }

  private get stopping(): boolean {
    return !this.walking || this.braking > HARD_CHANGE;
  }

  // One method for each mode: what happens in a frame of it.

  private still({ delta, turned }: GaitInput): void {
    // The feet stay; the body follows by itself, or with steps when it is far behind.
    this.bodyLag = (this.bodyLag - turned) * fadeOf(BODY_HALF_LIFE.standing, delta);
    if (this.walking) this.enterStart();
    else if (Math.abs(this.bodyLag) > SMALL_TURN) this.enterTurn();
  }

  private turn({ delta, turned }: GaitInput): void {
    this.wantedTurn += turned;
    if (this.walking) this.enterStart();
    else this.advanceTurn(delta);
  }

  private start({ delta }: GaitInput, before: number): void {
    if (this.stopping) this.enterStop(before);
    else this.advanceStart(delta);
  }

  private move(_: GaitInput, before: number): void {
    if (this.stopping) this.enterStop(before);
    else this.advanceMove();
  }

  private stop({ delta }: GaitInput): void {
    if (!this.walking || this.braking >= 1) this.advanceStop(delta);
    else if (this.speed < WALK_LIMIT && -this.braking > 1) this.enterStart();
    else this.enterMove();
  }

  private feetNow(): FeetState {
    if (this.played.length === 0) return STANDING_FEET;
    const strongest = this.played.reduce((a, b) => (b.weight > a.weight ? b : a));
    return feetAt(strongest.clip, strongest.seconds);
  }

  private single(clip: LocomotionClip, seconds: number): void {
    this.played = [{ clip, weight: 1, seconds }];
    this.cut = true;
  }

  private loops(): PlayedClip[] {
    return loopsAt(this.speed, this.phase, this.nature.ease, this.natural);
  }

  /** From wherever the feet are to the same moment of the loops. */
  private enterMove(): void {
    const [plain] = this.speed < (WALK_LIMIT + JOG_FROM) / 2 ? WALK_FAMILY : JOG_FAMILY;
    const match = matchFeet(this.feetNow(), [plain]);
    this.phase = match.seconds / clipSeconds(match.clip);
    this.mode = 'move';
    this.played = this.loops();
    this.cut = true;
  }

  private enterStart(): void {
    const foot = (this.starts + (this.nature.leftFirst ? 0 : 1)) % 2;
    const isJog = this.speed > WALK_LIMIT || (this.speed < AT_ONCE && -this.braking > JOG_PUSH);
    const clip = isJog ? JOG_STARTS[foot]! : 'WalkStart';
    this.starts += 1;
    this.travelled = 0;
    this.steady = 0;
    this.mode = 'start';
    // The recorded person leans before leaving; the character has already left.
    this.single(clip, momentOfTravel(clip, 0.01));
  }

  /** Hip heights to cover until the character stands. */
  private groundLeft(): number {
    if (this.braking <= 1) return 0;
    return (this.speed * this.speed) / (2 * this.braking) / this.hipHeight;
  }

  private enterStop(from: number): void {
    const clips = from > JOG_FROM ? JOG_STOPS : WALK_STOPS;
    // Other people's characters are only said to have stopped; they still come to rest.
    const left = this.walking ? this.groundLeft() : (from * COAST_SECONDS) / this.hipHeight;
    const match = matchFeet(
      this.feetNow(),
      clips,
      (clip, seconds) =>
        Math.abs(clipOf(clip).distance - travelAt(clip, seconds) - left) * GROUND_LEFT_WEIGHT,
    );
    this.mode = 'stop';
    this.single(match.clip, match.seconds);
  }

  private enterTurn(): void {
    const [left90, right90, left180, right180] = TURNS;
    this.wantedTurn = -this.bodyLag;
    const half = Math.abs(this.wantedTurn) > HALF_TURN;
    const left = this.wantedTurn > 0;
    this.mode = 'turn';
    this.single(half ? (left ? left180 : right180) : left ? left90 : right90, 0);
  }

  private stand(): void {
    if (this.played.length > 0) this.cut = true;
    this.mode = 'still';
    this.played = [];
    this.phase = 0;
    this.wantedTurn = 0;
  }

  private advanceStart(delta: number): void {
    const now = this.played[0]!;
    this.travelled += this.covered / this.hipHeight;
    const target = momentOfTravel(now.clip, this.travelled + travelAt(now.clip, 0));
    now.seconds += clamp(target - now.seconds, SLOWEST * delta, FASTEST * delta);
    const step = 1 / 30;
    const covers = travelAt(now.clip, now.seconds + step) - travelAt(now.clip, now.seconds);
    const recorded = (covers / step) * this.hipHeight;
    // Setting off for a jog that stays a walk is no start at all.
    const isMistaken = now.clip !== 'WalkStart' && this.speed < WALK_LIMIT;
    const off = isMistaken || Math.abs(recorded - this.speed) > 0.35 * Math.max(1, this.speed);
    this.steady = Math.abs(this.braking) < 1 && off ? this.steady + delta : 0;
    if (now.seconds >= clipSeconds(now.clip) - step || this.steady > STEADY_SECONDS)
      this.enterMove();
  }

  private advanceMove(): void {
    const stride = this.loops().reduce(
      (sum, { clip, weight }) => sum + weight * clipOf(clip).distance,
      0,
    );
    this.phase = (this.phase + this.covered / (stride * this.hipHeight) + 1) % 1;
    this.played = this.loops();
  }

  private advanceStop(delta: number): void {
    const now = this.played[0]!;
    let step = SETTLE_RATE * delta;
    if (this.walking) {
      const done = clipOf(now.clip).distance - this.groundLeft();
      step = clamp(momentOfTravel(now.clip, done) - now.seconds, delta, FASTEST * delta);
    }
    now.seconds += step;
    if (now.seconds >= clipSeconds(now.clip)) this.stand();
  }

  private advanceTurn(delta: number): void {
    const now = this.played[0]!;
    const total = headingAt(now.clip, clipSeconds(now.clip));
    const target = momentOfHeading(now.clip, clamp(this.wantedTurn / total, 0, 1) * total);
    now.seconds += clamp(target - now.seconds, delta, FASTEST * delta);
    const done = headingAt(now.clip, now.seconds) / total;
    this.bodyLag = (done - 1) * this.wantedTurn;
    if (now.seconds >= clipSeconds(now.clip)) this.stand();
  }

  /** A foot holds its place when most of what is played has it on the floor. */
  private markFeet(): void {
    const share = (side: 0 | 1): number =>
      this.played.reduce(
        (sum, { clip, weight, seconds }) => sum + (footDown(clip, side, seconds) ? weight : 0),
        0,
      );
    this.planted = this.played.length === 0 ? [true, true] : [share(0) > 0.5, share(1) > 0.5];
  }
}

/** @param hipHeight metres from the floor to the hips of the standing character */
export function createGaitController(seed: string, hipHeight: number): GaitController {
  const hash = hashSeed(`${seed}|gait`);
  return new Gait({ ease: (hash % 1000) / 1000, leftFirst: (hash >> 10) % 2 === 0 }, hipHeight);
}
