import {
  CELL_SIZE,
  GRID_CELL_COUNT,
  GRID_COLUMNS,
  GRID_ROWS,
  walkabilityGrid,
  WORLD_BOUNDS,
} from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useRef, useMemo } from 'react';
import * as THREE from 'three';
import { localPlayerRuntime } from '../systems/localPlayer';

const WALKABLE_COLOR = new THREE.Color(0x44ff44);
const BLOCKED_COLOR = new THREE.Color(0xff4444);
const WALKABLE_OPACITY = 0.08;
const PATH_OPACITY = 0.6;
const MAX_PATH_CELLS = 200;

/**
 * Dev-only debug overlay: renders the walkability grid as flat colored boxes
 * at y=0.01. Green for walkable, red for blocked. Guarded by
 * `import.meta.env.DEV` at the import/mount site so this entire module is
 * tree-shaken from production bundles.
 */
export function DebugPathOverlay() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const initialized = useRef(false);

  const { count, dummy } = useMemo(() => {
    return {
      count: GRID_CELL_COUNT,
      dummy: new THREE.Object3D(),
    };
  }, []);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    if (!initialized.current) {
      const cellSize = CELL_SIZE;
      const boxSize = cellSize * 0.95;

      for (let row = 0; row < GRID_ROWS; row++) {
        for (let col = 0; col < GRID_COLUMNS; col++) {
          const idx = row * GRID_COLUMNS + col;
          const walkable = walkabilityGrid.cells[idx] === 1;

          const x = WORLD_BOUNDS.minX + (col + 0.5) * cellSize;
          const z = WORLD_BOUNDS.minZ + (row + 0.5) * cellSize;

          dummy.position.set(x, 0.01, z);
          dummy.scale.set(boxSize, 0.01, boxSize);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);

          const color = walkable ? WALKABLE_COLOR : BLOCKED_COLOR;
          mesh.setColorAt(idx, color);
        }
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      initialized.current = true;
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial transparent opacity={WALKABLE_OPACITY} depthWrite={false} vertexColors />
    </instancedMesh>
  );
}

const PATH_COLOR_OPAQUE = new THREE.Color(0xffff00);

/** Renders active pathfinding waypoints as bright yellow boxes. */
export function DebugPathLine() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const path = localPlayerRuntime.activePath;
    const cellSize = CELL_SIZE;
    const boxSize = cellSize * 0.8;
    const pathLen = path ? Math.min(path.length, MAX_PATH_CELLS) : 0;

    for (let i = 0; i < MAX_PATH_CELLS; i++) {
      if (i < pathLen && path) {
        const wp = path[i]!;
        dummy.position.set(wp.x, 0.05, wp.z);
        dummy.scale.set(boxSize, 0.05, boxSize);
      } else {
        dummy.position.set(0, -100, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, MAX_PATH_CELLS]}
      frustumCulled={false}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial
        color={PATH_COLOR_OPAQUE}
        transparent
        opacity={PATH_OPACITY}
        depthWrite={false}
      />
    </instancedMesh>
  );
}
