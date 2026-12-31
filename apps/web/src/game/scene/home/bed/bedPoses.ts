import { SEATING_DEFINITIONS, getSeatPose, type InteractableObject } from '@the-simsis/game-config';
import * as THREE from 'three';
import { blanketSize, closedEdge, openEdge, type BedKind } from '../../bedding/blanketShape';
import { ramp } from '../delivery/jobTimeline';
import {
  arm,
  bent,
  facing,
  leg,
  mixBody,
  type BedBody,
  type Triple,
  type Windows,
} from './bedBody';

/**
 * What the body does from the edge of the bed to sleep (TASK-098), in the frame of the bed: x to the foot, y up and
 * z to the side they get in by. Lying on the back, the left is the far side. Getting up is the same, backwards.
 */

/** Where the hips are along the bed, so that the head is in the middle of the pillow and the feet fit. */
const HIPS_X = -0.1;
/** Metres from the middle of the body to where the far blanket is out of its way. */
const ROOM = 0.33;
/** Height of a wrist whose palm is on the mattress, and of one that the arm stands on: it only bends so far. */
const PALM_DOWN = 0.05;
const PROP_DOWN = 0.115;

const X_AWAY: Triple = [1, 0, 0];
const TO_HEAD: Triple = [-1, 0, 0];
const UP: Triple = [0, 1, 0];
const DOWN: Triple = [0, -1, 0];

/** Seconds of each posture and of the way to the next one. */
const NIGHT = [
  ['back', 38],
  ['near', 55],
  ['back', 32],
  ['far', 60],
] as const;
type Posture = (typeof NIGHT)[number][0];
const NIGHT_SECONDS = NIGHT.reduce((sum, [, seconds]) => sum + seconds, 0);
export const TURN_SECONDS = 6;
/** They fall asleep first. */
const BREATH = { seconds: 4.4, chest: 0.014, ribs: 0.009 } as const;

/** Turning over: the head first, and the legs when the hips have gone. */
const TURNING: Windows = {
  head: [0, 0.55],
  leftHand: [0, 0.6],
  rightHand: [0.05, 0.65],
  chest: [0.08, 0.7],
  pelvis: [0.2, 0.85],
  hips: [0.15, 0.85],
  left: [0.25, 0.95],
  right: [0.35, 1],
  hop: 0.012,
  lift: 0.02,
  raise: 0.05,
};

/** What moves while they pull the blanket over themselves, as shares of it. */
const COVER = { reach: 0.24, pull: 0.72 } as const;
/** Along the bed, from 0 to 1, where the hands are; the rest of the edge comes later. */
const HANDS_AT = 0.15;
const LAG = 0.16;
/** Of getting up, the share in which who sleeps turns on the back. */
const WAKING = 0.3;

export interface SleepMoment {
  readonly body: BedBody;
  /** How much wider the ribs are, in metres. */
  readonly breath: number;
  readonly isTurning: boolean;
}

export class BedPoses {
  private readonly stand: BedBody;
  private readonly bow: BedBody;
  private readonly sitting: BedBody;
  private readonly over: BedBody;
  private readonly along: BedBody;
  private readonly flat: BedBody;
  private readonly postures: Readonly<Record<Posture, BedBody>>;
  private readonly surface: number;
  private readonly half: number;
  /** Across the bed, where they lie. */
  readonly lies: number;
  private readonly edges: { readonly open: number; readonly closed: number };

  constructor(
    readonly kind: BedKind,
    bed: InteractableObject,
    seatIndex: number,
  ) {
    const { halfDepth, surfaceHeight } = SEATING_DEFINITIONS[kind];
    const { approach } = getSeatPose(bed, seatIndex, 'sleep')!;
    const [dx, dz] = [approach.x - bed.position.x, approach.z - bed.position.z];
    const [sin, cos] = [Math.sin(bed.rotation), Math.cos(bed.rotation)];
    const at = { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
    const size = blanketSize(kind, 'low');
    this.surface = surfaceHeight;
    this.half = halfDepth;
    this.edges = { open: openEdge(size), closed: closedEdge(size) };
    this.lies = this.edges.open + ROOM;
    this.stand = this.standing(at, 0.965, at.z, 0);
    this.bow = this.standing(at, 0.8, halfDepth + 0.02, 0.62);
    this.sitting = this.onEdge(at);
    this.over = this.swinging(at);
    this.along = this.sittingAlong();
    this.flat = this.onBack(false);
    this.postures = { back: this.onBack(true), near: this.onSide(1), far: this.onSide(-1) };
  }

  // -------------------------------------------------------------------------
  // The poses
  // -------------------------------------------------------------------------

  private standing(at: { x: number; z: number }, y: number, z: number, lean: number): BedBody {
    const turn = facing([0, 0, 1], UP);
    const low = (0.965 - y) * 0.75;
    const hand = (side: 1 | -1) =>
      arm({
        wrist: [at.x + side * 0.25, 0.8 - low, z + 0.04 + lean * 0.16],
        fingers: [0, -1, 0.15],
        palm: [-side, 0, 0],
        pole: [side * 0.3, 0, -1],
      });
    return {
      hips: new THREE.Vector3(at.x, y, z),
      pelvis: bent(turn, lean * 0.6),
      chest: bent(turn, lean),
      head: bent(turn, lean * 0.6),
      legs: this.feetDown(at),
      arms: { left: hand(1), right: hand(-1) },
    };
  }

  private feetDown(at: { x: number; z: number }): BedBody['legs'] {
    const flat = facing([0, 0, 1], UP);
    return {
      left: leg([at.x + 0.11, 0.073, at.z], flat, [0.12, 0.3, 1]),
      right: leg([at.x - 0.11, 0.073, at.z], flat, [-0.12, 0.3, 1]),
    };
  }

  private onEdge(at: { x: number; z: number }): BedBody {
    const turn = facing([0, 0, 1], UP);
    const z = this.half - 0.2;
    const hand = (side: 1 | -1) =>
      arm({
        wrist: [at.x + side * 0.3, this.surface + PROP_DOWN, z - 0.04],
        fingers: [side * 0.35, 0, 0.9],
        palm: DOWN,
        pole: [side * 0.6, 0.2, -1],
      });
    return {
      hips: new THREE.Vector3(at.x, this.surface + 0.108, z),
      pelvis: bent(turn, -0.05),
      chest: bent(turn, 0.1),
      head: bent(turn, 0.12),
      legs: this.feetDown(at),
      arms: { left: hand(1), right: hand(-1) },
    };
  }

  /** Half round, with the legs over the edge. */
  private swinging(at: { x: number; z: number }): BedBody {
    const turn = facing([0.75, 0, 0.66], UP);
    const y = this.surface + 0.25;
    const z = (this.half - 0.2 + this.lies) / 2;
    const toes = facing([0.6, 0.6, 0.5], [-0.45, 0.8, -0.4]);
    return {
      hips: new THREE.Vector3(at.x * 0.5 + HIPS_X * 0.5, this.surface + 0.115, z),
      pelvis: bent(turn, -0.28),
      chest: bent(turn, -0.2),
      head: bent(turn, 0.08),
      legs: {
        left: leg([at.x + 0.52, y, this.half - 0.06], toes, [0.5, 1, 0.3]),
        right: leg([at.x + 0.36, y, this.half + 0.1], toes, [0.5, 1, 0.5]),
      },
      arms: {
        left: this.propped(-0.04, this.lies - 0.1),
        right: this.propped(-0.3, Math.min(this.half - 0.08, z + 0.24)),
      },
    };
  }

  /** A hand behind the hips, on the mattress. */
  private propped(x: number, z: number) {
    const side = Math.sign(z - this.lies);
    return arm({
      wrist: [HIPS_X - 0.2 + x * 0.4, this.surface + PROP_DOWN, z],
      fingers: [-0.7, 0.02, side * 0.6],
      palm: DOWN,
      pole: [-1, 0.4, side * 0.5],
    });
  }

  /** Relaxed feet of who lies on the back. */
  private feetUp(apart: number): BedBody['legs'] {
    const y = this.surface + 0.058;
    const foot = (side: 1 | -1) =>
      leg(
        [HIPS_X + 0.885, y, this.lies + side * apart],
        facing([0.5, 0.82, side * 0.28], [-0.85, 0.5, 0]),
        [0, 1, side * 0.35],
      );
    return { left: foot(-1), right: foot(1) };
  }

  private sittingAlong(): BedBody {
    const turn = facing(X_AWAY, UP);
    return {
      hips: new THREE.Vector3(HIPS_X, this.surface + 0.112, this.lies),
      pelvis: bent(turn, -0.35),
      chest: bent(turn, -0.3),
      head: bent(turn, 0.02),
      legs: this.feetUp(0.1),
      arms: {
        left: this.propped(-0.1, this.lies - 0.2),
        right: this.propped(-0.1, this.lies + 0.24),
      },
    };
  }

  private onBack(isAsleep: boolean): BedBody {
    const turn = facing(UP, TO_HEAD);
    const { lies, surface } = this;
    const beside = (side: 1 | -1) =>
      arm({
        wrist: [HIPS_X + 0.03, surface + PALM_DOWN, lies + side * 0.265],
        fingers: [1, -0.05, side * 0.08],
        palm: [0, -1, 0],
        pole: [0.2, -0.3, side],
      });
    const onBelly = arm({
      wrist: [HIPS_X - 0.13, surface + 0.262, lies - 0.12],
      fingers: [0.25, -0.12, 1],
      palm: [0, -1, -0.1],
      pole: [0.5, -0.4, -1],
    });
    return {
      hips: new THREE.Vector3(HIPS_X, surface + 0.103, lies),
      pelvis: bent(turn, -0.1),
      chest: bent(turn, 0.02),
      head: bent(turn, isAsleep ? 0.2 : 0.3, isAsleep ? -0.22 : 0),
      legs: this.feetUp(0.12),
      arms: { left: isAsleep ? onBelly : beside(-1), right: beside(1) },
    };
  }

  /** Looking to the near side, 1, or to the far one, -1. */
  private onSide(looks: 1 | -1): BedBody {
    const { surface } = this;
    const turn = facing([0, 0, looks], TO_HEAD);
    const z = this.lies - looks * 0.09;
    const x = HIPS_X;
    const toes = facing([0.5, 0, looks * 0.85], [-0.85, 0, looks * 0.5]);
    const low = {
      leg: leg([x + 0.84, surface + 0.052, z + looks * 0.01], toes, [0, 0, looks]),
      arm: arm({
        wrist: [x - 0.42, surface + 0.045, z + looks * 0.27],
        fingers: [-0.75, 0, looks * 0.5],
        palm: UP,
        pole: [0.8, 0, looks * 0.6],
        curl: 0.4,
      }),
    };
    const high = {
      leg: leg([x + 0.7, surface + 0.085, z + looks * 0.13], toes, [0, -0.12, looks]),
      arm: arm({
        wrist: [x - 0.2, surface + PALM_DOWN + 0.01, z + looks * 0.32],
        fingers: [-0.6, -0.1, looks * 0.7],
        palm: DOWN,
        pole: [0.8, 0.5, looks * 0.2],
      }),
    };
    const isLeftUp = looks === 1;
    const sideways = (by: number) => bent(turn, by, 0, 0);
    return {
      hips: new THREE.Vector3(x, surface + 0.158, z),
      pelvis: sideways(0.06),
      chest: sideways(0.12),
      head: sideways(0.16),
      legs: isLeftUp ? { left: high.leg, right: low.leg } : { left: low.leg, right: high.leg },
      arms: isLeftUp ? { left: high.arm, right: low.arm } : { left: low.arm, right: high.arm },
    };
  }

  /** On the back, with both hands at the loose edge of the blanket when it is at `z`. */
  private holding(z: number): BedBody {
    const { flat, lies, surface, half } = this;
    const over = (at: number) =>
      surface +
      Math.max(PALM_DOWN, 0.07 + 0.21 * Math.sqrt(Math.max(0, 1 - ((at - lies) / 0.32) ** 2)));
    // The far hand stays over the chest when the other one takes the edge to its side.
    const left = Math.min(z, lies + 0.02);
    const right = Math.min(z, half - 0.05);
    const across = ramp(right, lies - 0.05, half - 0.1);
    const hold = (x: number, at: number, fingers: Triple, pole: Triple) =>
      arm({ wrist: [x, over(at), at - fingers[2] * 0.09], fingers, palm: DOWN, pole, curl: 0.55 });
    const turn = 0.42 * (1 - ramp(z, this.edges.open, lies + 0.15));
    return {
      ...flat,
      chest: bent(flat.chest, 0.06, turn),
      head: bent(flat.head, 0.05, turn * 0.7),
      arms: {
        left: hold(
          HIPS_X - 0.3,
          left,
          [0.3, -0.15, -0.6 + 1.2 * ramp(left, this.edges.open, lies)],
          [0.8, 0.9, -0.5],
        ),
        right: hold(
          HIPS_X - 0.14,
          right,
          [0.35 + 0.5 * across, -0.15, -0.8 + 1.1 * across],
          [0.8, 0.6, 1],
        ),
      },
    };
  }

  // -------------------------------------------------------------------------
  // The movements, each from 0 to 1
  // -------------------------------------------------------------------------

  sit(t: number): BedBody {
    const down = mixBody(this.stand, this.bow, t / 0.55);
    return mixBody(down, this.sitting, (t - 0.4) / 0.6, { chest: [0.15, 1], head: [0.1, 1] });
  }

  legsUp(t: number): BedBody {
    // The head looks first, and the hips take the chest with them.
    const over = mixBody(this.sitting, this.over, t / 0.4, {
      pelvis: [0, 0.8],
      chest: [0.2, 1],
      head: [0, 0.7],
      left: [0, 0.7],
      right: [0.25, 1],
      leftHand: [0.1, 0.7],
      rightHand: [0, 0.8],
      hop: 0.02,
      lift: 0.12,
      raise: 0.03,
    });
    const along = mixBody(over, this.along, (t - 0.32) / 0.34, {
      pelvis: [0, 0.75],
      chest: [0.25, 1],
      head: [0.05, 0.8],
      left: [0, 0.75],
      right: [0.2, 1],
      hop: 0.015,
      lift: 0.05,
      raise: 0.03,
    });
    return mixBody(along, this.flat, (t - 0.62) / 0.38, {
      pelvis: [0, 0.8],
      chest: [0.05, 0.95],
      head: [0.15, 1],
      leftHand: [0.25, 1],
      rightHand: [0.3, 1],
    });
  }

  cover(t: number): BedBody {
    const held = this.holding(this.edgeAt(t, HANDS_AT));
    const taken = mixBody(this.flat, held, t / COVER.reach, { raise: 0.06 });
    return mixBody(taken, this.postures.back, (t - COVER.pull) / (1 - COVER.pull), {
      leftHand: [0, 0.8],
      rightHand: [0.1, 1],
    });
  }

  /** From however they slept. */
  uncover(t: number, asleep: BedBody): BedBody {
    if (t < WAKING) return mixBody(asleep, this.postures.back, t / WAKING, TURNING);
    return this.cover(1 - (t - WAKING) / (1 - WAKING));
  }

  /** `seconds` since they fell asleep: everybody sees the same night. */
  asleep(seconds: number): SleepMoment {
    let at = seconds % NIGHT_SECONDS;
    let index = 0;
    while (at >= NIGHT[index]![1]) {
      at -= NIGHT[index]![1];
      index += 1;
    }
    const [posture, length] = NIGHT[index]!;
    const next = NIGHT[(index + 1) % NIGHT.length]![0];
    const turn = (at - (length - TURN_SECONDS)) / TURN_SECONDS;
    const body = mixBody(this.postures[posture], this.postures[next], turn, TURNING);
    // It begins with the breath out, where the last movement left the chest.
    const breath = (1 - Math.cos((seconds * Math.PI * 2) / BREATH.seconds)) / 2;
    return {
      body: { ...body, chest: bent(body.chest, -breath * BREATH.chest) },
      breath: breath * BREATH.ribs,
      isTurning: turn > 0,
    };
  }

  // -------------------------------------------------------------------------
  // The loose edge of the blanket, across the bed
  // -------------------------------------------------------------------------

  /** While it is pulled over the body; `column` goes from the head of the blanket, 0, to its foot. */
  edgeAt(t: number, column: number): number {
    const lag = Math.abs(column - HANDS_AT) * LAG;
    return this.edge(ramp(t, COVER.reach + lag, COVER.pull + lag));
  }

  edgeUncovering(t: number, column: number): number {
    return this.edgeAt(1 - Math.max(0, t - WAKING) / (1 - WAKING), column);
  }

  /** While somebody who stands beside the bed opens it, or closes it with `t` backwards. */
  edgeOpening(t: number, column: number): number {
    const lag = Math.abs(column - 0.4) * LAG;
    return this.edge(1 - ramp(t, 0.22 + lag, 0.76 + lag));
  }

  private edge(share: number): number {
    const { open, closed } = this.edges;
    return open + (closed - open) * share;
  }
}
