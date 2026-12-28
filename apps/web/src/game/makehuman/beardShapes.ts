import * as THREE from 'three';

/**
 * TASK-089: a beard moves with the mouth. Its file has no face shapes, so each hair takes the movement
 * of the skin nearest to it. Done once for each beard and body, when it is first worn.
 */

/** Only what moves the lower face; brows and lids never reach a beard. */
const LOWER_FACE = /^(jaw|mouth|cheek)/;
/** Side of a search cell, in centimetres (the unit of the bind pose). */
const CELL = 1.5;
/** Beards hang at most this many cells away from the skin they grow from. */
const FURTHEST_CELLS = 8;

type Cells = Map<string, number[]>;

const cellOf = (value: number): number => Math.floor(value / CELL);

/** Vertices of the face that any lower-face shape moves, or that are close to them. */
function skinCells(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Cells {
  const cells: Cells = new Map();
  for (let i = 0; i < position.count; i += 1) {
    const key = `${cellOf(position.getX(i))},${cellOf(position.getY(i))},${cellOf(position.getZ(i))}`;
    const cell = cells.get(key);
    if (cell) cell.push(i);
    else cells.set(key, [i]);
  }
  return cells;
}

const from = new THREE.Vector3();
const to = new THREE.Vector3();

type Offset = readonly [x: number, y: number, z: number];

/** Cells around one, ordered in growing shells: the surface of a cube of side 1, 3, 5... */
const SHELLS: readonly (readonly Offset[])[] = (() => {
  const line = Array.from({ length: FURTHEST_CELLS * 2 + 1 }, (_, i) => i - FURTHEST_CELLS);
  const shells: Offset[][] = Array.from({ length: FURTHEST_CELLS + 1 }, () => []);
  for (const x of line)
    for (const y of line)
      for (const z of line)
        shells[Math.max(Math.abs(x), Math.abs(y), Math.abs(z))]!.push([x, y, z]);
  return shells;
})();

/** The vertex of the skin nearest to `from`; -1 when it is too far. */
function nearestSkin(cells: Cells, position: THREE.BufferAttribute): number {
  const [x, y, z] = [cellOf(from.x), cellOf(from.y), cellOf(from.z)];
  let best = -1;
  let distance = Infinity;
  for (const [shell, offsets] of SHELLS.entries()) {
    if (best >= 0 && (shell - 1) * CELL > Math.sqrt(distance)) break;
    const near = offsets.flatMap(
      ([dx, dy, dz]) => cells.get(`${x + dx},${y + dy},${z + dz}`) ?? [],
    );
    for (const i of near) {
      const d = to.fromBufferAttribute(position, i).distanceToSquared(from);
      if (d < distance) [best, distance] = [i, d];
    }
  }
  return best;
}

/** Gives `beard` the lower-face shapes of `face`. Does nothing the second time. */
export function moveWithFace(beard: THREE.BufferGeometry, face: THREE.Mesh): void {
  const shapes = face.geometry.morphAttributes.position;
  if (beard.morphAttributes.position || !shapes || !face.morphTargetDictionary) return;
  const position = beard.getAttribute('position');
  const skin = face.geometry.getAttribute('position') as THREE.BufferAttribute;
  const cells = skinCells(skin);
  const nearest = new Int32Array(position.count);
  for (let v = 0; v < position.count; v += 1) {
    from.fromBufferAttribute(position, v);
    nearest[v] = nearestSkin(cells, skin);
  }
  beard.morphAttributes.position = Object.entries(face.morphTargetDictionary)
    .filter(([name]) => LOWER_FACE.test(name))
    .map(([name, slot]) => {
      const source = shapes[slot]!;
      const moved = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3);
      nearest.forEach((i, v) => {
        if (i >= 0) moved.setXYZ(v, source.getX(i), source.getY(i), source.getZ(i));
      });
      moved.name = name;
      return moved;
    });
  beard.morphTargetsRelative = true;
}
