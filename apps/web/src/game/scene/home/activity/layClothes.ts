import { isCircleClear, type ClothesSpot } from '@the-simsis/game-config';
import * as THREE from 'three';
import { getActiveHouse } from '../../../world/activeWorld';
import { FOLDED } from './clothes';
import type { ClothesProps, ClothesScene } from './clothesActs';

/** Metres from who undresses to their shoes, and the room these need. */
const SHOES_ASIDE = 0.42;
const SHOES_ROOM = 0.13;

/** Where each garment is left, and the shoes beside who takes them off (TASK-091). */
export function layClothes(
  { x, y, z, rotation, isHung, stand }: ClothesSpot,
  props: ClothesProps,
): NonNullable<ClothesScene['rest']> {
  const heading = Math.atan2(x - stand.x, z - stand.z);
  const across = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
  const place = new THREE.Vector3(x, y, z);
  // On a hook, one on each side; otherwise the trousers on top.
  const top = isHung ? place.clone().addScaledVector(across, 0.09) : place;
  const bottom = isHung
    ? place.clone().addScaledVector(across, -0.09)
    : place.clone().setY(y + FOLDED.thick);
  for (const [garment, at] of [
    [props.top, top],
    [props.bottom, bottom],
  ] as const) {
    garment.object.position.copy(at);
    garment.object.rotation.y = isHung ? heading : rotation;
  }
  const shoes = props.shoes.object;
  const { geometry } = getActiveHouse().world;
  const beside = [SHOES_ASIDE, -SHOES_ASIDE].map((away) =>
    new THREE.Vector3(stand.x, 0.002, stand.z).addScaledVector(across, away),
  );
  const isFree = (spot: THREE.Vector3): boolean => isCircleClear(spot, SHOES_ROOM, geometry);
  shoes.position.copy(beside.find(isFree) ?? beside[0]!);
  shoes.rotation.y = heading;
  return { top, bottom };
}
