import * as THREE from 'three';
import { ClothSheet } from '../../../cloth/clothSheet';
import { FABRICS } from '../../../cloth/fabrics';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** The clothes while nobody wears them (TASK-091): in the hands, folded, on a hook or round the ankles. */

export interface ClothesColors {
  readonly top: string;
  readonly bottom: string;
  readonly shoes: string;
}

/** Size of a folded garment, in metres. */
export const FOLDED = { wide: 0.27, thick: 0.05, deep: 0.21 } as const;
const HUNG = { wide: 0.34, long: 0.6, thick: 0.05 } as const;

/** A garment that is carried, as a sheet: metres, particles, and how far apart the hands hold it. */
const SHEET = { width: 0.36, length: 0.5, columns: 9, rows: 11, hands: 0.13 } as const;
/** How crumpled a garment is while it is not folded yet. */
const UNFOLDED = 0.4;

/** Something owned by a visit. */
abstract class Prop {
  readonly object = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];

  protected own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  protected cloth(color: string, roughness = 0.9): THREE.MeshStandardMaterial {
    return this.own(
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, side: THREE.DoubleSide }),
    );
  }

  protected add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    parent: THREE.Object3D = this.object,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.own(geometry), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  dispose(): void {
    this.object.removeFromParent();
    for (const thing of this.owned) thing.dispose();
  }
}

/** A garment, folded in three with its folds to the front, or hanging. */
export class Garment extends Prop {
  private readonly folded = new THREE.Group();
  private readonly hung: THREE.Mesh;
  private readonly sheet: { readonly cloth: ClothSheet; readonly mesh: THREE.Mesh } | null = null;
  /** Whether the sheet is on a hook, or on its way there. */
  private isSheetHung = false;
  private clock = 0;

  /** `isCloth` lets it move while somebody carries it (TASK-096). */
  constructor(color: string, isCloth: boolean) {
    super();
    const material = this.cloth(color);
    const layer = FOLDED.thick / 3;
    for (let fold = 0; fold < 3; fold += 1) {
      const shrink = 1 - fold * 0.035;
      const geometry = new RoundedBoxGeometry(
        FOLDED.wide * shrink,
        layer * 1.05,
        FOLDED.deep * shrink,
        3,
        layer * 0.48,
      );
      this.add(geometry, material, this.folded).position.y = layer * (fold + 0.5);
    }
    this.object.add(this.folded);
    this.hung = this.add(hangingCloth(), material);
    if (!isCloth) return;
    const cloth = this.own(
      new ClothSheet({ ...SHEET, fabric: FABRICS.cotton, stepSeconds: 1 / 60 }),
    );
    cloth.colliders.floor = 0.005;
    this.sheet = { cloth, mesh: this.add(cloth.geometry, material) };
    this.sheet.mesh.matrixAutoUpdate = false;
    this.sheet.mesh.frustumCulled = false;
  }

  /** `crumple`, from 0 to 1, is a garment that has just come off. */
  show(isHung: boolean, crumple = 0): void {
    const isSheet = isHung && this.isSheetHung;
    this.folded.visible = !isHung;
    this.hung.visible = isHung && !isSheet;
    if (this.sheet) this.sheet.mesh.visible = isSheet;
    this.folded.scale.set(1 - crumple * 0.25, 1 + crumple * 1.3, 1 - crumple * 0.15);
  }

  /** In the hands, where `object` is by now: by its two shoulders, or by one point towards a hook. */
  carry(isPinched: boolean, crumple: number, clock: number): void {
    const { sheet, object } = this;
    if (!sheet || (!isPinched && crumple < UNFOLDED)) return;
    const { cloth, mesh } = sheet;
    this.folded.visible = false;
    this.hung.visible = false;
    mesh.visible = true;
    this.isSheetHung = isPinched;
    object.updateMatrix();
    mesh.matrix.copy(object.matrix).invert();
    cloth.lay((u, v, out) => {
      out.set((u - 0.5) * SHEET.width, -v * SHEET.length, v * 0.06).applyMatrix4(object.matrix);
    });
    const middle = (SHEET.columns - 1) / 2;
    const reach = Math.round((SHEET.hands / SHEET.width) * (SHEET.columns - 1));
    for (const side of [-1, 1]) {
      if (isPinched) cloth.release(middle + side * reach, 0);
      else {
        const x = side * SHEET.hands;
        cloth.hold(middle + side * reach, 0, held.set(x, 0, 0).applyMatrix4(object.matrix));
      }
    }
    if (isPinched) cloth.hold(middle, 0, held.copy(object.position));
    else cloth.release(middle, 0);
    // A visit that is seen from the middle, or taken up again, starts at rest.
    const delta = clock - this.clock;
    if (delta < 0) cloth.reset();
    cloth.update(Math.max(0, delta));
    this.clock = clock;
  }
}

const held = new THREE.Vector3();

/** Held by the middle of its top edge, with its folds. */
function hangingCloth(): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.03, HUNG.wide / 2, HUNG.long, 28, 8, true);
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
    const down = (HUNG.long / 2 - y) / HUNG.long;
    const angle = Math.atan2(z, x);
    const fold = 1 + Math.sin(angle * 6) * 0.16 * down;
    position.setXYZ(index, x * fold, y - HUNG.long / 2, z * fold * 0.42);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A pair of shoes side by side, along +z. */
export class Shoes extends Prop {
  constructor(color: string) {
    super();
    const upper = this.cloth(color, 0.6);
    const sole = this.cloth('#e8e4dc', 0.8);
    for (const side of [-1, 1]) {
      const shoe = new THREE.Group();
      shoe.position.x = side * 0.058;
      this.object.add(shoe);
      this.add(new RoundedBoxGeometry(0.092, 0.026, 0.27, 3, 0.012), sole, shoe).position.y = 0.013;
      const toe = this.add(new THREE.SphereGeometry(0.045, 18, 12), upper, shoe);
      toe.scale.set(1, 0.85, 1.5);
      toe.position.set(0, 0.036, 0.065);
      const instep = this.add(new RoundedBoxGeometry(0.08, 0.06, 0.2, 3, 0.026), upper, shoe);
      instep.position.set(0, 0.044, 0);
      const heel = this.add(
        new THREE.CylinderGeometry(0.036, 0.044, 0.085, 18, 1, true),
        upper,
        shoe,
      );
      heel.scale.z = 1.45;
      heel.position.set(0, 0.066, -0.055);
    }
  }
}

/** Trousers that have been pushed down: a crumpled ring round each leg and the cloth between them. */
export class LoweredTrousers extends Prop {
  constructor(color: string) {
    super();
    const material = this.cloth(color);
    for (const side of [-1, 1]) {
      for (const [index, radius] of [0.075, 0.082, 0.078].entries()) {
        const ring = this.add(crumpledRing(radius, 0.024, side + index), material);
        ring.position.set(side * 0.095, index * 0.03, 0);
        ring.rotation.set(0.1 * index, index, 0.08 * side);
      }
    }
    const between = this.add(new RoundedBoxGeometry(0.17, 0.05, 0.13, 3, 0.022), material);
    between.position.set(0, 0.035, -0.02);
  }
}

function crumpledRing(radius: number, tube: number, seed: number): THREE.BufferGeometry {
  const geometry = new THREE.TorusGeometry(radius, tube, 10, 30);
  geometry.rotateX(Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const angle = Math.atan2(position.getZ(index), position.getX(index));
    const wave = Math.sin(angle * 5 + seed) * 0.08 + Math.sin(angle * 9 + seed * 3) * 0.05;
    position.setX(index, position.getX(index) * (1 + wave));
    position.setZ(index, position.getZ(index) * (1 + wave));
    position.setY(index, position.getY(index) + Math.sin(angle * 4 + seed) * 0.008);
  }
  geometry.computeVertexNormals();
  return geometry;
}
