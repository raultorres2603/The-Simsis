import { getFood, type ConsumableKind, type FoodId } from '@the-simsis/game-config';
import * as THREE from 'three';
import { buildHeldDrink } from './heldDrinkMesh';

/**
 * Café food carried in the right hand (TASK-055), procedural and built in body metres like the
 * drinks. Geometry is shared; materials are cached per colour. Nothing allocates per frame.
 */
const breadGeometry = new THREE.BoxGeometry(0.1, 0.022, 0.075);
const fillingGeometry = new THREE.BoxGeometry(0.104, 0.012, 0.079);
const croissantGeometry = new THREE.TorusGeometry(0.045, 0.02, 8, 16, Math.PI * 1.1);
const bowlGeometry = new THREE.SphereGeometry(
  0.055,
  18,
  8,
  0,
  Math.PI * 2,
  Math.PI / 2,
  Math.PI / 2,
);
const leafGeometry = new THREE.SphereGeometry(0.022, 8, 6);

const materials = new Map<string, THREE.MeshStandardMaterial>();

function material(color: string, side: THREE.Side = THREE.FrontSide): THREE.MeshStandardMaterial {
  const key = `${color}|${side}`;
  let cached = materials.get(key);
  if (!cached) {
    cached = new THREE.MeshStandardMaterial({ color, roughness: 0.75, side });
    materials.set(key, cached);
  }
  return cached;
}

function part(
  geometry: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  return mesh;
}

/** Returns null for an unknown food id so callers can skip attaching. */
export function buildHeldFood(id: FoodId): THREE.Group | null {
  const definition = getFood(id);
  if (!definition) return null;
  const group = new THREE.Group();
  group.name = `held-food-${id}`;

  if (definition.shape === 'sandwich') {
    group.add(part(breadGeometry, material(definition.color), 0, 0.011, 0));
    group.add(part(fillingGeometry, material(definition.accent), 0, 0.028, 0));
    group.add(part(breadGeometry, material(definition.color), 0, 0.045, 0));
  } else if (definition.shape === 'croissant') {
    const body = part(croissantGeometry, material(definition.color), 0, 0.02, 0);
    body.rotation.x = Math.PI / 2;
    group.add(body);
  } else {
    group.add(part(bowlGeometry, material(definition.color, THREE.DoubleSide), 0, 0.055, 0));
    group.add(part(leafGeometry, material(definition.accent), -0.018, 0.05, 0.01));
    group.add(part(leafGeometry, material(definition.accent), 0.018, 0.052, -0.008));
    group.add(part(leafGeometry, material(definition.accent), 0, 0.058, 0.004));
  }
  return group;
}

/** The mesh for any held café item. */
export function buildHeldItem(kind: ConsumableKind, itemId: string): THREE.Group | null {
  if (kind === 'drink') {
    return buildHeldDrink(itemId as Parameters<typeof buildHeldDrink>[0]);
  }
  return buildHeldFood(itemId as FoodId);
}
