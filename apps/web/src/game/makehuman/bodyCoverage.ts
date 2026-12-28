import * as THREE from 'three';

/**
 * Body triangles under opaque clothes are not drawn: the skin cannot poke
 * through a sleeve and the GPU skips it. Each worn file says which vertices of
 * the MakeHuman base mesh it covers; the body keeps those ids in `_vid`.
 */

export const BODY_VERTEX_COUNT = 13380;
const BYTES = Math.ceil(BODY_VERTEX_COUNT / 8);

/** Decodes the base64 bit set of a worn file. Anything malformed covers nothing. */
export function decodeVertexBits(value: unknown): Uint8Array {
  const bits = new Uint8Array(BYTES);
  if (typeof value !== 'string') return bits;
  let text: string;
  try {
    text = atob(value);
  } catch {
    return bits;
  }
  for (let i = 0; i < Math.min(BYTES, text.length); i += 1) bits[i] = text.charCodeAt(i);
  return bits;
}

export function unionBits(sets: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(BYTES);
  for (const set of sets) for (let i = 0; i < BYTES; i += 1) out[i]! |= set[i] ?? 0;
  return out;
}

export function isMakeHumanBody(geometry: THREE.BufferGeometry): boolean {
  return geometry.hasAttribute('_vid');
}

/**
 * The body without the triangles whose three corners are covered. It shares
 * every vertex buffer with `source`; release it with `disposeSharedGeometry`. It is `source` itself when
 * nothing is covered.
 */
export function coveredBody(
  source: THREE.BufferGeometry,
  hidden: Uint8Array,
): THREE.BufferGeometry {
  const ids = source.getAttribute('_vid');
  const index = source.getIndex();
  if (!ids || !index) return source;
  const covered = new Uint8Array(ids.count);
  for (let i = 0; i < ids.count; i += 1) {
    const id = ids.getX(i);
    covered[i] = (hidden[id >> 3] ?? 0) & (1 << (id & 7)) ? 1 : 0;
  }
  const hides = (a: number, b: number, c: number) =>
    Boolean(covered[a] && covered[b] && covered[c]);
  // Nothing to hide: sharing the source also shares what the GPU keeps for its face shapes.
  let any = false;
  for (let i = 0; i < index.count && !any; i += 3)
    any = hides(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  return any ? withoutTriangles(source, hides) : source;
}

/**
 * A copy of an indexed geometry without the triangles `drop` selects. It shares every
 * vertex buffer with `source`: release it with `disposeSharedGeometry`.
 */
export function withoutTriangles(
  source: THREE.BufferGeometry,
  drop: (a: number, b: number, c: number) => boolean,
): THREE.BufferGeometry {
  const index = source.getIndex()!;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    if (!drop(a, b, c)) kept.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.name = source.name;
  for (const [name, attribute] of Object.entries(source.attributes)) {
    out.setAttribute(name, attribute);
  }
  for (const [name, targets] of Object.entries(source.morphAttributes)) {
    out.morphAttributes[name as 'position'] = targets;
  }
  out.morphTargetsRelative = source.morphTargetsRelative;
  out.setIndex(kept);
  out.boundingBox = source.boundingBox;
  out.boundingSphere = source.boundingSphere;
  return out;
}

/**
 * Frees the index and the vertex buffers named in `userData.own`: disposing the shared
 * ones would break the other characters.
 */
export function disposeSharedGeometry(geometry: THREE.BufferGeometry): void {
  const own = (geometry.userData.own ?? []) as readonly string[];
  for (const name of Object.keys(geometry.attributes)) {
    if (!own.includes(name)) geometry.deleteAttribute(name);
  }
  geometry.dispose();
}
