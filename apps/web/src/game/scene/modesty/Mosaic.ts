import * as THREE from 'three';
import type { MosaicArea } from './modesty';
import {
  MAX_MOSAIC_CELLS,
  MOSAIC_CELL,
  cellShade,
  coverWithCells,
  createMosaicCells,
  type SeenCapsule,
} from './mosaicCells';

/**
 * Squares of skin colour before the body of who has no clothes on (TASK-091). They are drawn as any other thing
 * of the scene, so it works the same with each renderer and quality, and what is before the body hides them too.
 */

interface Limb {
  readonly from: string;
  readonly to: string;
  /** Metres. */
  readonly radius: number;
}

const HIPS: readonly Limb[] = [
  { from: 'Hips', to: 'Spine', radius: 0.17 },
  { from: 'LeftUpLeg', to: 'LeftLeg', radius: 0.115 },
  { from: 'RightUpLeg', to: 'RightLeg', radius: 0.115 },
  { from: 'LeftUpLeg', to: 'RightUpLeg', radius: 0.14 },
];
const CHEST: readonly Limb[] = [
  { from: 'Spine', to: 'Spine2', radius: 0.18 },
  { from: 'LeftArm', to: 'RightArm', radius: 0.12 },
];
const LIMBS: Readonly<Record<MosaicArea, readonly Limb[]>> = {
  groin: [{ from: 'LeftUpLeg', to: 'RightUpLeg', radius: 0.115 }],
  hips: HIPS,
  body: [
    ...HIPS,
    ...CHEST,
    { from: 'LeftUpLeg', to: 'LeftArm', radius: 0.12 },
    { from: 'RightUpLeg', to: 'RightArm', radius: 0.12 },
  ],
  chest: CHEST,
};

const FACES: readonly (readonly [number, number])[] = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
];

const PICTURE_CELLS = 12;
let picture: THREE.DataTexture | null = null;

/** The same squares as a picture, for the simple figure of who is far or of the lowest graphics. */
export function mosaicPicture(): THREE.DataTexture {
  if (picture) return picture;
  const data = new Uint8Array(PICTURE_CELLS * PICTURE_CELLS * 4).fill(255);
  for (let index = 0; index < PICTURE_CELLS * PICTURE_CELLS; index += 1) {
    const shade = cellShade(index % PICTURE_CELLS, Math.floor(index / PICTURE_CELLS));
    data.fill(Math.min(255, Math.round(shade * 232)), index * 4, index * 4 + 3);
  }
  picture = new THREE.DataTexture(data, PICTURE_CELLS, PICTURE_CELLS);
  picture.magFilter = THREE.NearestFilter;
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.needsUpdate = true;
  return picture;
}

const boneName = (name: string): string => name.replace(/^mixamorig:?/, '');

export class Mosaic {
  /** In the frame of the world, wherever it hangs from. */
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    metalness: 0,
  });
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly cells = createMosaicCells();
  private readonly capsules = new Map<Limb, SeenCapsule>();
  private readonly skin = new THREE.Color();
  private readonly across = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly away = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();

  constructor(private readonly body: THREE.Object3D) {
    body.traverse((object) => {
      const name = boneName(object.name);
      if (!this.bones.has(name)) this.bones.set(name, object);
    });
    for (const name of ['position', 'normal', 'color']) {
      const array = new Float32Array(MAX_MOSAIC_CELLS * 4 * 3);
      const attribute = new THREE.BufferAttribute(array, 3).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, attribute);
    }
    const index = new Uint16Array(MAX_MOSAIC_CELLS * 6);
    for (let cell = 0; cell < MAX_MOSAIC_CELLS; cell += 1) {
      index.set(
        [0, 1, 2, 0, 2, 3].map((corner) => cell * 4 + corner),
        cell * 6,
      );
    }
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'mosaic';
    this.mesh.frustumCulled = false;
    this.mesh.matrixWorldAutoUpdate = false;
    this.mesh.visible = false;
  }

  setSkin(color: string): void {
    this.skin.set(color);
  }

  hide(): void {
    this.mesh.visible = false;
  }

  /** After the pose of the frame. */
  update(area: MosaicArea, camera: THREE.Camera): void {
    this.body.updateWorldMatrix(true, true);
    camera.matrixWorld.extractBasis(this.across, this.up, this.away);
    // The camera looks along its -z.
    this.away.negate();
    const seen = LIMBS[area].flatMap((limb) => this.see(limb) ?? []);
    coverWithCells(seen, this.cells);
    this.mesh.visible = this.cells.count > 0;
    this.write();
  }

  private see(limb: Limb): SeenCapsule | null {
    const from = this.bones.get(limb.from);
    const to = this.bones.get(limb.to);
    if (!from || !to) return null;
    let capsule = this.capsules.get(limb);
    if (!capsule) {
      capsule = { u0: 0, v0: 0, d0: 0, u1: 0, v1: 0, d1: 0, radius: limb.radius };
      this.capsules.set(limb, capsule);
    }
    this.at.setFromMatrixPosition(from.matrixWorld);
    capsule.u0 = this.at.dot(this.across);
    capsule.v0 = this.at.dot(this.up);
    capsule.d0 = this.at.dot(this.away);
    this.at.setFromMatrixPosition(to.matrixWorld);
    capsule.u1 = this.at.dot(this.across);
    capsule.v1 = this.at.dot(this.up);
    capsule.d1 = this.at.dot(this.away);
    return capsule;
  }

  private write(): void {
    const { cells, geometry, skin, across, up, away, at, normal } = this;
    const position = geometry.getAttribute('position') as THREE.BufferAttribute;
    const normals = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const color = geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let cell = 0; cell < cells.count; cell += 1) {
      const [column, row] = [cells.column[cell]!, cells.row[cell]!];
      const shade = cellShade(column, row);
      const [nu, nv] = [cells.across[cell]!, cells.up[cell]!];
      const towards = Math.sqrt(Math.max(0.1, 1 - nu * nu - nv * nv));
      normal
        .set(0, 0, 0)
        .addScaledVector(across, nu)
        .addScaledVector(up, nv)
        .addScaledVector(away, -towards)
        .normalize();
      FACES.forEach(([du, dv], corner) => {
        at.set(0, 0, 0)
          .addScaledVector(across, (column + 0.5 + du) * MOSAIC_CELL)
          .addScaledVector(up, (row + 0.5 + dv) * MOSAIC_CELL)
          .addScaledVector(away, cells.depth[cell]!);
        const vertex = cell * 4 + corner;
        position.setXYZ(vertex, at.x, at.y, at.z);
        normals.setXYZ(vertex, normal.x, normal.y, normal.z);
        color.setXYZ(vertex, skin.r * shade, skin.g * shade, skin.b * shade);
      });
    }
    for (const attribute of [position, normals, color]) attribute.needsUpdate = true;
    geometry.setDrawRange(0, cells.count * 6);
  }

  /** Who put it in the scene takes it out: React may do both twice with the same one. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
