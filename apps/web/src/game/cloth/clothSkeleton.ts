import * as THREE from 'three';

/**
 * TASK-096: the joints of a body and, after them, the particles of a cloth. The renderer takes them
 * all for joints. Only the matrices of the particles are written from outside.
 */
export class ClothSkeleton extends THREE.Skeleton {
  private readonly bodyBones: number;

  constructor(
    private readonly body: THREE.Skeleton,
    particles: number,
  ) {
    // Whoever asks for the joint of a particle gets the hips: close enough for a bounding box.
    const extra = Array.from({ length: particles }, () => 0);
    super(
      [...body.bones, ...extra.map((i) => body.bones[i]!)],
      [...body.boneInverses, ...extra.map((i) => body.boneInverses[i]!)],
    );
    this.bodyBones = body.bones.length;
  }

  /** Where the sixteen numbers of a particle start in `boneMatrices`. */
  offsetOf(particle: number): number {
    return (this.bodyBones + particle) * 16;
  }

  override update(): void {
    const matrices = this.boneMatrices!;
    for (let i = 0; i < this.bodyBones; i += 1) {
      matrix.multiplyMatrices(this.body.bones[i]!.matrixWorld, this.body.boneInverses[i]!);
      matrix.toArray(matrices, i * 16);
    }
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}

const matrix = new THREE.Matrix4();
