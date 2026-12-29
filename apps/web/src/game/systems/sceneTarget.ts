import {
  findNearestInteractable,
  getFurniture,
  getWorldTargetAt,
  isOutside,
  plateSpot,
  type InteractableObject,
  type WorldTarget,
} from '@the-simsis/game-config';
import type { HomeItem, HomePlate } from '@the-simsis/game-types';
import * as THREE from 'three';
import { openBoxes } from '../../home/homeAssembly';
import { dishOnWorktop, usablePiecesFor, type KitchenDish } from '../../home/homeKitchen';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { stopAtFacade } from '../scene/home/facade';
import { facadeView } from '../scene/home/facadeView';
import { pieceUnderRay } from '../scene/home/homeGeometry';
import { getActiveHouse, getActiveInteractables, getActiveWorld } from '../world/activeWorld';
import { bathroomPieces } from '../world/bathroom';
import { worktopSpot } from '../world/homeActivity';
import { screenRay, screenToWorld } from './clickToMove';
import type { ScenePoint } from './sceneAction';

/** What is under the pointer: where a left click walks to, and what a right click uses (TASK-087). */

export type SceneTarget =
  | { readonly kind: 'seat'; readonly object: InteractableObject }
  | { readonly kind: 'place'; readonly target: WorldTarget }
  | { readonly kind: 'boxes' }
  | { readonly kind: 'fridge' }
  | { readonly kind: 'wardrobe'; readonly itemId: string }
  /** A toilet, a shower or a bathtub (TASK-091). */
  | { readonly kind: 'bathroom'; readonly itemId: string }
  | { readonly kind: 'dish'; readonly dish: KitchenDish }
  | { readonly kind: 'plate'; readonly plate: HomePlate };

/** How near the pointer has to pass to a dish or a plate, in metres. */
const DISH_REACH = 0.21;
const PLATE_REACH = 0.17;

interface Pointer {
  /** The floor under it. */
  readonly floor: { readonly x: number; readonly z: number };
  readonly ray: THREE.Ray;
  /** At home, the foot of the wall of the terrace when that is what is seen. */
  readonly wall: { readonly x: number; readonly z: number } | null;
}

function readPointer(
  { clientX, clientY }: ScenePoint,
  camera: THREE.OrthographicCamera,
  canvas: HTMLElement,
): Pointer | null {
  const floor = screenToWorld(clientX, clientY, camera, canvas);
  const ray = screenRay(clientX, clientY, camera, canvas);
  if (!floor || !ray) return null;
  const isHome = useWorldStore.getState().mapId === 'house';
  return { floor, ray, wall: isHome && !facadeView.isDown ? stopAtFacade(ray) : null };
}

/** The furniture that is seen: the wall of the terrace hides what is outside. */
function seenPieces({ wall }: Pointer): HomeItem[] {
  if (useWorldStore.getState().mapId !== 'house') return [];
  const items = useGameStore.getState().home?.items ?? [];
  return items.filter(
    ({ sku, at }) => at !== null && getFurniture(sku)?.layer !== 'rug' && (!wall || at.x >= 0),
  );
}

/**
 * Where a left click goes. On a piece of furniture it is its foot, and not the floor behind it that the
 * pointer would reach through it. Null when the pointer is out of the world.
 */
export function floorUnder(
  point: ScenePoint,
  camera: THREE.OrthographicCamera,
  canvas: HTMLElement,
): { readonly x: number; readonly z: number } | null {
  const pointer = readPointer(point, camera, canvas);
  if (!pointer) return null;
  const foot = new THREE.Vector3();
  if (pieceUnderRay(pointer.ray, seenPieces(pointer), foot)) return { x: foot.x, z: foot.z };
  return pointer.wall ?? pointer.floor;
}

/** The food and the plates, which are small and stand on other things. */
function thingUnder({ ray }: Pointer): SceneTarget | null {
  const { kitchen } = useWorldStore.getState();
  const items = useGameStore.getState().home?.items;
  if (!kitchen || !items) return null;
  const point = new THREE.Vector3();
  const passes = (x: number, y: number, z: number, reach: number): boolean =>
    ray.distanceToPoint(point.set(x, y, z)) < reach;
  const dish = dishOnWorktop(kitchen);
  const spot = dish && worktopSpot();
  if (spot && passes(spot.x, spot.y + 0.05, spot.z, DISH_REACH)) return { kind: 'dish', dish };
  const house = getActiveHouse();
  const plate = kitchen.plates.find((entry) => {
    const { x, y, z } = plateSpot(items, house, entry);
    return passes(x, y + 0.01, z, PLATE_REACH);
  });
  return plate ? { kind: 'plate', plate } : null;
}

function targetOf(item: HomeItem): SceneTarget | null {
  const { delivery } = useWorldStore.getState();
  if (openBoxes([item], delivery?.missing).length > 0) return { kind: 'boxes' };
  const object = getActiveInteractables().find((entry) => entry.id === item.id);
  if (object) return { kind: 'seat', object };
  if (bathroomPieces().some((entry) => entry.id === item.id)) {
    return { kind: 'bathroom', itemId: item.id };
  }
  const isGoodFor = (use: 'fridge' | 'wardrobe') =>
    usablePiecesFor(use).some((entry) => entry.id === item.id);
  if (isGoodFor('fridge')) return { kind: 'fridge' };
  return isGoodFor('wardrobe') ? { kind: 'wardrobe', itemId: item.id } : null;
}

function pieceUnder(pointer: Pointer): SceneTarget | null {
  const item = pieceUnderRay(pointer.ray, seenPieces(pointer));
  return item && targetOf(item);
}

/** The nearest seat round the floor under the pointer, on the same side of the wall of the terrace. */
function seatUnder({ floor, wall }: Pointer): SceneTarget | null {
  let objects = getActiveInteractables();
  if (useWorldStore.getState().mapId === 'house') {
    const isTerrace = !wall && isOutside(floor);
    objects = objects.filter((object) => isOutside(object.position) === isTerrace);
  }
  const object = findNearestInteractable(objects, floor.x, floor.z);
  return object && { kind: 'seat', object };
}

/** What a right click would use, or null where there is nothing to do. */
export function targetUnder(
  point: ScenePoint,
  camera: THREE.OrthographicCamera,
  canvas: HTMLElement,
): SceneTarget | null {
  const pointer = readPointer(point, camera, canvas);
  if (!pointer) return null;
  if (useWorldStore.getState().mapId === 'house') {
    const near = thingUnder(pointer) ?? pieceUnder(pointer);
    if (near) return near;
  }
  const at = pointer.wall ?? pointer.floor;
  const target = getWorldTargetAt(getActiveWorld(), at.x, at.z);
  return target ? { kind: 'place', target } : seatUnder(pointer);
}
