import {
  BENCH_FOOTPRINT,
  CHARACTER_STANDING_HALF_WIDTH,
  getWorld,
  isClearStep,
  type MapId,
  type WalkabilityGrid,
  type WorldGeometry,
} from '@the-simsis/game-config';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useWorldStore } from '../../state/useWorldStore';
import { localPlayerRuntime } from '../systems/localPlayer';
import { getNavGrid } from '../world/activeWorld';

const WALKABLE_COLOR = new THREE.Color(0x44ff44);
const BLOCKED_COLOR = new THREE.Color(0xff4444);
const CELL_OPACITY = 0.12;
const MAX_PATH_POINTS = 64;
const CLEAR_SEGMENT = new THREE.Color(0xffff00);
const BLOCKED_SEGMENT = new THREE.Color(0xff0000);
const FOOTPRINT_COLOR = 0x2266ff;

/** Every cell of the grid as a flat tile: green walkable, red blocked. */
function NavCells({ grid }: { grid: WalkabilityGrid }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = grid.columns * grid.rows;

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const size = grid.cellSize * 0.9;
    for (let row = 0; row < grid.rows; row++) {
      for (let col = 0; col < grid.columns; col++) {
        const index = row * grid.columns + col;
        dummy.position.set(
          grid.minX + (col + 0.5) * grid.cellSize,
          0.02,
          grid.minZ + (row + 0.5) * grid.cellSize,
        );
        dummy.scale.set(size, 0.005, size);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, grid.cells[index] === 1 ? WALKABLE_COLOR : BLOCKED_COLOR);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [grid]);

  return (
    <instancedMesh
      key={count}
      ref={meshRef}
      args={[undefined, undefined, count]}
      frustumCulled={false}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial transparent opacity={CELL_OPACITY} depthWrite={false} />
    </instancedMesh>
  );
}

/** Outlines of the colliders the planner and the body test against. */
function Footprints({ geometry }: { geometry: WorldGeometry }) {
  const lines = useMemo(() => {
    const points: number[] = [];
    const loop = (corners: [number, number][]): void => {
      corners.forEach(([x, z], index) => {
        const [nextX, nextZ] = corners[(index + 1) % corners.length]!;
        points.push(x, 0.04, z, nextX, 0.04, nextZ);
      });
    };
    for (const box of geometry.colliders) {
      if (box.label.startsWith('bench-')) continue;
      loop([
        [box.minX, box.minZ],
        [box.maxX, box.minZ],
        [box.maxX, box.maxZ],
        [box.minX, box.maxZ],
      ]);
    }
    for (const bench of geometry.benches) {
      const cos = Math.cos(bench.rotation);
      const sin = Math.sin(bench.rotation);
      const corner = (x: number, z: number): [number, number] => [
        bench.position.x + x * cos + z * sin,
        bench.position.z - x * sin + z * cos,
      ];
      const { halfWidth: w, halfDepth: d } = BENCH_FOOTPRINT;
      loop([corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)]);
    }
    const fountain = geometry.fountain;
    if (fountain) {
      loop(
        Array.from({ length: 32 }, (_, index): [number, number] => {
          const angle = (index / 32) * Math.PI * 2;
          return [
            fountain.x + Math.cos(angle) * fountain.radius,
            fountain.z + Math.sin(angle) * fountain.radius,
          ];
        }),
      );
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    return buffer;
  }, [geometry]);

  useEffect(() => () => lines.dispose(), [lines]);

  return (
    <lineSegments geometry={lines} frustumCulled={false}>
      <lineBasicMaterial color={FOOTPRINT_COLOR} />
    </lineSegments>
  );
}

/** Body clearance ring, route segments, route target and re-plan count. */
function Walker({ geometry }: { geometry: WorldGeometry }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const targetRef = useRef<THREE.Mesh>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const route = useMemo(() => {
    const buffer = new THREE.BufferGeometry();
    const vertices = MAX_PATH_POINTS * 2;
    buffer.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3));
    buffer.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3));
    return buffer;
  }, []);

  useEffect(() => () => route.dispose(), [route]);

  useFrame(() => {
    const { position, activePath, walkRetries } = localPlayerRuntime;
    ringRef.current?.position.set(position.x, 0.06, position.z);

    const positions = route.getAttribute('position') as THREE.BufferAttribute;
    const colors = route.getAttribute('color') as THREE.BufferAttribute;
    const points = Math.min(activePath?.length ?? 0, MAX_PATH_POINTS);
    for (let index = 0; index < points; index++) {
      const from = index === 0 ? position : activePath![index - 1]!;
      const to = activePath![index]!;
      const color = isClearStep(from, to, geometry) ? CLEAR_SEGMENT : BLOCKED_SEGMENT;
      positions.setXYZ(index * 2, from.x, 0.08, from.z);
      positions.setXYZ(index * 2 + 1, to.x, 0.08, to.z);
      colors.setXYZ(index * 2, color.r, color.g, color.b);
      colors.setXYZ(index * 2 + 1, color.r, color.g, color.b);
    }
    route.setDrawRange(0, points * 2);
    positions.needsUpdate = true;
    colors.needsUpdate = true;

    const target = points > 0 ? activePath![points - 1]! : null;
    const marker = targetRef.current;
    if (marker) {
      marker.visible = target !== null;
      if (target) marker.position.set(target.x, 0.08, target.z);
    }
    if (labelRef.current) {
      labelRef.current.textContent = `re-plans ${walkRetries}${target ? '' : ' (idle)'}`;
    }
  });

  return (
    <>
      <mesh ref={ringRef} rotation-x={-Math.PI / 2}>
        <ringGeometry
          args={[CHARACTER_STANDING_HALF_WIDTH - 0.02, CHARACTER_STANDING_HALF_WIDTH, 32]}
        />
        <meshBasicMaterial color={0x00ffff} depthWrite={false} />
        <Html>
          <div
            ref={labelRef}
            style={{
              background: '#000a',
              color: '#fff',
              font: '11px monospace',
              padding: '1px 4px',
              whiteSpace: 'nowrap',
              pointerEvents: 'none',
            }}
          />
        </Html>
      </mesh>
      <lineSegments geometry={route} frustumCulled={false}>
        <lineBasicMaterial vertexColors depthTest={false} />
      </lineSegments>
      <mesh ref={targetRef} visible={false}>
        <sphereGeometry args={[0.09, 12, 8]} />
        <meshBasicMaterial color={CLEAR_SEGMENT} />
      </mesh>
    </>
  );
}

/**
 * Dev-only navigation overlay (`?debugPath=1`): walkable and blocked cells,
 * prop footprints, body clearance, the current route and its re-plan count.
 * Guarded by `import.meta.env.DEV` at the import/mount site, so the module is
 * tree-shaken from production bundles.
 */
export function DebugPathOverlay() {
  const mapId: MapId = useWorldStore((state) => state.mapId);
  const geometry = getWorld(mapId).geometry;
  return (
    <>
      <NavCells grid={getNavGrid(mapId)} />
      <Footprints geometry={geometry} />
      <Walker geometry={geometry} />
    </>
  );
}
