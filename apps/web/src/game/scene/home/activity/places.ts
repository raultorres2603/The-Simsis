import { DISH_OFFSET, getFurniture } from '@the-simsis/game-config';
import type * as THREE from 'three';
import { BASE_UNIT_SHELF, FRIDGE_SHELVES, OVEN_RACK } from '../homeFixtures';
import type { ArticulatedPiece } from './articulated';
import { BOARD_SIZE, PlatePile } from './props';
import { CARRY, type Workbench } from './Workbench';

/**
 * Where things go on and in each piece (TASK-087), in the frame of the piece: +x is on the right of who looks at
 * its front, and +z is the front. Every act takes them from here, so what one leaves the next one finds.
 */

const WORKTOP = 0.9;
/** Top of the lower board of a wall unit. */
const WALL_UNIT_FLOOR = 1.488;

type Spot = (piece: ArticulatedPiece) => THREE.Vector3;

/** The cutting board, on the left. */
export const boardSpot: Spot = (piece) => piece.point(-0.19, WORKTOP, 0.13);
/** The dish that is being made, on the right: where it also stays at the end. */
export const dishSpotOn: Spot = (piece) => piece.point(DISH_OFFSET.x, WORKTOP, DISH_OFFSET.z);
export const knifeSpot: Spot = (piece) => piece.point(-0.024, WORKTOP, 0.1);
export const parcelSpot: Spot = (piece) => piece.point(0.2, WORKTOP, -0.22);
export const foodSpot = (piece: ArticulatedPiece, index: number): THREE.Vector3 =>
  piece.point(-0.3 + index * 0.115, WORKTOP, -0.13);
/** The plate that is being filled, where the board was. */
export const plateSpotOn: Spot = (piece) => piece.point(-0.17, WORKTOP, 0.12);
/** Over the board: from where a pan is put down. */
export const onBoard: Spot = (piece) => piece.point(-0.19, WORKTOP + BOARD_SIZE.thick, 0.1);

/** The ring of the hob that is used: on the left, so the right hand stirs. */
export const ringSpot: Spot = (piece) => piece.point(-0.15, WORKTOP + 0.011, 0.11);

export const ovenInside: Spot = (piece) => piece.point(0, OVEN_RACK + 0.004, 0.1);
export const ovenMouth: Spot = (piece) => piece.point(0, OVEN_RACK + 0.05, 0.52);
export const ovenKnob: Spot = (piece) => piece.point(0.23, 0.795, 0.32);

/** On the shelf of the fridge at the height of the hands. */
export const fridgeShelf = (piece: ArticulatedPiece, x: number, z = 0.08): THREE.Vector3 =>
  piece.point(x, FRIDGE_SHELVES[1], z);

const isWallUnit = ({ item }: ArticulatedPiece): boolean =>
  getFurniture(item.sku)!.layer === 'wall';

/** The board, the dish and the pan wait on the left of the cabinet, and the plates on the right. */
export const toolsSpot: Spot = (piece) =>
  isWallUnit(piece)
    ? piece.point(-0.17, WALL_UNIT_FLOOR, 0.02)
    : piece.point(-0.17, BASE_UNIT_SHELF, 0.13);
export const pileSpot: Spot = (piece) =>
  isWallUnit(piece)
    ? piece.point(0.19, WALL_UNIT_FLOOR, 0.02)
    : piece.point(0.19, BASE_UNIT_SHELF, 0.14);
/** On top of a pile of so many plates. */
export function onPile(piece: ArticulatedPiece, count: number): THREE.Vector3 {
  const spot = pileSpot(piece);
  spot.y += count * PlatePile.gap;
  return spot;
}

/** What is in both hands, before the chest. */
export const carried = (bench: Workbench, up = 0): THREE.Vector3 =>
  bench.onBody(0, CARRY.y + up, CARRY.z + 0.03);
/** What is on the left hand while the right one opens a door. */
export const onLeftHand = (bench: Workbench, up = 0): THREE.Vector3 =>
  bench.onBody(0.15, CARRY.y + up, CARRY.z);
