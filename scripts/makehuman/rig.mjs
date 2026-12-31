// Re-targets the game's original Mixamo skeletons onto a MakeHuman body (TASK-062).
//
// The node names, hierarchy and rest rotations stay exactly those the animation clips were
// authored for; only the joint positions change. The MakeHuman mesh keeps its relaxed A-pose, so
// the inverse bind matrix of each limb bone also carries the rotation between the two bind poses.
export const THREE = await import(
  new URL('../../apps/web/node_modules/three/build/three.module.js', import.meta.url).href
);

export const PREFIX = 'mixamorig:';
const HELPER = '_$AssimpFbx$_';
/** Degrees. */
const SHOULDER_LIFT = 3;

/** Fit the two shipped A-poses in cm. Anchor to the elbow so re-binding is idempotent. */
export function positionShoulders(measured, sex) {
  // Inward and upward offsets from the elbow to the centre of the deltoid in the joint maps.
  const [inward, upward] = sex === 'male' ? [18.5, 21.4] : [16.6, 19.35];
  for (const side of ['Left', 'Right']) {
    const [x, y] = measured[PREFIX + side + 'ForeArm'].head;
    const arm = measured[PREFIX + side + 'Arm'].head;
    arm[0] = x - Math.sign(x) * inward;
    arm[1] = y + upward;
  }
}
const short = (name) => name.replace(PREFIX, '');

/** Bone → the child joint that gives its direction. */
const AIM = new Map();
for (const side of ['Left', 'Right']) {
  AIM.set(`${side}Arm`, `${side}ForeArm`);
  AIM.set(`${side}ForeArm`, `${side}Hand`);
  AIM.set(`${side}UpLeg`, `${side}Leg`);
  AIM.set(`${side}Leg`, `${side}Foot`);
  for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) {
    for (const n of [1, 2, 3]) AIM.set(`${side}Hand${finger}${n}`, `${side}Hand${finger}${n + 1}`);
  }
}

function frame(aim, across) {
  const y = aim.clone().normalize();
  const z = new THREE.Vector3().crossVectors(across, y).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Matrix4().makeBasis(x, y, z);
}

/**
 * @param rig one entry of rigs.json
 * @param measured MakeHuman bones: name → { head, tail } in metres, Y up
 * @param scale bind units per metre
 */
export function solveRig(rig, measured, scale) {
  // Rest pose of the original skeleton.
  const sourceWorld = rig.nodes.map(() => null);
  rig.nodes.forEach((node, i) => {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...node.t),
      new THREE.Quaternion(...node.r),
      new THREE.Vector3(1, 1, 1),
    );
    sourceWorld[i] = node.parent < 0 ? local : sourceWorld[node.parent].clone().multiply(local);
  });
  const isBone = (node) => node.name.startsWith(PREFIX) && !node.name.includes(HELPER);
  const indexOf = new Map(rig.nodes.map((node, i) => [node.name, i]));
  const sourceAt = (bone) =>
    new THREE.Vector3().setFromMatrixPosition(sourceWorld[indexOf.get(PREFIX + bone)]);
  const rest = rig.nodes.map((_, i) =>
    new THREE.Quaternion().setFromRotationMatrix(sourceWorld[i]),
  );
  const parentBone = rig.nodes.map((node) => {
    let p = node.parent;
    while (p >= 0 && !isBone(rig.nodes[p])) p = rig.nodes[p].parent;
    return p;
  });

  // Joint targets. End nodes MakeHuman lacks take the tail of their parent bone.
  const target = new Map();
  const vec = (values) => new THREE.Vector3(...values).multiplyScalar(scale);
  rig.nodes.forEach((node, i) => {
    if (!isBone(node)) return;
    const own = measured[node.name];
    if (own) target.set(i, vec(own.head));
    else {
      const p = parentBone[i];
      const parent = measured[rig.nodes[p].name];
      if (parent && !/Eye$/.test(node.name)) target.set(i, vec(parent.tail));
      else {
        // The eye joints: nothing is skinned to them, they only keep the hierarchy whole.
        const ratio = (measured[`${PREFIX}Hips`].head[1] * scale) / sourceAt('Hips').y;
        const offset = new THREE.Vector3()
          .setFromMatrixPosition(sourceWorld[i])
          .sub(new THREE.Vector3().setFromMatrixPosition(sourceWorld[p]));
        target.set(i, target.get(p).clone().addScaledVector(offset, ratio));
      }
    }
  });
  const targetAt = (bone) => target.get(indexOf.get(PREFIX + bone)).clone();

  // Rotation from the original bind pose to the MakeHuman bind pose, per bone.
  const delta = new Map();
  rig.nodes.forEach((node, i) => {
    if (!isBone(node)) return;
    const name = short(node.name);
    const inherited = delta.get(parentBone[i]) ?? new THREE.Quaternion();
    const side = name.startsWith('Left') ? 'Left' : 'Right';
    if (AIM.has(name)) {
      const child = AIM.get(name);
      const from = sourceAt(child).sub(sourceAt(name)).normalize().applyQuaternion(inherited);
      const to = targetAt(child).sub(targetAt(name)).normalize();
      delta.set(i, new THREE.Quaternion().setFromUnitVectors(from, to).multiply(inherited));
    } else if (/^(Left|Right)Hand$/.test(name)) {
      const basis = (at) =>
        frame(
          at(`${side}HandMiddle1`).sub(at(name)),
          at(`${side}HandIndex1`).sub(at(`${side}HandPinky1`)),
        );
      const turn = basis(targetAt).multiply(basis(sourceAt).invert());
      delta.set(i, new THREE.Quaternion().setFromRotationMatrix(turn));
    } else if (/Foot$/.test(name)) {
      const heading = (at) => {
        const d = at(`${side}ToeBase`).sub(at(name));
        return Math.atan2(d.x, d.z);
      };
      const yaw = heading(targetAt) - heading(sourceAt);
      delta.set(i, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    } else if (/(ToeBase|Toe_End|Hand.*4)$/.test(name)) {
      delta.set(i, inherited.clone());
    } else if (/Shoulder$/.test(name)) {
      // The clips were authored on a T-pose body with low collarbones. MakeHuman's are raised, so
      // its bind pose counts as lifted by this much: the shoulders then settle into a natural slope.
      const lift = THREE.MathUtils.degToRad(SHOULDER_LIFT * (side === 'Left' ? 1 : -1));
      delta.set(i, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), lift));
    } else {
      // Torso and head: both bind poses are upright.
      delta.set(i, new THREE.Quaternion());
    }
  });

  const nodes = rig.nodes.map((node) => ({ ...node, t: [0, 0, 0] }));
  rig.nodes.forEach((node, i) => {
    if (!isBone(node)) return;
    const p = parentBone[i];
    // The helper directly under the parent bone carries the whole offset.
    let carrier = i;
    while (rig.nodes[carrier].parent !== p && rig.nodes[carrier].parent >= 0) {
      const up = rig.nodes[carrier].parent;
      if (isBone(rig.nodes[up]) || !rig.nodes[up].name.startsWith(PREFIX)) break;
      carrier = up;
    }
    const offset = target.get(i).clone();
    if (p >= 0) {
      const frameRotation = delta.get(p).clone().multiply(rest[p]);
      offset.sub(target.get(p)).applyQuaternion(frameRotation.invert());
    }
    nodes[carrier].t = offset.toArray();
  });

  const inverseBind = rig.joints.flatMap((name) => {
    const i = indexOf.get(name);
    const bind = new THREE.Matrix4().compose(
      target.get(i),
      delta.get(i).clone().multiply(rest[i]),
      new THREE.Vector3(1, 1, 1),
    );
    return bind.invert().toArray();
  });
  /** Turn from the authored rest pose to the bind pose, by node name. */
  const turns = new Map([...delta].map(([i, turn]) => [rig.nodes[i].name, turn]));
  return { nodes, joints: rig.joints, inverseBind, turns };
}
