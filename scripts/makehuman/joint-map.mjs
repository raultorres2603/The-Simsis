// Diagnostic only. Project the bind mesh, not the differently posed node hierarchy.
import { io, sharp } from './gltf-tools.mjs';
import { PREFIX, THREE } from './rig.mjs';

const views = [
  ([x, y]) => [250 + 4 * x, 720 - 4 * y],
  ([, y, z]) => [580 + 4 * z, 720 - 4 * y],
  ([x, , z]) => [250 + 4 * x, 790 + 4 * z],
];
const landmarks =
  /^(Neck|Head|Hips|(Left|Right)(Shoulder|Arm|ForeArm|Hand|Hand(Index|Middle|Pinky)1|UpLeg|Leg|Foot))$/;

function project(points, radius, fill) {
  return views
    .flatMap((view) =>
      points.map((point) => {
        const [x, y] = view(point);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="${fill}"/>`;
      }),
    )
    .join('');
}

for (const sex of ['male', 'female']) {
  const root = (await io.read(`apps/web/public/assets/makehuman/bodies/${sex}.glb`)).getRoot();
  const skin = root.listSkins()[0];
  const joints = [];
  skin.listJoints().forEach((joint, i) => {
    const name = joint.getName().replace(PREFIX, '');
    if (!landmarks.test(name)) return;
    const bind = new THREE.Matrix4()
      .fromArray(skin.getInverseBindMatrices().getElement(i, []))
      .invert();
    const point = new THREE.Vector3().setFromMatrixPosition(bind).toArray();
    console.log(sex, name, ...point.map((n) => n.toFixed(2)));
    joints.push(point);
  });
  const points = root
    .listMeshes()
    .filter((mesh) => ['Body', 'Face'].includes(mesh.getName()))
    .flatMap((mesh) =>
      mesh.listPrimitives().flatMap((primitive) => {
        const positions = primitive.getAttribute('POSITION');
        return Array.from({ length: positions.getCount() }, (_, i) => positions.getElement(i, []));
      }),
    );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="960"><rect width="100%" height="100%" fill="white"/>${project(points, 1.3, '#869baa')}${project(joints, 4, '#c93112')}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${process.argv[2]}/${sex}.png`);
}
