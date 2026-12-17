import * as THREE from 'three';
import { jointOf, type BodyRig } from './bodyRig';
import type { SkirtRest } from './garmentBuilder';
import { VerletCloth, type CapsuleCollider, type ClothSkin } from './verletCloth';

/**
 * TASK-059 skirt runtime: the Verlet hem of a skirt, pinned at the waist to
 * the hips bone and colliding with capsules on both thighs.
 *
 * When a thigh lifts far (sitting, a high knee) the rest target of the front
 * and side panels is blended toward that thigh, so the skirt drapes over the
 * lap instead of hanging through the legs as a tube. The blend is zero for
 * normal walking, which stays pure cloth.
 *
 * The cloth works in world metres. Its anchor is the exact rigid transform
 * the skinning applies to a vertex weighted fully to the hips
 * (`hips.matrixWorld · boneInverse · bindMatrix`), split into a unit-scale
 * rigid part (the anchor) and the bind-to-world scale (baked into the rest
 * shape once). The mesh is drawn in world space, so it has no parent
 * transform and is excluded from frustum culling like the skinned meshes.
 */

const tmpAnchor = new THREE.Matrix4();
const tmpPosition = new THREE.Vector3();
const tmpQuaternion = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const UNIT = new THREE.Vector3(1, 1, 1);
const tmpDirection = new THREE.Vector3();
const tmpInverse = new THREE.Quaternion();
/** Thigh flex (radians from the bind pose) where the lap drape starts and is full. */
const DRAPE_START = 0.5;
const DRAPE_FULL = 1.2;

export class SkirtCloth {
  readonly mesh: THREE.Mesh;
  readonly cloth: VerletCloth;
  private readonly hips: THREE.Bone;
  private readonly hipsInverse: THREE.Matrix4;
  private readonly bindMatrix: THREE.Matrix4;
  private readonly legs: readonly [THREE.Bone, THREE.Bone, THREE.Bone, THREE.Bone];
  private readonly capsules: CapsuleCollider[];
  private readonly legRadius: number;
  private readonly anchor = new THREE.Matrix4();
  private readonly anchorRotation = new THREE.Quaternion();
  private readonly legInverses: readonly [THREE.Matrix4, THREE.Matrix4];
  private readonly legAnchors: readonly [THREE.Matrix4, THREE.Matrix4];
  private readonly bindThighs: readonly [THREE.Vector3, THREE.Vector3];
  /** Per particle and thigh (left, right): the full drape weight. */
  private readonly drapeWeights: Float32Array;
  private readonly skin: ClothSkin;
  /** Current drape amount per thigh (0..1), for tests and stats. */
  readonly drape: [number, number] = [0, 0];
  private readonly positionAttribute: THREE.BufferAttribute;
  private readonly columns: number;
  private readonly rows: number;
  /** World metres per body metre at creation (character scale). */
  readonly worldScale: number;

  constructor(rig: BodyRig, rest: SkirtRest, material: THREE.Material, iterations: number) {
    const bones = rig.reference.skeleton.bones;
    const index = (name: 'Hips' | 'LeftUpLeg' | 'LeftLeg' | 'RightUpLeg' | 'RightLeg') => {
      const i = rig.boneIndex.get(name);
      if (i === undefined) throw new Error(`rig has no ${name}`);
      return i;
    };
    const hipsIndex = index('Hips');
    this.hips = bones[hipsIndex]!;
    this.hipsInverse = rig.reference.skeleton.boneInverses[hipsIndex]!.clone();
    this.bindMatrix = rig.reference.bindMatrix.clone();
    this.legs = [
      bones[index('LeftUpLeg')]!,
      bones[index('LeftLeg')]!,
      bones[index('RightUpLeg')]!,
      bones[index('RightLeg')]!,
    ];
    this.columns = rest.columns;
    this.rows = rest.rows;
    const skeleton = rig.reference.skeleton;
    this.legInverses = [
      skeleton.boneInverses[index('LeftUpLeg')]!.clone(),
      skeleton.boneInverses[index('RightUpLeg')]!.clone(),
    ];
    this.legAnchors = [new THREE.Matrix4(), new THREE.Matrix4()];
    this.bindThighs = [
      jointOf(rig, 'LeftLeg').clone().sub(jointOf(rig, 'LeftUpLeg')).normalize(),
      jointOf(rig, 'RightLeg').clone().sub(jointOf(rig, 'RightUpLeg')).normalize(),
    ];
    this.drapeWeights = drapeWeights(rig, rest);

    // Bind units → world: the scale part of the skinning transform (pose independent).
    this.computeSkinningAnchor(tmpAnchor);
    tmpAnchor.decompose(tmpPosition, tmpQuaternion, tmpScale);
    const bindToWorld = (tmpScale.x + tmpScale.y + tmpScale.z) / 3;
    this.worldScale = bindToWorld * rig.unitsPerMetre;
    const scaled = Float32Array.from(rest.rest, (value) => value * bindToWorld);
    this.legRadius = rest.legRadius * this.worldScale;

    this.cloth = new VerletCloth({
      columns: rest.columns,
      rows: rest.rows,
      rest: scaled,
      iterations: Math.max(1, iterations),
      damping: 0.965,
      gravity: 9.81 * this.worldScale,
      shapeStiffness: 0.05,
    });
    this.skin = {
      anchors: this.legAnchors,
      weights: new Float32Array(this.drapeWeights.length),
      rests: (['Left', 'Right'] as const).map((side) =>
        lapRest(rig, rest, side).map((value) => value * bindToWorld),
      ),
    };
    this.cloth.skin = this.skin;
    this.capsules = [
      { a: new THREE.Vector3(), b: new THREE.Vector3(), radius: this.legRadius },
      { a: new THREE.Vector3(), b: new THREE.Vector3(), radius: this.legRadius },
      { a: new THREE.Vector3(), b: new THREE.Vector3(), radius: this.legRadius * 1.15 },
    ];

    // Grid mesh with a duplicated seam column for continuous UVs.
    const stride = rest.columns + 1;
    const positions = new Float32Array(stride * rest.rows * 3);
    const uvs = new Float32Array(stride * rest.rows * 2);
    const colors = new Float32Array(stride * rest.rows * 3);
    const indices: number[] = [];
    let circumference = 0;
    for (let c = 0; c < rest.columns; c += 1) {
      const a = c * 3;
      const b = ((c + 1) % rest.columns) * 3;
      circumference += Math.hypot(scaled[a]! - scaled[b]!, scaled[a + 2]! - scaled[b + 2]!);
    }
    const lengthWorld = Math.abs(scaled[1]! - scaled[(rest.rows - 1) * rest.columns * 3 + 1]!);
    for (let r = 0; r < rest.rows; r += 1) {
      for (let c = 0; c <= rest.columns; c += 1) {
        const v = r * stride + c;
        uvs[v * 2] = ((c / rest.columns) * circumference) / this.worldScale;
        uvs[v * 2 + 1] = ((r / (rest.rows - 1)) * lengthWorld) / this.worldScale;
        // Pleat valleys are darker (cavity shading), the waist a little too.
        const shade = (c % 2 === 0 ? 1 : 0.8) * (r === 0 ? 0.85 : 1);
        colors[v * 3] = shade;
        colors[v * 3 + 1] = shade;
        colors[v * 3 + 2] = shade;
      }
    }
    for (let r = 0; r + 1 < rest.rows; r += 1) {
      for (let c = 0; c < rest.columns; c += 1) {
        const a = r * stride + c;
        const b = a + 1;
        const d = a + stride;
        const e = d + 1;
        // Outward winding: columns run from the front (+Z) toward -X.
        indices.push(a, b, d, b, e, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    this.positionAttribute = new THREE.BufferAttribute(positions, 3);
    this.positionAttribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.positionAttribute);
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(indices);

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'wardrobe-skirt';
    this.mesh.userData.wardrobe = true;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrixWorldAutoUpdate = false;
    this.mesh.matrix.identity();
    this.mesh.matrixWorld.identity();
    this.mesh.frustumCulled = false;
  }

  private computeSkinningAnchor(target: THREE.Matrix4): THREE.Matrix4 {
    this.hips.updateWorldMatrix(true, false);
    return target
      .multiplyMatrices(this.hips.matrixWorld, this.hipsInverse)
      .multiply(this.bindMatrix);
  }

  private refreshColliders(): void {
    const [leftUp, leftLow, rightUp, rightLow] = this.legs;
    leftUp.updateWorldMatrix(true, false);
    leftLow.updateWorldMatrix(true, false);
    rightUp.updateWorldMatrix(true, false);
    rightLow.updateWorldMatrix(true, false);
    const [left, right, hips] = this.capsules as [
      CapsuleCollider,
      CapsuleCollider,
      CapsuleCollider,
    ];
    (left.a as THREE.Vector3).setFromMatrixPosition(leftUp.matrixWorld);
    (left.b as THREE.Vector3).setFromMatrixPosition(leftLow.matrixWorld);
    (right.a as THREE.Vector3).setFromMatrixPosition(rightUp.matrixWorld);
    (right.b as THREE.Vector3).setFromMatrixPosition(rightLow.matrixWorld);
    (hips.a as THREE.Vector3).copy(left.a);
    (hips.b as THREE.Vector3).copy(right.a);
  }

  private refreshAnchor(): void {
    this.computeSkinningAnchor(tmpAnchor);
    tmpAnchor.decompose(tmpPosition, tmpQuaternion, tmpScale);
    this.anchor.compose(tmpPosition, tmpQuaternion, UNIT);
    this.anchorRotation.copy(tmpQuaternion);
  }

  /** Thigh anchors (same split as the hips anchor) and the flex-driven drape weights. */
  private refreshDrape(): void {
    tmpInverse.copy(this.anchorRotation).invert();
    for (let side = 0; side < 2; side += 1) {
      const upLeg = this.legs[side * 2]!;
      const knee = this.legs[side * 2 + 1]!;
      tmpAnchor
        .multiplyMatrices(upLeg.matrixWorld, this.legInverses[side]!)
        .multiply(this.bindMatrix);
      tmpAnchor.decompose(tmpPosition, tmpQuaternion, tmpScale);
      this.legAnchors[side]!.compose(tmpPosition, tmpQuaternion, UNIT);
      // Flex: the thigh direction in the hips frame against its bind direction.
      tmpDirection
        .setFromMatrixPosition(knee.matrixWorld)
        .sub(tmpPosition.setFromMatrixPosition(upLeg.matrixWorld))
        .applyQuaternion(tmpInverse);
      const length = tmpDirection.length();
      const angle =
        length > 1e-9
          ? Math.acos(
              THREE.MathUtils.clamp(tmpDirection.dot(this.bindThighs[side]!) / length, -1, 1),
            )
          : 0;
      this.drape[side] = THREE.MathUtils.smoothstep(angle, DRAPE_START, DRAPE_FULL);
    }
    const weights = this.skin.weights;
    for (let i = 0; i < weights.length; i += 2) {
      weights[i] = this.drapeWeights[i]! * this.drape[0];
      weights[i + 1] = this.drapeWeights[i + 1]! * this.drape[1];
    }
  }

  /**
   * Advances the cloth. `hz <= 0` (Low tier, out of budget) poses the tailored
   * rest shape on the hips and only resolves the leg collisions.
   */
  update(delta: number, hz: number, iterations: number): number {
    this.refreshAnchor();
    this.refreshColliders();
    this.refreshDrape();
    this.cloth.setIterations(Math.max(1, iterations));
    const steps = this.cloth.update(delta, hz, this.anchor, this.capsules);
    this.writeMesh();
    return steps;
  }

  private writeMesh(): void {
    const source = this.cloth.positions;
    const target = this.positionAttribute.array as Float32Array;
    const stride = this.columns + 1;
    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c <= this.columns; c += 1) {
        const from = (r * this.columns + (c % this.columns)) * 3;
        const to = (r * stride + c) * 3;
        target[to] = source[from]!;
        target[to + 1] = source[from + 1]!;
        target[to + 2] = source[from + 2]!;
      }
    }
    this.positionAttribute.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

/**
 * Static lap-drape weights in bind space: zero at the pinned waist, growing
 * toward the hem, strongest on the front, split between the thighs by side.
 */
function drapeWeights(rig: BodyRig, rest: SkirtRest): Float32Array {
  const hips = jointOf(rig, 'Hips');
  const left = jointOf(rig, 'LeftUpLeg');
  const half = Math.abs(left.x - hips.x) > 1e-6 ? left.x - hips.x : 1;
  const weights = new Float32Array(rest.columns * rest.rows * 2);
  for (let r = 0; r < rest.rows; r += 1) {
    const t = rest.rows > 1 ? r / (rest.rows - 1) : 0;
    // Frontness from the bind-space depth within the ring (+Z is the front).
    let centerZ = 0;
    for (let c = 0; c < rest.columns; c += 1) centerZ += rest.rest[(r * rest.columns + c) * 3 + 2]!;
    centerZ /= rest.columns;
    let depth = 1e-9;
    for (let c = 0; c < rest.columns; c += 1) {
      depth = Math.max(depth, Math.abs(rest.rest[(r * rest.columns + c) * 3 + 2]! - centerZ));
    }
    for (let c = 0; c < rest.columns; c += 1) {
      const particle = r * rest.columns + c;
      const x = rest.rest[particle * 3]!;
      const front = 0.5 + 0.5 * ((rest.rest[particle * 3 + 2]! - centerZ) / depth);
      const base = Math.pow(t, 0.7) * (0.25 + 0.75 * front);
      const toLeft = THREE.MathUtils.clamp(((x - hips.x) / half + 0.6) / 1.2, 0, 1);
      weights[particle * 2] = base * toLeft;
      weights[particle * 2 + 1] = base * (1 - toLeft);
    }
  }
  return weights;
}

/**
 * The skirt shape a raised thigh carries: every particle pulled to within a
 * lap radius of that thigh's bind axis, so the panels lie on the lap when the
 * thigh rotates up instead of the flared hem standing up like a cone.
 */
function lapRest(rig: BodyRig, rest: SkirtRest, side: 'Left' | 'Right'): Float32Array {
  const hip = jointOf(rig, `${side}UpLeg`);
  const knee = jointOf(rig, `${side}Leg`);
  const axis = knee.clone().sub(hip);
  const length = axis.length();
  axis.normalize();
  const lap = rest.legRadius * rig.unitsPerMetre * 1.35;
  const out = new Float32Array(rest.rest.length);
  const point = new THREE.Vector3();
  const closest = new THREE.Vector3();
  for (let i = 0; i < rest.rest.length; i += 3) {
    point.fromArray(rest.rest, i);
    const along = THREE.MathUtils.clamp(point.clone().sub(hip).dot(axis), 0, length);
    closest.copy(hip).addScaledVector(axis, along);
    const offset = point.sub(closest);
    const distance = offset.length();
    if (distance > lap) offset.multiplyScalar(lap / distance);
    closest.add(offset).toArray(out, i);
  }
  return out;
}
