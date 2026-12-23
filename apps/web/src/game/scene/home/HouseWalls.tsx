import { HOUSE_DOORWAYS } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useReducedMotion } from '../../../boot/useReducedMotion';
import { useGameStore } from '../../../state/useGameStore';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { localPlayerRuntime } from '../../systems/localPlayer';
import { disposeSlots } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import {
  buildDoorLeaf,
  buildFadingWalls,
  doorIsOpen,
  fadeWalls,
  leafOpacity,
  type DoorLeaf,
} from './innerWalls';

/** How fast a door turns: it is open in about a third of a second. */
const DOOR_SPEED = 9;
/** Faded this far, a wall leaves no depth behind that would hide or shade what it shows. */
const CLEAR_ALPHA = 0.02;

interface Props {
  materials: MallMaterials;
  detail: DetailLevel;
}

/** A door leaf that opens for the player, and fades when it would hide them. */
function Door({ leaf, materials }: { leaf: DoorLeaf; materials: MallMaterials }) {
  const pivot = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  // Its own copies: the opacity is the door's, not the one of every piece of wood in the flat.
  const own = useMemo(() => {
    const copy = (source: THREE.Material) => {
      const material = source.clone();
      material.transparent = true;
      return material;
    };
    return { wood: copy(materials.slots.wood), brass: copy(materials.slots.brass) };
  }, [materials]);
  useEffect(
    () => () => {
      own.wood.dispose();
      own.brass.dispose();
    },
    [own],
  );

  useFrame((_, delta) => {
    const group = pivot.current;
    if (!group) return;
    const player = localPlayerRuntime.position;
    const angle = doorIsOpen(leaf.door, player) ? leaf.openAngle : 0;
    group.rotation.y = reducedMotion
      ? angle
      : THREE.MathUtils.damp(group.rotation.y, angle, DOOR_SPEED, delta);
    const opacity = leafOpacity(
      player,
      leaf.pivot[0] + Math.sin(group.rotation.y) * leaf.centreZ,
      leaf.pivot[2] + Math.cos(group.rotation.y) * leaf.centreZ,
    );
    for (const child of group.children) {
      ((child as THREE.Mesh).material as THREE.Material).opacity = opacity;
    }
  });

  return (
    <group ref={pivot} position={[...leaf.pivot]}>
      {(['wood', 'brass'] as const).map((slot) => (
        <mesh
          key={slot}
          geometry={leaf.geometries[slot]}
          material={own[slot]}
          castShadow={slot === 'wood'}
          receiveShadow
        />
      ))}
    </group>
  );
}

/** The whole walls, which fade between the player and the camera. */
function FullWalls({ materials }: { materials: MallMaterials }) {
  const built = useMemo(() => buildFadingWalls(), []);
  useEffect(() => () => built.geometry.dispose(), [built]);
  const plaster = useMemo(() => {
    const material = materials.slots.plaster.clone();
    material.transparent = true;
    material.vertexColors = true;
    material.alphaTest = CLEAR_ALPHA;
    return material;
  }, [materials]);
  useEffect(() => () => plaster.dispose(), [plaster]);

  const seenFrom = useRef({ x: Number.NaN, z: Number.NaN });
  useFrame(() => {
    const { x, z } = localPlayerRuntime.position;
    const last = seenFrom.current;
    if (last.x === x && last.z === z) return;
    last.x = x;
    last.z = z;
    fadeWalls(built, last);
  });

  return (
    <mesh
      geometry={built.geometry}
      material={plaster}
      position={[...built.centre]}
      castShadow
      receiveShadow
    />
  );
}

/**
 * The parts of the inner walls that move or fade (TASK-074): the doors and the whole walls. The rest
 * is in the shell of the flat. They stay mounted while hidden: the boot compile covers them, so
 * changing the view links no shader.
 */
export function HouseWalls({ materials, detail }: Props) {
  const view = useGameStore((state) => state.wallView);
  const leaves = useMemo(() => HOUSE_DOORWAYS.map((door) => buildDoorLeaf(door, detail)), [detail]);
  useEffect(
    () => () => {
      for (const leaf of leaves) disposeSlots(leaf.geometries);
    },
    [leaves],
  );

  return (
    <>
      <group visible={view === 'full'}>
        <FullWalls materials={materials} />
      </group>
      <group visible={view !== 'baseboard'}>
        {leaves.map((leaf) => (
          <Door key={leaf.door.id} leaf={leaf} materials={materials} />
        ))}
      </group>
    </>
  );
}
