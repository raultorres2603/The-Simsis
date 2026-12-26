import { cellsToWorld, footprint, getFurniture } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Over the floor and the rugs. */
const HEIGHT = 0.02;
const TAPE = 0.035;
/** Painter's tape: it is not the colour of any floor. */
const COLOUR = '#3f86c6';

/** The outline of each piece that stands on the floor, stuck with tape. Null when there is none. */
export function buildPlaceMarks(items: readonly HomeItem[]): THREE.BufferGeometry | null {
  const strips = items.flatMap(({ sku, at }) => {
    const piece = getFurniture(sku);
    if (!piece || !at || (piece.layer !== 'floor' && piece.layer !== 'rug')) return [];
    const { minX, maxX, minZ, maxZ } = cellsToWorld(footprint(piece, at));
    const [width, depth] = [maxX - minX - 0.04, maxZ - minZ - 0.04];
    const [x, z] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
    const strip = (w: number, d: number, dx: number, dz: number) =>
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x + dx, HEIGHT, z + dz);
    return [-1, 1].flatMap((side) => [
      strip(width, TAPE, 0, (side * (depth - TAPE)) / 2),
      strip(TAPE, depth, (side * (width - TAPE)) / 2, 0),
    ]);
  });
  if (strips.length === 0) return null;
  const merged = mergeGeometries(strips);
  for (const strip of strips) strip.dispose();
  return merged;
}

/** Where the pieces on order will go (TASK-082). */
export function PlaceMarks({ items }: { items: readonly HomeItem[] }) {
  const geometry = useMemo(() => buildPlaceMarks(items), [items]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshLambertMaterial color={COLOUR} />
    </mesh>
  );
}
