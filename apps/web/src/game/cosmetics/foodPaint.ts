import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Food and tableware are procedural and coloured by vertex, so everything edible shares one material
 * (TASK-070, TASK-087). Sizes are metres.
 */

export const foodMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
export const crockery = new THREE.MeshStandardMaterial({
  color: '#f4f1ea',
  roughness: 0.25,
  side: THREE.DoubleSide,
});
export const cutlerySteel = new THREE.MeshStandardMaterial({
  color: '#c9ccd0',
  roughness: 0.28,
  metalness: 0.9,
});

/** Paints a plain geometry so it can be merged into the shared vertex-coloured material. */
export function painted(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
): THREE.BufferGeometry {
  const { r, g, b } = new THREE.Color(color);
  const count = geometry.getAttribute('position').count;
  const values = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) values.set([r, g, b], index * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(values, 3));
  geometry.deleteAttribute('uv');
  return geometry;
}

/** Joins the parts and frees them. */
export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const loose = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const result = mergeGeometries(loose);
  for (const part of [...parts, ...loose]) part.dispose();
  return result;
}

type Point = readonly [number, number, number];

/** A soft lump: a leaf, a potato, a piece of meat. */
export function lump(
  color: string,
  radius: number,
  at: Point,
  { scale = [1, 1, 1], turn = [0, 0, 0] }: { scale?: Point; turn?: Point } = {},
): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(radius, 12, 9)
    .scale(...scale)
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')))
    .translate(...at);
  return painted(geometry, color);
}

export function block(
  color: string,
  size: Point,
  at: Point,
  turn: Point = [0, 0, 0],
): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(...size)
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')))
    .translate(...at);
  return painted(geometry, color);
}

/** A disc or a short tube, upright unless it is turned. */
export function round(
  color: string,
  [radius, height]: readonly [number, number],
  at: Point,
  turn: Point = [0, 0, 0],
  sides = 14,
): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, sides)
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')))
    .translate(...at);
  return painted(geometry, color);
}

export interface SectorShape {
  readonly inner: number;
  readonly outer: number;
  /** In radians. */
  readonly from: number;
  readonly to: number;
  readonly bottom: number;
  readonly top: number;
}

/** A piece of something round and flat, as a slice of omelette: its top, its rim and its cuts have a colour. */
export function sector(
  { inner, outer, from, to, bottom, top }: SectorShape,
  colors: { readonly top: string; readonly rim: string; readonly cut: string },
): THREE.BufferGeometry {
  const steps = Math.max(2, Math.ceil((to - from) / 0.22));
  const positions: number[] = [];
  const values: number[] = [];
  const quad = (color: THREE.Color, ...corners: Point[]): void => {
    for (const index of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[index]!);
      values.push(color.r, color.g, color.b);
    }
  };
  const at = (radius: number, angle: number, y: number): Point => [
    Math.sin(angle) * radius,
    y,
    Math.cos(angle) * radius,
  ];
  const [topColor, rim, cut] = [colors.top, colors.rim, colors.cut].map(
    (color) => new THREE.Color(color),
  ) as [THREE.Color, THREE.Color, THREE.Color];
  for (let step = 0; step < steps; step += 1) {
    const [a, b] = [step, step + 1].map((index) => from + ((to - from) * index) / steps) as [
      number,
      number,
    ];
    quad(topColor, at(inner, a, top), at(outer, a, top), at(outer, b, top), at(inner, b, top));
    quad(rim, at(outer, a, bottom), at(outer, b, bottom), at(outer, b, top), at(outer, a, top));
    if (inner > 0) {
      quad(cut, at(inner, b, bottom), at(inner, a, bottom), at(inner, a, top), at(inner, b, top));
    }
  }
  quad(
    cut,
    at(inner, from, bottom),
    at(outer, from, bottom),
    at(outer, from, top),
    at(inner, from, top),
  );
  quad(cut, at(outer, to, bottom), at(inner, to, bottom), at(inner, to, top), at(outer, to, top));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(values, 3));
  geometry.computeVertexNormals();
  return geometry;
}
