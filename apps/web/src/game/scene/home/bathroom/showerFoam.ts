import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import type { Workbench } from '../activity/Workbench';
import { showerLather } from './showerMotion';

// Small patches at the hairline, the shoulders, the upper belly and above the knees.
// This is an accent, never a substitute for the avatar's independently skinned veil.
const PATCHES = [
  [
    [0, 1.71, 0.065],
    [0.07, 1.69, 0.053],
    [-0.07, 1.69, 0.053],
  ],
  [
    [0.185, 1.36, 0.09],
    [-0.185, 1.36, 0.09],
  ],
  [
    [0.09, 1.16, 0.118],
    [-0.09, 1.16, 0.118],
  ],
  [
    [0.105, 0.63, 0.085],
    [-0.105, 0.63, 0.085],
  ],
] as const;

const BUBBLES = { low: 3, medium: 5, high: 8, ultra: 10 } as const;

export class ShowerFoam {
  readonly object: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly matrix = new THREE.Matrix4();
  private readonly perPatch: number;

  constructor(detail: DetailLevel) {
    this.perPatch = BUBBLES[detail];
    const count = PATCHES.reduce((sum, group) => sum + group.length, 0) * this.perPatch;
    this.object = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 7, 5),
      new THREE.MeshBasicMaterial({ color: '#edf8ff' }),
      count,
    );
    this.object.frustumCulled = false;
    this.object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  show(bench: Workbench, time: number): void {
    let used = 0;
    for (const [zone, group] of PATCHES.entries()) {
      const amount = showerLather(time, zone);
      if (amount < 0.02) continue;
      for (const [x, y, z] of group) {
        const centre = zone === 3 ? bench.onBody(x, y, z) : bench.onChest(x, y, z);
        used = this.patch(centre, amount, used);
      }
    }
    this.object.visible = used > 0;
    this.object.count = used;
    if (used > 0) this.object.instanceMatrix.needsUpdate = true;
  }

  private patch(centre: THREE.Vector3, amount: number, used: number): number {
    for (let index = 0; index < this.perPatch; index += 1) {
      const angle = index * 2.4;
      const spread = 0.025 * Math.sqrt(index / this.perPatch);
      const radius = (0.008 + ((index * 7) % 5) * 0.002) * Math.sqrt(amount);
      this.matrix.makeScale(radius, radius * 0.75, radius);
      this.matrix.setPosition(
        centre.x + Math.cos(angle) * spread,
        centre.y + Math.sin(angle) * spread,
        centre.z + Math.sin(angle * 2) * spread * 0.35,
      );
      this.object.setMatrixAt(used + index, this.matrix);
    }
    return used + this.perPatch;
  }

  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.object.dispose();
  }
}
