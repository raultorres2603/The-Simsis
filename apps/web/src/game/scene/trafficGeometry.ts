/**
 * Pure motion helpers for the four decorative traffic cars.
 *
 * The plaza has no drivable vehicles: `DistantScene` animates four decorative
 * cars on fixed outer-road lanes from the shared render clock. This module
 * holds the lane definitions and the legacy motion formula so the production
 * renderer, the development probe, and the unit tests cannot drift apart.
 *
 * Geometry factories and material batch definitions live in the same module
 * once the procedural car model is available; motion is intentionally pure and
 * allocation-free so it can run from `useFrame` without React state.
 */

export type TrafficAxis = 'x' | 'z';

export interface TrafficCarDefinition {
  readonly id: string;
  readonly lane: number;
  readonly color: string;
  readonly axis: TrafficAxis;
  readonly direction: 1 | -1;
  readonly speed: number;
  readonly offset: number;
}

/** Legacy path constants: cars travel from -37 to +37 world units. */
export const TRAFFIC_PATH_LENGTH = 74;
export const TRAFFIC_PATH_HALF = 37;

/**
 * The original four lane/axis/direction/speed/offset definitions from
 * `DistantScene` prior to TASK-016. Values must not change: these define the
 * decorative traffic read and the screenshot alignment contract.
 */
export const TRAFFIC_DEFINITIONS: readonly TrafficCarDefinition[] = [
  {
    id: 'blue',
    lane: 17.6,
    color: '#5e8fb7',
    axis: 'x',
    direction: 1,
    speed: 3.6,
    offset: 14,
  },
  {
    id: 'coral',
    lane: 20.8,
    color: '#c96f5b',
    axis: 'x',
    direction: -1,
    speed: 2.9,
    offset: 42,
  },
  {
    id: 'gold',
    lane: 17.6,
    color: '#d6b45e',
    axis: 'z',
    direction: 1,
    speed: 3.2,
    offset: 30,
  },
  {
    id: 'sage',
    lane: 20.8,
    color: '#7a9e7e',
    axis: 'z',
    direction: -1,
    speed: 3.4,
    offset: 5,
  },
];

export interface TrafficTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotationY: number;
}

/** Legacy progress on the loop: `((elapsed * speed + offset) % 74) - 37`. */
export function trafficProgress(definition: TrafficCarDefinition, elapsedSeconds: number): number {
  return (
    ((elapsedSeconds * definition.speed + definition.offset) % TRAFFIC_PATH_LENGTH) -
    TRAFFIC_PATH_HALF
  );
}

/**
 * Samples the transform the original `Car` component wrote every frame.
 * Axis X drives along +X at `lane` on Z; axis Z drives along +Z at `lane` on X.
 */
export function sampleTrafficTransform(
  definition: TrafficCarDefinition,
  elapsedSeconds: number,
): TrafficTransform {
  const progress = trafficProgress(definition, elapsedSeconds);
  if (definition.axis === 'x') {
    return {
      x: progress * definition.direction,
      y: 0,
      z: definition.lane,
      rotationY: definition.direction > 0 ? 0 : Math.PI,
    };
  }
  return {
    x: definition.lane,
    y: 0,
    z: progress * definition.direction,
    rotationY: definition.direction > 0 ? -Math.PI / 2 : Math.PI / 2,
  };
}

export interface TrafficTransformSnapshot extends TrafficTransform {
  readonly id: string;
  readonly color: string;
}

/** Snapshot used by the development traffic-alignment contract. */
export function sampleTrafficSnapshot(elapsedSeconds: number): TrafficTransformSnapshot[] {
  return TRAFFIC_DEFINITIONS.map((definition) => ({
    id: definition.id,
    color: definition.color,
    ...sampleTrafficTransform(definition, elapsedSeconds),
  }));
}
