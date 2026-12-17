import * as THREE from 'three';
import { analyzeBodyRig, jointOf } from './bodyRig';
import { measureFace, type FaceShape } from './facialHair';

const heads = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const fitted = new WeakSet<THREE.BufferGeometry>();

/** Local corrections in bind space, in metres relative to the head joint. */
function contour(x: number, y: number, z: number, face: FaceShape): number {
  const lowerFace = face.noseY - face.chinY;
  const u = (face.noseY - y) / lowerFace;
  const bell = (value: number, radius: number) => Math.exp(-((value / radius) ** 2));
  const front = THREE.MathUtils.smoothstep(z, face.noseZ - 0.073, face.noseZ - 0.024);
  const nose = -0.0035 * bell(x, 0.016) * bell(u, 0.25);
  const cheek = 0.0018 * bell(Math.abs(x) - 0.036, 0.014) * bell(u - 0.17, 0.35);
  const chin = 0.0025 * bell(x, 0.028) * bell(u - 0.87, 0.22);
  return front * (nose + cheek + chin);
}

/**
 * Refines the authored skin without moving bones, UV seams or separate eye
 * meshes. The same smooth displacement is applied on both sides of UV seams.
 * Transform the authored normals by the inverse transpose of that deformation.
 */
export function refineCharacterHead(scene: THREE.Object3D): void {
  const rig = analyzeBodyRig(scene);
  const skin = rig?.parts.get('skin');
  if (!rig || !skin) return;

  const source = skin.geometry;
  if (fitted.has(source)) return;
  let geometry = heads.get(source);
  if (!geometry) {
    const face = measureFace(rig);
    const originalNormals = source.getAttribute('normal');
    if (!face || !originalNormals) return;
    geometry = source.clone();
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const head = jointOf(rig, 'Head');
    const point = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const units = rig.unitsPerMetre;
    const epsilon = 0.0001;
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).sub(head).divideScalar(units);
      const { x, y, z } = point;
      if (y < face.chinY - 0.025 || y > face.noseY + 0.025) continue;
      if (Math.abs(x) > 0.09 || z < face.noseZ - 0.074) continue;
      const offset = contour(x, y, z, face);
      const dx = (contour(x + epsilon, y, z, face) - offset) / epsilon;
      const dy = (contour(x, y + epsilon, z, face) - offset) / epsilon;
      const dz = (contour(x, y, z + epsilon, face) - offset) / epsilon;
      position.setZ(i, position.getZ(i) + offset * units);
      direction.fromBufferAttribute(originalNormals, i);
      const nz = direction.z / (1 + dz);
      direction.set(direction.x - nz * dx, direction.y - nz * dy, nz).normalize();
      normal.setXYZ(i, direction.x, direction.y, direction.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const derived = geometry;
    source.addEventListener('dispose', () => derived.dispose());
    heads.set(source, geometry);
    fitted.add(geometry);
  }
  skin.mesh.geometry = geometry;
}
