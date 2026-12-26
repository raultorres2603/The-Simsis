import * as THREE from 'three';
import type { MallSlot } from '../../mall/geometryKit';
import type { HomeKit } from '../HomeFurniture';
import { slotFor } from '../homeGeometry';
import { Pose } from '../delivery/pose';
import type { FurnitureDefinition } from '@the-simsis/game-config';
import type { FurniturePart } from './parts';
import { lyingSize, lyingTurn } from './partsLayout';

/** Air between the parts and the cardboard. */
const PADDING = 0.03;
const ONE = new THREE.Vector3(1, 1, 1);

/** Which of its own axes is the longest, the middle one and the shortest. */
function axesBySize(size: THREE.Vector3): [number, number, number] {
  return [0, 1, 2].sort((a, b) => size.getComponent(b) - size.getComponent(a)) as [
    number,
    number,
    number,
  ];
}

/** A part as the scene moves it (TASK-084). Its owner disposes the geometries. */
export class LoosePart {
  readonly object = new THREE.Group();
  /** As it lies on the floor. */
  readonly lying: THREE.Vector3;
  /** Where it goes, in the frame of the piece. */
  readonly final = new Pose();
  readonly half: THREE.Vector3;
  /** Its place in a pile and in the box, both in the world. */
  readonly piled = new Pose();
  readonly packed = new Pose();
  readonly packedScale = new THREE.Vector3(1, 1, 1);
  private readonly flat: THREE.Quaternion;

  constructor(
    readonly index: number,
    readonly part: FurniturePart,
    piece: FurnitureDefinition,
    { palette }: Pick<HomeKit, 'palette'>,
  ) {
    this.lying = lyingSize(part.size);
    this.flat = lyingTurn(part.size);
    this.half = part.size.clone().multiplyScalar(0.5);
    this.final.position.copy(part.centre);
    // Handles and screws are too small for a shadow.
    const castsShadow = Math.max(...part.size.toArray()) > 0.12;
    for (const [slot, geometry] of Object.entries(part.geometries)) {
      const mesh = new THREE.Mesh(geometry, palette.get(slotFor(piece, slot as MallSlot)));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      this.object.add(mesh);
    }
  }

  /** Lies in a pile: `y` is the height of its middle. */
  pile(x: number, y: number, z: number, isTurned: boolean): void {
    this.piled.position.set(x, y, z);
    this.piled.turn
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), isTurned ? Math.PI / 2 : 0)
      .multiply(this.flat);
  }

  /**
   * Its place in the box, whose middle of the underside is at `box`. The parts are one over another along
   * the shortest side of the box, from `depth` on, all of them as thin as `squeeze` says.
   */
  pack(box: Pose, size: THREE.Vector3, depth: number, squeeze: number): void {
    const [long, middle, thin] = axesBySize(size);
    const axis = (index: number, sign = 1) =>
      new THREE.Vector3().setComponent(index, sign) as THREE.Vector3;
    const along = axis(long);
    const up = axis(thin);
    const across = new THREE.Vector3().crossVectors(along, up);
    const local = new Pose();
    local.turn
      .setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, across))
      .multiply(this.flat);
    local.position.set(0, size.y / 2, 0);
    const from = local.position.getComponent(thin) - size.getComponent(thin) / 2;
    const thickness = this.lying.y * squeeze;
    local.position.setComponent(thin, from + PADDING / 2 + depth + thickness / 2);
    this.packed.inside(box, local);

    const own = axesBySize(this.part.size);
    const fit = (room: number, side: number) => Math.min(1, (room - PADDING) / side);
    this.packedScale.setComponent(own[0], fit(size.getComponent(long), this.lying.x));
    this.packedScale.setComponent(own[1], fit(size.getComponent(middle), this.lying.z));
    this.packedScale.setComponent(own[2], squeeze);
  }

  /** On its way out of the box, `amount` from 0 to 1. */
  unpack(amount: number, shown: Pose): void {
    shown.between(this.packed, this.piled, amount);
    shown.position.y += Math.sin(Math.PI * amount) * 0.22;
    if (amount > 0) shown.keepOffFloor(this.half);
    shown.putOn(this.object);
    this.object.scale.lerpVectors(this.packedScale, ONE, amount);
  }
}

/** Puts every part in the box, the ones of the same pile together. The first ones are on top. */
export function packParts(
  parts: readonly LoosePart[],
  order: readonly number[],
  box: Pose,
  size: THREE.Vector3,
): void {
  const thin = Math.min(size.x, size.y, size.z) - PADDING;
  const total = parts.reduce((sum, part) => sum + part.lying.y, 0);
  const squeeze = Math.min(1, thin / total);
  let depth = 0;
  for (const index of order) {
    const part = parts.find((entry) => entry.index === index)!;
    part.pack(box, size, depth, squeeze);
    depth += part.lying.y * squeeze;
  }
}
