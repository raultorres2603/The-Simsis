import * as THREE from 'three';
import { bodySolids } from './bodySolids';

/**
 * What the joints of a shipped body really do once every layer has run (TASK-099): angles read from the posed
 * bones, never from what the solvers were asked for.
 */

export type JointReading = Readonly<Record<string, number>>;

const SIDES = [
  ['Left', 1],
  ['Right', -1],
] as const;
const DOWN = new THREE.Vector3(0, -1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);
const degrees = THREE.MathUtils.radToDeg;
/**
 * Degrees of bend under which an elbow or a knee has no side that can be read: it is less than 6 cm out of the
 * line of the limb, and a few centimetres of the hand take it round.
 */
const LEAST_BEND = 25;

export interface Bend {
  /** From the shoulder to the hand, or from the hip to the foot. */
  readonly line: THREE.Vector3;
  /** The way the elbow or the knee is out of it. */
  readonly out: THREE.Vector3;
}

/** Degrees that an elbow or a knee went round its line, apart from how the whole limb moved. */
export function wentRound(before: Bend, now: Bend): number {
  const swing = new THREE.Quaternion().setFromUnitVectors(before.line, now.line);
  return degrees(before.out.clone().applyQuaternion(swing).angleTo(now.out));
}

export interface JointAudit {
  read(): JointReading;
  /** Which way an elbow or a knee points, around the line from its root to its end. Null when it is straight. */
  bendOf(side: 'Left' | 'Right', limb: 'arm' | 'leg'): Bend | null;
  /** The deepest of the joints of both hands in the head and in the trunk, in metres. */
  handDepth(): { readonly head: number; readonly trunk: number };
}

/** The deepest of some points in the solids of the head and of the trunk, in metres. */
function depthIn(volumes: ReturnType<typeof bodySolids>, points: readonly THREE.Vector3[]) {
  const deep = { head: 0, trunk: 0 };
  for (const { bone, centre, half } of volumes) {
    const inverse = bone.matrixWorld.clone().invert();
    const scale = new THREE.Vector3().setFromMatrixScale(bone.matrixWorld).x;
    const part = bone.name.endsWith('Head') ? 'head' : 'trunk';
    for (const point of points) {
      const share = point.clone().applyMatrix4(inverse).sub(centre).divide(half).length();
      if (share >= 1) continue;
      const depth = (1 - share) * Math.min(half.x, half.y, half.z) * scale;
      deep[part] = Math.max(deep[part], depth);
    }
  }
  return deep;
}

/**
 * Call at rest, before any animation. It reads the world matrices as they are, so update them after each change:
 * to walk up the bones in each reading made the test of every action several times slower.
 */
export function createJointAudit(root: THREE.Object3D): JointAudit {
  root.updateWorldMatrix(true, true);
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((node) => {
    if (!bones.has(node.name)) bones.set(node.name, node);
  });
  const bone = (name: string) => bones.get(`mixamorig${name}`)!;
  const unused = new THREE.Vector3();
  const worldTurn = (name: string): THREE.Quaternion => {
    const turn = new THREE.Quaternion();
    bone(name).matrixWorld.decompose(unused, turn, new THREE.Vector3());
    return turn;
  };
  const rootInverse = root.getWorldQuaternion(new THREE.Quaternion()).invert();
  const rest = new Map<string, THREE.Quaternion>();
  const turnOf = (name: string): THREE.Quaternion => worldTurn(name).multiply(rest.get(name)!);
  for (const name of [
    ...['Hips', 'Spine2', 'Head'],
    ...SIDES.flatMap(([side]) => ['Arm', 'UpLeg', 'Hand'].map((part) => side + part)),
  ]) {
    rest.set(name, worldTurn(name).premultiply(rootInverse).invert());
  }
  const at = (name: string) => new THREE.Vector3().setFromMatrixPosition(bone(name).matrixWorld);
  const way = (from: string, to: string) => at(to).sub(at(from)).normalize();
  /** The frame of each hand at rest: fingers, palm and thumb side. */
  const hands = new Map(
    SIDES.map(([side, sign]) => {
      const fingers = way(`${side}Hand`, `${side}HandMiddle1`);
      const thumb = way(`${side}HandPinky1`, `${side}HandIndex1`);
      thumb.addScaledVector(fingers, -thumb.dot(fingers)).normalize();
      const palm = thumb
        .clone()
        .cross(fingers)
        .multiplyScalar(sign * -1)
        .normalize();
      return [side, { fingers, thumb, palm }] as const;
    }),
  );
  const volumes = bodySolids(root);

  const armOf = (side: 'Left' | 'Right', sign: number): Record<string, number> => {
    const chest = turnOf('Spine2').invert();
    const upper = way(`${side}Arm`, `${side}ForeArm`).applyQuaternion(chest);
    const fore = way(`${side}ForeArm`, `${side}Hand`).applyQuaternion(chest);
    const elevation = degrees(upper.angleTo(DOWN));
    const flat = Math.hypot(upper.x, upper.z);
    const elbow = degrees(upper.angleTo(fore));
    const found: Record<string, number> = {
      raise: elevation,
      behind: flat < 0.05 ? 0 : (-upper.z / flat) * elevation,
      elbow,
    };
    if (elbow > LEAST_BEND) {
      const neutral = AHEAD.clone().applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(DOWN, upper),
      );
      const cross = neutral.clone().cross(fore).dot(upper);
      found.armTwist = sign * degrees(Math.atan2(cross, neutral.dot(fore)));
    }
    const hand = hands.get(side)!;
    const turn = turnOf(`${side}Hand`).invert();
    const back = way(`${side}ForeArm`, `${side}Hand`).applyQuaternion(turn);
    found.wristBend = degrees(Math.atan2(back.dot(hand.palm), back.dot(hand.fingers)));
    found.wristSide = degrees(Math.asin(THREE.MathUtils.clamp(back.dot(hand.thumb), -1, 1)));
    return found;
  };

  const legOf = (side: 'Left' | 'Right', sign: number): Record<string, number> => {
    const pelvis = turnOf('Hips').invert();
    const thigh = way(`${side}UpLeg`, `${side}Leg`).applyQuaternion(pelvis);
    const shin = way(`${side}Leg`, `${side}Foot`).applyQuaternion(pelvis);
    return {
      hip: degrees(Math.atan2(thigh.z, -thigh.y)),
      hipSide: sign * degrees(Math.asin(THREE.MathUtils.clamp(thigh.x, -1, 1))),
      // Below zero it is bent the wrong way.
      knee: degrees(thigh.angleTo(shin)) * (thigh.clone().cross(shin).x < -0.02 ? -1 : 1),
    };
  };

  const headTurn = (): number => {
    const face = AHEAD.clone().applyQuaternion(turnOf('Spine2').invert().multiply(turnOf('Head')));
    return degrees(Math.atan2(face.x, face.z));
  };

  return {
    read() {
      const found: Record<string, number> = { headTurn: headTurn() };
      for (const [side, sign] of SIDES) {
        const joints = { ...armOf(side, sign), ...legOf(side, sign) };
        for (const [name, value] of Object.entries(joints)) found[`${name}${side}`] = value;
      }
      return found;
    },
    bendOf(side, limb) {
      const [top, middle, end] =
        limb === 'arm' ? ['Arm', 'ForeArm', 'Hand'] : ['UpLeg', 'Leg', 'Foot'];
      const from = at(side + top);
      const line = at(side + end)
        .sub(from)
        .normalize();
      const out = at(side + middle).sub(from);
      out.addScaledVector(line, -out.dot(line));
      if (out.length() < 0.05) return null;
      const frame = turnOf(limb === 'arm' ? 'Spine2' : 'Hips').invert();
      return { line: line.applyQuaternion(frame), out: out.normalize().applyQuaternion(frame) };
    },
    handDepth: () =>
      depthIn(
        volumes,
        SIDES.flatMap(([side]) =>
          ['Hand', 'HandIndex1', 'HandMiddle1', 'HandPinky1'].map((joint) => at(side + joint)),
        ),
      ),
  };
}
