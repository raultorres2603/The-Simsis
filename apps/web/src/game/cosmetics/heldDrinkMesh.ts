import { getDrink, type DrinkId } from '@the-simsis/game-config';
import * as THREE from 'three';

/**
 * The cup a player holds after buying a drink, built in body metres (1 unit = 1 m) so it
 * can be parented to a hand anchor. Geometry and the neutral materials are shared; only the
 * liquid material is cached per colour. Nothing here allocates per frame.
 */
const cupGeometry = new THREE.CylinderGeometry(0.036, 0.026, 0.07, 20, 1, true);
const cupBase = new THREE.CylinderGeometry(0.026, 0.026, 0.006, 20);
const saucerGeometry = new THREE.CylinderGeometry(0.058, 0.05, 0.008, 24);
const handleGeometry = new THREE.TorusGeometry(0.016, 0.004, 8, 14, Math.PI * 1.2);
const tallGlassGeometry = new THREE.CylinderGeometry(0.032, 0.026, 0.13, 20, 1, true);
const paperGeometry = new THREE.CylinderGeometry(0.034, 0.024, 0.11, 20, 1, true);
const lidGeometry = new THREE.CylinderGeometry(0.037, 0.037, 0.008, 20);
const liquidGeometry = new THREE.CylinderGeometry(0.03, 0.024, 1, 20);
const sleeveGeometry = new THREE.CylinderGeometry(0.0345, 0.0295, 0.04, 20, 1, true);

const ceramic = new THREE.MeshStandardMaterial({
  color: '#f4efe6',
  roughness: 0.28,
  side: THREE.DoubleSide,
});
const glass = new THREE.MeshPhysicalMaterial({
  color: '#ffffff',
  roughness: 0.05,
  transmission: 0,
  transparent: true,
  opacity: 0.32,
  side: THREE.DoubleSide,
});
const paper = new THREE.MeshStandardMaterial({
  color: '#f1e7d6',
  roughness: 0.8,
  side: THREE.DoubleSide,
});
const sleeve = new THREE.MeshStandardMaterial({
  color: '#a8794d',
  roughness: 0.9,
  side: THREE.DoubleSide,
});
const lid = new THREE.MeshStandardMaterial({ color: '#2d2a28', roughness: 0.6 });
const liquidMaterials = new Map<string, THREE.MeshStandardMaterial>();

function liquidMaterial(color: string): THREE.MeshStandardMaterial {
  let cached = liquidMaterials.get(color);
  if (!cached) {
    cached = new THREE.MeshStandardMaterial({ color, roughness: 0.3 });
    liquidMaterials.set(color, cached);
  }
  return cached;
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, y: number): THREE.Mesh {
  const part = new THREE.Mesh(geometry, material);
  part.position.y = y;
  return part;
}

function liquid(color: string, height: number, y: number): THREE.Mesh {
  const part = mesh(liquidGeometry, liquidMaterial(color), y);
  part.scale.y = height;
  return part;
}

export interface HeldDrinkVisual {
  readonly object: THREE.Group;
  /** Outer radius at the grip and height of the rim, in metres. */
  readonly radius: number;
  readonly size: number;
  /** Lowers the drink by whole sips. */
  setTaken(taken: number): void;
}

/** Bottom and top of the drink inside each vessel. */
const VESSELS = {
  cup: { floor: 0.012, full: 0.066, radius: 0.036, size: 0.075 },
  glass: { floor: 0.008, full: 0.108, radius: 0.032, size: 0.133 },
  paper: { floor: 0.008, full: 0.1, radius: 0.036, size: 0.12 },
} as const;

/** Returns null for an unknown drink id so callers can skip attaching. */
export function buildHeldDrink(id: DrinkId): HeldDrinkVisual | null {
  const definition = getDrink(id);
  if (!definition) return null;
  const object = new THREE.Group();
  object.name = `held-drink-${id}`;
  const vessel = VESSELS[definition.vessel];

  if (definition.vessel === 'cup') {
    object.add(mesh(cupBase, ceramic, 0.003));
    object.add(mesh(cupGeometry, ceramic, 0.04));
    const handle = mesh(handleGeometry, ceramic, 0.04);
    handle.position.x = 0.036;
    handle.rotation.z = -Math.PI * 0.6;
    object.add(handle);
  } else if (definition.vessel === 'glass') {
    object.add(mesh(tallGlassGeometry, glass, 0.068));
  } else {
    object.add(mesh(paperGeometry, paper, 0.058));
    object.add(mesh(sleeveGeometry, sleeve, 0.058));
    object.add(mesh(lidGeometry, lid, 0.116));
  }

  const drink = liquid(definition.liquid, 1, 0);
  object.add(drink);
  const setTaken = (taken: number): void => {
    const left = Math.max(0, 1 - taken / definition.portions);
    const height = (vessel.full - vessel.floor) * left;
    drink.visible = left > 0;
    // Vessels taper, so a lower drink is also narrower.
    drink.scale.set(0.84 + 0.16 * left, Math.max(height, 1e-4), 0.84 + 0.16 * left);
    drink.position.y = vessel.floor + height / 2;
  };
  setTaken(0);
  return { object, radius: vessel.radius, size: vessel.size, setTaken };
}

/** The saucer stays on the table while the cup is lifted. */
export function buildSaucer(): THREE.Mesh {
  return mesh(saucerGeometry, ceramic, 0.004);
}
