import type { FurnitureDefinition } from '@the-simsis/game-config';
import * as THREE from 'three';

/**
 * How each piece travels (TASK-082): in a box of its size, on the hand truck or in the arms, and rugs
 * rolled up. What comes in parts (TASK-084) has a flat box. Furniture ordered before that still comes
 * whole, and unfolds from a box that goes through the front door.
 */
export interface Package {
  readonly kind: 'box' | 'roll';
  /** Of the box as it stands where it is opened; of the rug, for a roll. */
  readonly size: THREE.Vector3;
  /** Of the piece inside the box, against its real size. */
  readonly fit: THREE.Vector3;
  /** Middle of the underside of the piece, in its own frame. */
  readonly base: THREE.Vector3;
  readonly byHand: boolean;
  /** Turn of the box while it is carried. */
  readonly carryTurn: THREE.Quaternion;
  /** Its size once turned: across the worker, up, and forward. */
  readonly carrySize: THREE.Vector3;
  /** Polystyrene on top, for what breaks. */
  readonly foam: boolean;
}

/** Air between the piece and the cardboard, on each side. */
const PADDING = 0.025;
/** What goes through the door on a hand truck: across, up and forward. */
const DOOR_LIMIT = new THREE.Vector3(0.8, 2, 0.85);
/** A box is laid on its end when it is longer than this, and than it is tall. */
const LONG = 1;
/** What one person carries in their arms. */
const ARMS = { volume: 0.32, across: 0.66, height: 1.65 } as const;
export const ROLL_RADIUS = 0.11;

const QUARTER = Math.PI / 2;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** The box as big as it can be: `size` seen from the hand truck, once turned. */
function turnedBox(size: THREE.Vector3, turn: THREE.Quaternion): THREE.Vector3 {
  const { x, y, z } = size.clone().applyQuaternion(turn);
  return new THREE.Vector3(Math.abs(x), Math.abs(y), Math.abs(z));
}

function carryTurnOf(size: THREE.Vector3): THREE.Quaternion {
  const turn = new THREE.Quaternion();
  if (size.x > LONG && size.x > size.y && size.x >= size.z) turn.setFromAxisAngle(Z, QUARTER);
  else if (size.z > LONG && size.z > size.y) turn.setFromAxisAngle(X, -QUARTER);
  const { x: across, z: along } = turnedBox(size, turn);
  // The wide side faces the worker, unless it does not go through the door.
  const sideways = across > DOOR_LIMIT.x && along <= DOOR_LIMIT.x;
  return sideways ? turn.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, QUARTER)) : turn;
}

/** What fits in the arms, standing on its end: a flat box is light but gets in the way. */
const FLAT_ARMS = { volume: 0.2, across: 0.66, height: 1 } as const;

/** The flat box of a piece in parts: it is carried standing on its end, with its wide side ahead. */
export function flatPackage(size: THREE.Vector3): Package {
  const carryTurn = new THREE.Quaternion();
  if (size.x >= size.y) {
    carryTurn
      .setFromAxisAngle(Y, QUARTER)
      .multiply(new THREE.Quaternion().setFromAxisAngle(Z, QUARTER));
  }
  const carrySize = turnedBox(size, carryTurn);
  return {
    kind: 'box',
    size,
    fit: new THREE.Vector3(1, 1, 1),
    base: new THREE.Vector3(),
    byHand:
      size.x * size.y * size.z <= FLAT_ARMS.volume &&
      carrySize.x <= FLAT_ARMS.across &&
      carrySize.y <= FLAT_ARMS.height,
    carryTurn,
    carrySize,
    foam: false,
  };
}

/** `drawn` is the box around the piece as it is drawn. */
export function packageOf(piece: FurnitureDefinition, drawn: THREE.Box3): Package {
  const bounds = drawn.clone();
  // What hangs over its own place, as a washbasin, keeps that height inside the box.
  if (piece.layer === 'floor') bounds.min.y = 0;
  const real = bounds.getSize(new THREE.Vector3());
  const centre = bounds.getCenter(new THREE.Vector3());
  const base = new THREE.Vector3(centre.x, bounds.min.y, centre.z);
  if (piece.layer === 'rug') {
    return {
      kind: 'roll',
      size: real,
      fit: new THREE.Vector3(1, 1, 1),
      base,
      byHand: true,
      carryTurn: new THREE.Quaternion().setFromAxisAngle(Y, QUARTER),
      carrySize: new THREE.Vector3(ROLL_RADIUS * 2, ROLL_RADIUS * 2, real.x),
      foam: false,
    };
  }
  const padded = real.clone().add(new THREE.Vector3(PADDING, PADDING, PADDING).multiplyScalar(2));
  const carryTurn = carryTurnOf(padded);
  const carrySize = turnedBox(padded, carryTurn).min(DOOR_LIMIT);
  const size = turnedBox(carrySize, carryTurn.clone().invert());
  const appliance = piece.category === 'appliances';
  return {
    kind: 'box',
    size,
    fit: new THREE.Vector3(size.x / padded.x, size.y / padded.y, size.z / padded.z),
    base,
    byHand:
      !appliance &&
      size.x * size.y * size.z <= ARMS.volume &&
      Math.max(size.x, size.z) <= ARMS.across &&
      size.y <= ARMS.height,
    carryTurn,
    carrySize,
    foam: appliance,
  };
}
