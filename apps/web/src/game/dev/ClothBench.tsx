import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clothDebug } from '../cloth/clothDebug';
import { CAPSULE_SIZE } from '../cloth/clothColliders';
import type { FabricId } from '../cloth/clothFile';
import CLOTH_GARMENTS from '../cloth/clothGarments.json';
import { FABRICS } from '../cloth/fabrics';

/**
 * TASK-096: the bench of the cloth, in the character probe.
 *
 * - `bench=1` shows the lists of garments, fabrics and motions
 * - `grid=1` draws the simulated grid and the capsules of the body over the garment
 * - `fabric=<id>` makes the garment of another fabric
 * - `cloth=all` lets every character of a gallery move its clothes, whatever they cost
 */
const MOTIONS = ['idle', 'walk', 'run', 'stopgo', 'turn', 'sit', 'gesture', 'sleep'] as const;
const MOST_LINES = 60_000;
const RING = 12;

const query = () => new URLSearchParams(window.location.search);

export function setUpClothBench(): void {
  const params = query();
  clothDebug.isUnlimited = params.get('cloth') === 'all';
  const fabric = params.get('fabric');
  clothDebug.fabric = fabric && fabric in FABRICS ? (fabric as FabricId) : null;
}

function choose(name: string, value: string): void {
  const params = query();
  params.set(name, value);
  window.location.search = params.toString();
}

function Choice({ name, options }: { name: string; options: readonly string[] }) {
  return (
    <label>
      {name}{' '}
      <select
        value={query().get(name) ?? ''}
        onChange={(event) => choose(name, event.target.value)}
      >
        <option value="">-</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}

export function ClothBenchPanel() {
  if (query().get('bench') !== '1') return null;
  return (
    <div
      style={{ position: 'absolute', top: 8, left: 8, display: 'grid', gap: 6, color: '#1b1b1b' }}
    >
      <Choice name="worn" options={CLOTH_GARMENTS} />
      <Choice name="fabric" options={Object.keys(FABRICS)} />
      <Choice name="motion" options={MOTIONS} />
      <Choice name="grid" options={['1']} />
    </div>
  );
}

/** Lines that are written again in every frame. */
class LineBuffer {
  readonly geometry = new THREE.BufferGeometry();
  private readonly at = new THREE.BufferAttribute(new Float32Array(MOST_LINES * 6), 3);
  private count = 0;

  constructor() {
    this.geometry.setAttribute('position', this.at);
  }

  clear(): void {
    this.count = 0;
  }

  add(from: ArrayLike<number>, a: number, to: ArrayLike<number>, b: number): void {
    if (this.count >= MOST_LINES * 2) return;
    this.at.setXYZ(this.count, from[a]!, from[a + 1]!, from[a + 2]!);
    this.at.setXYZ(this.count + 1, to[b]!, to[b + 1]!, to[b + 2]!);
    this.count += 2;
  }

  finish(): void {
    this.at.needsUpdate = true;
    this.geometry.setDrawRange(0, this.count);
  }
}

const axis = new THREE.Vector3();
const side = new THREE.Vector3();
const other = new THREE.Vector3();

/** A ring at each end and the lines between them. */
function addCapsule(lines: LineBuffer, capsules: Float32Array, at: number): void {
  if (capsules[at + 3]! < 0) return;
  axis.set(
    capsules[at + 4]! - capsules[at]!,
    capsules[at + 5]! - capsules[at + 1]!,
    capsules[at + 6]! - capsules[at + 2]!,
  );
  side.set(1, 0, 0);
  if (Math.abs(axis.x) > axis.length() * 0.8) side.set(0, 1, 0);
  side.cross(axis).normalize();
  other.crossVectors(axis, side).normalize();
  const rings = [new Float32Array((RING + 1) * 3), new Float32Array((RING + 1) * 3)] as const;
  rings.forEach((ring, end) => {
    const radius = capsules[at + end * 4 + 3]!;
    for (let i = 0; i <= RING; i += 1) {
      const angle = (i / RING) * Math.PI * 2;
      const [x, y] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      for (let k = 0; k < 3; k += 1)
        ring[i * 3 + k] =
          capsules[at + end * 4 + k]! + side.getComponent(k) * x + other.getComponent(k) * y;
    }
  });
  for (let i = 0; i < RING; i += 1) {
    lines.add(rings[0], i * 3, rings[0], i * 3 + 3);
    lines.add(rings[1], i * 3, rings[1], i * 3 + 3);
    lines.add(rings[0], i * 3, rings[1], i * 3);
  }
}

function addGrid(
  lines: LineBuffer,
  at: Float32Array,
  { columns, rows, isRing }: { columns: number; rows: number; isRing: boolean },
): void {
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1) {
      const here = (row * columns + column) * 3;
      if (row + 1 < rows) lines.add(at, here, at, here + columns * 3);
      if (column + 1 < columns) lines.add(at, here, at, here + 3);
      else if (isRing) lines.add(at, here, at, row * columns * 3);
    }
}

/** The grids in red and the capsules in blue, on top of everything. */
export function ClothView() {
  const isShown = useMemo(() => query().get('grid') === '1', []);
  const grid = useMemo(() => new LineBuffer(), []);
  const body = useMemo(() => new LineBuffer(), []);
  useEffect(
    () => () => {
      grid.geometry.dispose();
      body.geometry.dispose();
    },
    [body, grid],
  );
  useFrame(() => {
    if (!isShown) return;
    grid.clear();
    body.clear();
    for (const { shownParts } of clothDebug.worn)
      for (const part of shownParts) {
        const { drawn, capsules, size } = part.view();
        addGrid(grid, drawn, size);
        for (let i = 0; i < capsules.length; i += CAPSULE_SIZE) addCapsule(body, capsules, i);
      }
    grid.finish();
    body.finish();
  });
  if (!isShown) return null;
  return (
    <>
      <lineSegments geometry={grid.geometry} frustumCulled={false} renderOrder={10}>
        <lineBasicMaterial color="#e0193c" depthTest={false} transparent opacity={0.7} />
      </lineSegments>
      <lineSegments geometry={body.geometry} frustumCulled={false} renderOrder={9}>
        <lineBasicMaterial color="#1747d1" depthTest={false} transparent opacity={0.5} />
      </lineSegments>
    </>
  );
}
