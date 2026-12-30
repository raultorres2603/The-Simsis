import * as THREE from 'three';
import { disposeSharedGeometry } from '../makehuman/bodyCoverage';
import type { BodyRig } from '../wardrobe/bodyRig';
import { bindCloth, type ClothBinding, type GridSizes } from './clothBinding';
import type { ClothFile } from './clothFile';
import { ClothPart, type ClothFrame } from './clothPart';
import { ClothSkeleton } from './clothSkeleton';
import { clothDebug } from './clothDebug';
import { FABRICS } from './fabrics';

export interface ClothDetail {
  readonly sizes: GridSizes;
  readonly stepSeconds: number;
}

interface SharedBinding {
  readonly binding: ClothBinding;
  /** Garments that are drawn with it. */
  users: number;
}

/** Bindings depend on the garment, the body and the grid: every character shares them. */
const bindings = new WeakMap<THREE.BufferGeometry, Map<GridSizes, SharedBinding>>();

function sharedBinding(
  source: THREE.BufferGeometry,
  file: ClothFile,
  sizes: GridSizes,
  boneCount: number,
): SharedBinding {
  let known = bindings.get(source);
  if (!known) bindings.set(source, (known = new Map()));
  let shared = known.get(sizes);
  if (!shared)
    known.set(sizes, (shared = { binding: bindCloth(source, file, sizes, boneCount), users: 0 }));
  return shared;
}

interface WornClothInput {
  /** The garment on its bones. It is shown while the cloth is not simulated. */
  readonly mesh: THREE.SkinnedMesh;
  /** The geometry of the file, whose vertices `mesh` shares. */
  readonly source: THREE.BufferGeometry;
  readonly file: ClothFile;
  readonly rig: BodyRig;
  readonly detail: ClothDetail;
}

/** TASK-096: one garment of one character that moves as cloth. */
export class WornCloth {
  private readonly mesh: THREE.SkinnedMesh;
  private readonly skeleton: ClothSkeleton;
  private readonly shared: SharedBinding;
  private readonly binding: ClothBinding;
  private parts: ClothPart[] = [];
  private scale = 0;

  constructor(private readonly input: WornClothInput) {
    const { mesh, source, file, rig, detail } = input;
    this.shared = sharedBinding(source, file, detail.sizes, rig.skeleton.bones.length);
    this.shared.users += 1;
    this.binding = this.shared.binding;
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(mesh.geometry.attributes))
      geometry.setAttribute(name, attribute);
    geometry.setAttribute('skinIndex', this.binding.skinIndex);
    geometry.setAttribute('skinWeight', this.binding.skinWeight);
    geometry.setIndex(mesh.geometry.getIndex());
    this.skeleton = new ClothSkeleton(rig.skeleton, this.binding.count);
    this.mesh = new THREE.SkinnedMesh(geometry, mesh.material);
    this.mesh.name = `${mesh.name}-cloth`;
    Object.assign(this.mesh.userData, mesh.userData);
    this.mesh.bind(this.skeleton, mesh.bindMatrix);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = mesh.castShadow;
    this.mesh.receiveShadow = mesh.receiveShadow;
    this.mesh.visible = false;
    mesh.parent!.add(this.mesh);
    if (import.meta.env.DEV) clothDebug.worn.add(this);
  }

  /** None while the garment is on its bones. */
  get shownParts(): readonly ClothPart[] {
    return this.mesh.visible ? this.parts : [];
  }

  get particles(): number {
    return this.binding.count;
  }

  /**
   * `bones` has the matrices of the body in the world. With `blend` 0 it follows them and with 1 it
   * is all cloth: coming into and out of the simulation. Returns the steps of all its parts.
   */
  update(bones: Float32Array, frame: ClothFrame, blend: number): number {
    this.show(true);
    this.ensureParts(bones);
    let steps = 0;
    for (const part of this.parts)
      steps += part.update(bones, frame, blend, this.skeleton) * part.particles;
    return steps;
  }

  /** Back to the bones. The next update starts at rest. */
  stop(): void {
    this.show(false);
    for (const part of this.parts) part.reset();
  }

  dispose(): void {
    clothDebug.worn.delete(this);
    this.show(false);
    this.mesh.removeFromParent();
    this.skeleton.dispose();
    this.disposeGeometry();
  }

  /** The buffers belong to the garment, and to whoever else wears it. */
  private disposeGeometry(): void {
    const { geometry } = this.mesh;
    this.shared.users -= 1;
    geometry.userData.own = this.shared.users === 0 ? ['skinIndex', 'skinWeight'] : [];
    geometry.setIndex(null);
    disposeSharedGeometry(geometry);
  }

  private show(isCloth: boolean): void {
    this.mesh.visible = isCloth;
    this.input.mesh.visible = !isCloth;
  }

  /** The size of the character is only known once its bones are in the world. */
  private ensureParts(bones: Float32Array): void {
    const { rig, file, detail } = this.input;
    const hips = rig.boneIndex.get('Hips')! * 16;
    const scale = Math.hypot(bones[hips]!, bones[hips + 1]!, bones[hips + 2]!);
    if (Math.abs(scale - this.scale) < scale * 1e-3) return;
    this.scale = scale;
    const fabric = FABRICS[clothDebug.fabric ?? file.fabric];
    this.parts = this.binding.parts.map(
      (part) => new ClothPart(part, rig, fabric, scale, detail.stepSeconds),
    );
  }
}
