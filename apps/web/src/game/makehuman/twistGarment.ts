import type * as THREE from 'three';
import type { BodyRig } from '../wardrobe/bodyRig';
import { createTwistRig, splitTwist, type Point } from './twistWeights';

const done = new WeakSet<THREE.BufferGeometry>();

/**
 * Sleeves and gloves get the same share of the twist joints as the skin under them (TASK-089). The
 * weights of a file are changed once, when somebody first wears it.
 */
export function twistGarment(geometry: THREE.BufferGeometry, rig: BodyRig): void {
  if (done.has(geometry)) return;
  done.add(geometry);
  const names = rig.skeleton.bones.map((bone) => bone.name.replace(/^mixamorig:?/, ''));
  const points = new Map<string, Point>(
    [...rig.joints].map(([name, point]) => [name, [point.x, point.y, point.z]]),
  );
  const spans = createTwistRig(names, (name) => points.get(name));
  if (spans.length === 0) return;
  const position = geometry.getAttribute('position');
  const joint = geometry.getAttribute('skinIndex');
  const weight = geometry.getAttribute('skinWeight');
  let changed = false;
  for (let v = 0; v < position.count; v += 1) {
    const joints = [joint.getX(v), joint.getY(v), joint.getZ(v), joint.getW(v)];
    const weights = [weight.getX(v), weight.getY(v), weight.getZ(v), weight.getW(v)];
    const point: Point = [position.getX(v), position.getY(v), position.getZ(v)];
    if (!splitTwist(spans, point, joints, weights)) continue;
    joint.setXYZW(v, joints[0]!, joints[1]!, joints[2]!, joints[3]!);
    weight.setXYZW(v, weights[0]!, weights[1]!, weights[2]!, weights[3]!);
    changed = true;
  }
  if (!changed) return;
  joint.needsUpdate = true;
  weight.needsUpdate = true;
}
