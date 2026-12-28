import * as THREE from 'three';
import { JOG_SPEED, WALK_SPEED } from '@the-simsis/game-config';
import { rampSpeed } from '../scene/locomotion';

/**
 * TASK-089, development only: walks a character the way the player's controller does and writes down
 * where its feet are, frame by frame. `scripts/gait-metrics.mjs` turns the samples into numbers. It
 * reads bones by name and nothing else, so an older build can be measured with the same file.
 */

export type GaitRoute = 'straight' | 'stops' | 'reverse' | 'corners' | 'speeds' | 'spin';
/** Faster than the game goes, to see the clips of a run. */
const SPRINT = 5.5;

export const GAIT_ROUTES: readonly GaitRoute[] = [
  'straight',
  'stops',
  'reverse',
  'corners',
  'speeds',
  'spin',
];

interface RoutePose {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  moving: boolean;
}

/** Heading in radians and wanted speed at a moment, before the controller's ramps. */
function wish(route: GaitRoute, t: number, cruise: number): { yaw: number; speed: number } {
  switch (route) {
    case 'straight':
      return { yaw: 0, speed: cruise };
    case 'stops':
      return { yaw: 0, speed: t % 4 < 2.2 ? cruise : 0 };
    case 'reverse':
      return { yaw: Math.floor(t / 1.8) % 2 === 0 ? 0 : Math.PI, speed: cruise };
    case 'corners':
      return { yaw: (Math.floor(t / 1.2) * Math.PI) / 2, speed: cruise };
    case 'speeds':
      return { yaw: 0, speed: [0, WALK_SPEED, JOG_SPEED, SPRINT][Math.floor(t / 2) % 4]! };
    case 'spin':
      return { yaw: [0, Math.PI / 2, -Math.PI / 2, Math.PI][Math.floor(t / 2) % 4]!, speed: 0 };
  }
}

/** Steps the same speed ramps and turning ease as the player. */
export function createRoute(route: GaitRoute, cruise: number) {
  const pose: RoutePose = { x: 0, z: 0, yaw: 0, speed: 0, moving: false };
  let clock = 0;
  let heading = 0;
  return (delta: number): RoutePose => {
    clock += delta;
    const wanted = wish(route, clock, cruise);
    if (wanted.speed > 0 || route === 'spin') heading = wanted.yaw;
    pose.speed = rampSpeed(pose.speed, wanted.speed, delta);
    pose.moving = pose.speed > 0.01;
    const difference = Math.atan2(Math.sin(heading - pose.yaw), Math.cos(heading - pose.yaw));
    pose.yaw += difference * Math.min(1, delta * 12);
    pose.x += Math.sin(heading) * pose.speed * delta;
    pose.z += Math.cos(heading) * pose.speed * delta;
    return pose;
  };
}

const TRACKED = [
  'LeftFoot',
  'LeftToeBase',
  'RightFoot',
  'RightToeBase',
  'Hips',
  'Spine2',
  'Head',
  'LeftLeg',
  'RightLeg',
  'LeftArm',
  'RightArm',
  'LeftForeArm',
  'RightForeArm',
  'LeftHand',
  'RightHand',
] as const;
const LIMIT = 3600;

interface GaitSample {
  readonly t: number;
  readonly root: readonly number[];
  readonly speed: number;
  readonly bones: Readonly<Record<string, readonly number[]>>;
}

/** Samples the first character of the scene after it has been posed. */
export function createGaitRecorder(scene: THREE.Object3D) {
  const samples: GaitSample[] = [];
  let bones: Map<string, THREE.Object3D> | null = null;
  let clock = 0;
  const point = new THREE.Vector3();
  const round = (value: number) => Math.round(value * 1e5) / 1e5;
  const find = (root: THREE.Object3D) => {
    const found = new Map<string, THREE.Object3D>();
    root.traverse((object) => {
      const name = object.name.replace(/^mixamorig:?/, '');
      if ((TRACKED as readonly string[]).includes(name) && !found.has(name))
        found.set(name, object);
    });
    return found.size === TRACKED.length ? found : null;
  };
  return {
    samples,
    step(delta: number, speed: number): void {
      const root = scene.getObjectByName('probe-character');
      if (!root) return;
      bones ??= find(root);
      if (!bones) return;
      clock += delta;
      root.updateMatrixWorld(true);
      const entry: Record<string, number[]> = {};
      for (const [name, bone] of bones) {
        point.setFromMatrixPosition(bone.matrixWorld);
        entry[name] = [round(point.x), round(point.y), round(point.z)];
      }
      const { x, z } = root.position;
      samples.push({
        t: round(clock),
        root: [round(x), round(z)],
        speed: round(speed),
        bones: entry,
      });
      if (samples.length > LIMIT) samples.shift();
    },
  };
}
