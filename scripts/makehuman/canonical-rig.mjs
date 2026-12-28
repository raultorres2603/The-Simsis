// The one skeleton of both bodies (TASK-089).
//
// The characters came with two Mixamo skeletons whose joints carried up to three helper nodes each
// (`X_$AssimpFbx$_PreRotation`...) and whose rest rotations differed by up to 22 degrees, so a clip
// made for one of them bent the other. The canonical skeleton is the woman's with every helper folded
// into its bone, plus the eyes and the twist joints. A clip is a set of local rotations on it, and it
// means the same on both bodies.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PREFIX, solveRig, THREE } from './rig.mjs';

const HELPER = '_$AssimpFbx$_';
const RIGS = JSON.parse(readFileSync(fileURLToPath(new URL('rigs.json', import.meta.url)), 'utf8'));

/** Joints that only the canonical skeleton has: they roll with the hand and against the shoulder. */
export const TWIST_JOINTS = [
  { name: 'LeftArmTwist', parent: 'LeftArm', towards: 'LeftForeArm', at: 0 },
  { name: 'LeftForeArmTwist', parent: 'LeftForeArm', towards: 'LeftHand', at: 0.5 },
  { name: 'RightArmTwist', parent: 'RightArm', towards: 'RightForeArm', at: 0 },
  { name: 'RightForeArmTwist', parent: 'RightForeArm', towards: 'RightHand', at: 0.5 },
];
export const EYE_JOINTS = ['LeftEye', 'RightEye'];

const isBone = (node) => node.name.startsWith(PREFIX) && !node.name.includes(HELPER);

/** World rotation of every node of a rig at rest, or in the pose `rotationOf` gives. */
export function worldRotations(nodes, rotationOf = (node) => new THREE.Quaternion(...node.r)) {
  const world = [];
  nodes.forEach((node, i) => {
    const local = rotationOf(node, i);
    world[i] = node.parent < 0 ? local.clone() : world[node.parent].clone().multiply(local);
  });
  return world;
}

/** Folds the helper nodes of one entry of `rigs.json` into their bones. */
export function foldHelpers(rig) {
  const world = [];
  rig.nodes.forEach((node, i) => {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...node.t),
      new THREE.Quaternion(...node.r),
      new THREE.Vector3(1, 1, 1),
    );
    world[i] = node.parent < 0 ? local : world[node.parent].clone().multiply(local);
  });
  const kept = rig.nodes.map((node, i) => i).filter((i) => i === 0 || isBone(rig.nodes[i]));
  const nodes = kept.map((i) => {
    let parent = rig.nodes[i].parent;
    while (parent > 0 && !kept.includes(parent)) parent = rig.nodes[parent].parent;
    const local = world[i].clone();
    if (parent >= 0) local.premultiply(world[parent].clone().invert());
    const [t, r] = [new THREE.Vector3(), new THREE.Quaternion()];
    local.decompose(t, r, new THREE.Vector3());
    return {
      name: rig.nodes[i].name,
      parent: kept.indexOf(parent),
      t: t.toArray(),
      r: r.toArray(),
    };
  });
  return { nodes, joints: rig.joints };
}

/** The canonical skeleton at rest, without the twist joints, which hang from finished bones. */
export function canonicalRig() {
  const rig = foldHelpers(RIGS.female);
  const head = rig.nodes.findIndex((node) => node.name === `${PREFIX}Head`);
  const upright = worldRotations(rig.nodes)[head].invert().toArray();
  for (const eye of EYE_JOINTS)
    if (!rig.nodes.some((node) => node.name === PREFIX + eye))
      rig.nodes.push({ name: PREFIX + eye, parent: head, t: [0, 0, 0], r: upright });
  return rig;
}

export const legacyRig = (sex) => RIGS[sex];

/**
 * Per bone: what turns its world rotation on an old skeleton into the one that bends the skin of the
 * body `measured` in the same way on the canonical skeleton.
 */
export function corrections(source, measured) {
  const target = canonicalRig();
  const rest = { source: worldRotations(source.nodes), target: worldRotations(target.nodes) };
  const turns = {
    source: solveRig(source, measured, 1).turns,
    target: solveRig(target, measured, 1).turns,
  };
  return new Map(
    target.nodes.flatMap((node, i) => {
      const from = source.nodes.findIndex((other) => other.name === node.name);
      if (from < 0 || !node.name.startsWith(PREFIX)) return [];
      const turn = rest.source[from]
        .clone()
        .invert()
        .multiply(turns.source.get(node.name).clone().invert())
        .multiply(turns.target.get(node.name))
        .multiply(rest.target[i]);
      return [[node.name, turn]];
    }),
  );
}
