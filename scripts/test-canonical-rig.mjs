import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canonicalRig,
  corrections,
  foldHelpers,
  legacyRig,
  worldRotations,
} from './makehuman/canonical-rig.mjs';
import { io } from './makehuman/gltf-tools.mjs';
import { PREFIX, solveRig, THREE } from './makehuman/rig.mjs';

const BODIES = new URL('../apps/web/public/assets/makehuman/bodies/', import.meta.url);

async function bodyOf(sex) {
  const root = (
    await io.read(new URL(`${sex}.glb`, BODIES).pathname.replaceAll('%20', ' '))
  ).getRoot();
  const skin = root.listSkins()[0];
  const matrices = skin.getInverseBindMatrices().getArray();
  const names = skin.listJoints().map((joint) => joint.getName());
  const measured = Object.fromEntries(
    names.map((name, i) => {
      const bind = new THREE.Matrix4().fromArray(matrices, i * 16).invert();
      return [name, { head: new THREE.Vector3().setFromMatrixPosition(bind).toArray() }];
    }),
  );
  return { root, names, measured };
}

/** What each joint does to the skin: its pose times the inverse of its bind pose. */
function skinMatrices(solved, rotations) {
  const world = [];
  solved.nodes.forEach((node, i) => {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(...node.t),
      rotations[i],
      new THREE.Vector3(1, 1, 1),
    );
    world[i] = node.parent < 0 ? local : world[node.parent].clone().multiply(local);
  });
  return new Map(
    solved.joints.map((name, j) => {
      const node = solved.nodes.findIndex((other) => other.name === name);
      const inverse = new THREE.Matrix4().fromArray(solved.inverseBind, j * 16);
      return [name, world[node].clone().multiply(inverse)];
    }),
  );
}

for (const sex of ['male', 'female']) {
  test(`${sex}: a pose of the old skeleton bends the skin the same way on the canonical one`, async () => {
    const { measured } = await bodyOf(sex);
    const source = legacyRig(sex);
    const target = { ...canonicalRig(), joints: source.joints };
    let seed = 7;
    const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 0.9;
    const pose = source.nodes.map((node) => {
      const turn = new THREE.Quaternion(...node.r);
      return node.parent < 0 || node.name.includes('Eye')
        ? turn
        : turn.multiply(
            new THREE.Quaternion().setFromEuler(new THREE.Euler(random(), random(), random())),
          );
    });
    const before = solveRig(source, measured, 1);
    const after = solveRig(target, measured, 1);
    const correction = corrections(source, measured);
    const worldBefore = worldRotations(source.nodes, (_, i) => pose[i]);
    const worldAfter = target.nodes.map((node) => {
      const turn = correction.get(node.name);
      const from = source.nodes.findIndex((other) => other.name === node.name);
      return turn ? worldBefore[from].clone().multiply(turn) : new THREE.Quaternion();
    });
    const local = target.nodes.map((node, i) =>
      node.parent < 0
        ? worldAfter[i]
        : worldAfter[node.parent].clone().invert().multiply(worldAfter[i]),
    );
    const old = skinMatrices(before, pose);
    const now = skinMatrices(after, local);
    for (const [name, matrix] of now) {
      if (/Eye$/.test(name)) continue;
      const point = new THREE.Vector3(...measured[name].head).addScalar(3);
      const distance = point
        .clone()
        .applyMatrix4(matrix)
        .distanceTo(point.applyMatrix4(old.get(name)));
      assert.ok(distance < 0.02, `${name} is ${distance.toFixed(3)} cm away`);
    }
  });

  test(`${sex}: both upper arms fit adult proportions`, async () => {
    const { measured, root } = await bodyOf(sex);
    const height = Math.max(
      ...root
        .listMeshes()
        .filter((mesh) => ['Body', 'Face'].includes(mesh.getName()))
        .flatMap((mesh) =>
          mesh.listPrimitives().map((p) => p.getAttribute('POSITION').getMax([])[1]),
        ),
    );
    const reference = sex === 'male' ? 0.162 : 0.159;
    for (const side of ['Left', 'Right']) {
      const at = (name) => new THREE.Vector3(...measured[PREFIX + side + name].head);
      const upper = at('Arm').distanceTo(at('ForeArm'));
      const fore = at('ForeArm').distanceTo(at('Hand'));
      assert.ok(
        Math.abs(upper / height - reference) <= 0.01,
        `${side}: ${upper / height} of stature`,
      );
      assert.ok(upper > fore, `${side}: ${upper} vs ${fore} cm`);
    }
  });

  test(`${sex}: the shipped body has the canonical skeleton`, async () => {
    const { root, names } = await bodyOf(sex);
    const nodes = root.listNodes().map((node) => node.getName());
    assert.ok(!nodes.some((name) => name.includes('Assimp')), 'no helper nodes');
    const legacy = legacyRig(sex).joints;
    assert.deepEqual(
      names.slice(0, legacy.length),
      legacy,
      'garments index the joints by position',
    );
    for (const joint of ['LeftEye', 'RightEye', 'LeftArmTwist', 'RightForeArmTwist'])
      assert.ok(names.includes(PREFIX + joint), joint);
    const rest = new Map(foldHelpers(legacyRig('female')).nodes.map((node) => [node.name, node.r]));
    for (const node of root.listNodes()) {
      const r = rest.get(node.getName());
      if (!r || node.getMesh()) continue;
      const angle = new THREE.Quaternion(...r).angleTo(new THREE.Quaternion(...node.getRotation()));
      assert.ok(angle < 1e-3, `${node.getName()} rests like on the other body`);
    }
  });
}
