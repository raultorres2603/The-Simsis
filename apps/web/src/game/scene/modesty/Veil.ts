import * as THREE from 'three';
import { analyzeBodyRig, type BodyRig } from '../../wardrobe/bodyRig';
import { skinTint } from '../characterTint';
import { applySkinSurface } from '../subsurface';
import type { IntimateZone } from './modesty';
import { veilOf } from './veilGeometry';
import { veilPicture } from './veilPicture';

/**
 * Something soft and translucent, of the colour of the skin, over what nobody sees of a body
 * (TASK-094). It is one more thing of the scene, with the bones of the body: every renderer and
 * quality draws it, and once.
 */

/**
 * Lighter than the skin, as through frosted glass: it is seen that something is covered, and
 * nothing of what.
 */
const MILK = new THREE.Color('#fff1e6');
const MILKY = 0.3;
/** Before the glass, the water and the mist, that are drawn over it when they are nearer. */
const DRAWN_FIRST = -1;

export class Veil {
  private readonly rig: BodyRig | null;
  private readonly body: THREE.Object3D | undefined;
  private readonly meshes = new Map<IntimateZone, THREE.SkinnedMesh>();
  private readonly material = new THREE.MeshStandardMaterial({
    map: veilPicture(),
    vertexColors: true,
    transparent: true,
    // Each layer is before the last one. It also hides the hollows of the body from the ambient
    // occlusion, which would draw their shadow over the veil.
    depthWrite: true,
    // Where a joint bends, the skin comes closer to it than it was.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    roughness: 0.8,
    metalness: 0,
  });

  /** `source` is the file of the body, whole: the one of `scene` has no skin under the clothes. */
  constructor(source: THREE.Object3D, scene: THREE.Object3D, skinTone: string) {
    this.rig = analyzeBodyRig(source);
    this.body = scene.getObjectByName(this.rig?.reference.name ?? '');
    this.material.color.copy(skinTint(skinTone)).lerp(MILK, MILKY);
    applySkinSurface(this.material);
    // `webgpu/coversFirst.ts`: no frame may show the body while this compiles.
    this.material.userData.mustNotWait = true;
  }

  show(zones: readonly IntimateZone[]): void {
    for (const zone of zones) if (!this.meshes.has(zone)) this.add(zone);
    for (const [zone, mesh] of this.meshes) mesh.visible = zones.includes(zone);
  }

  private add(zone: IntimateZone): void {
    const { rig, body } = this;
    if (!rig || !(body instanceof THREE.SkinnedMesh)) return;
    const mesh = new THREE.SkinnedMesh(veilOf(rig, zone), this.material);
    mesh.name = `veil-${zone}`;
    // Neither the tint nor the clothes of the character touch it.
    mesh.userData.wardrobe = true;
    mesh.bind(body.skeleton, body.bindMatrix);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = DRAWN_FIRST;
    body.parent?.add(mesh);
    this.meshes.set(zone, mesh);
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      mesh.removeFromParent();
      mesh.dispose();
    }
    this.material.dispose();
  }
}
