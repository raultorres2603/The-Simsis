import { HOUSE_DOORWAYS } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useReducedMotion } from '../../../boot/useReducedMotion';
import { useGameStore } from '../../../state/useGameStore';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { localPlayerRuntime } from '../../systems/localPlayer';
import { SlotMeshes } from '../mall/MallFurnishing';
import { disposeSlots } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import {
  buildDoorLeaf,
  buildFadingWalls,
  buildInnerTrim,
  doorIsOpen,
  fadeWall,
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
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

/** The whole walls, which fade between the player and the camera. */
function FadingWalls({ materials }: { materials: MallMaterials }) {
  const walls = useMemo(() => buildFadingWalls(), []);
  useEffect(
    () => () => {
      for (const wall of walls) wall.geometry.dispose();
    },
    [walls],
  );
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
    for (const wall of walls) fadeWall(wall, last);
  });

  return (
    <>
      {walls.map((wall) => (
        <mesh
          key={wall.id}
          geometry={wall.geometry}
          material={plaster}
          position={[...wall.centre]}
          castShadow
          receiveShadow
        />
      ))}
    </>
  );
}

/**
 * The inner walls of the flat as the player chose to see them (TASK-074). The three views are always
 * mounted and only one is visible: the boot compile covers them all, so changing links no shader.
 */
export function HouseWalls({ materials, detail }: Props) {
  const view = useGameStore((state) => state.wallView);
  const built = useMemo(
    () => ({
      trims: {
        baseboard: buildInnerTrim('baseboard', detail),
        half: buildInnerTrim('half', detail),
        full: buildInnerTrim('full', detail),
      },
      leaves: HOUSE_DOORWAYS.map((door) => buildDoorLeaf(door, detail)),
    }),
    [detail],
  );
  useEffect(
    () => () => {
      for (const trim of Object.values(built.trims)) disposeSlots(trim);
      for (const leaf of built.leaves) disposeSlots(leaf.geometries);
    },
    [built],
  );

  return (
    <>
      {(['baseboard', 'half', 'full'] as const).map((option) => (
        <group key={option} visible={view === option}>
          <SlotMeshes geometries={built.trims[option]} materials={materials} />
          {option === 'full' ? <FadingWalls materials={materials} /> : null}
        </group>
      ))}
      <group visible={view !== 'baseboard'}>
        {built.leaves.map((leaf) => (
          <Door key={leaf.door.id} leaf={leaf} materials={materials} />
        ))}
      </group>
    </>
  );
}
