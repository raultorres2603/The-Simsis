import { homePlan } from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useReducedMotion } from '../../../boot/useReducedMotion';
import { useWorldStore } from '../../../state/useWorldStore';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { localPlayerRuntime } from '../../systems/localPlayer';
import { disposeSlots } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import { CLEAR_ALPHA, type FinishMaterials } from './finishMaterials';
import {
  buildDoorLeaf,
  buildFadingWalls,
  doorIsOpen,
  fadeWalls,
  leafOpacity,
  type DoorLeaf,
} from './innerWalls';
import type { ShownWalls } from './homeSurfaces';

/** How fast a door turns: it is open in about a third of a second. */
const DOOR_SPEED = 9;
const NOWHERE = { x: 99, z: 99 } as const;

interface Props {
  materials: MallMaterials;
  finishes: FinishMaterials;
  structure: HomeStructure;
  /** Without the changes of the editor, where whole walls are never shown. */
  saved: HomeStructure;
  shown: ShownWalls;
  detail: DetailLevel;
}

/** A door leaf that opens for the player, and fades when it would hide them. */
function Door({ leaf, materials }: { leaf: DoorLeaf; materials: MallMaterials }) {
  const pivot = useRef<THREE.Group>(null);
  const turn = useRef(0);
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
    // Nobody goes through the doors of a flat that is being edited, nor behind them.
    const player = useWorldStore.getState().homeEditor ? NOWHERE : localPlayerRuntime.position;
    const angle = doorIsOpen(leaf.door, player) ? leaf.openAngle : 0;
    turn.current = reducedMotion
      ? angle
      : THREE.MathUtils.damp(turn.current, angle, DOOR_SPEED, delta);
    group.rotation.y = leaf.closedAngle + turn.current;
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
    <group ref={pivot} position={[...leaf.pivot]} rotation-y={leaf.closedAngle}>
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
function FullWalls({
  materials,
  finishes,
  saved,
}: Pick<Props, 'materials' | 'finishes' | 'saved'>) {
  const built = useMemo(() => buildFadingWalls(saved), [saved]);
  useEffect(() => () => built?.geometry.dispose(), [built]);
  const plaster = useMemo(() => {
    const material = materials.slots.plaster.clone();
    material.transparent = true;
    material.vertexColors = true;
    material.alphaTest = CLEAR_ALPHA;
    return material;
  }, [materials]);
  useEffect(() => () => plaster.dispose(), [plaster]);
  const painted = useMemo(
    () => built?.slots.map((slot) => (slot === 'plaster' ? plaster : finishes.get(slot, true))),
    [built, finishes, plaster],
  );

  const seen = useRef<{ walls: unknown; x: number; z: number } | null>(null);
  useFrame(() => {
    if (!built) return;
    const { x, z } = localPlayerRuntime.position;
    const last = seen.current;
    if (last?.walls === built && last.x === x && last.z === z) return;
    seen.current = { walls: built, x, z };
    fadeWalls(built, { x, z });
  });

  return built && painted ? (
    <mesh
      geometry={built.geometry}
      material={painted}
      position={[...built.centre]}
      castShadow
      receiveShadow
    />
  ) : null;
}

/**
 * The parts of the inner walls that move or fade (TASK-074): the doors and the whole walls. The rest
 * is in the shell of the flat. They stay mounted while hidden: the boot compile covers them, so
 * changing the view links no shader.
 */
export function HouseWalls({ materials, finishes, structure, saved, shown, detail }: Props) {
  const leaves = useMemo(
    () => homePlan(structure).doorways.map((door) => buildDoorLeaf(door, detail)),
    [structure, detail],
  );
  useEffect(
    () => () => {
      for (const leaf of leaves) disposeSlots(leaf.geometries);
    },
    [leaves],
  );

  return (
    <>
      <group visible={shown === 'full'}>
        <FullWalls materials={materials} finishes={finishes} saved={saved} />
      </group>
      <group visible={shown === 'half' || shown === 'full'}>
        {leaves.map((leaf) => (
          <Door key={leaf.door.id} leaf={leaf} materials={materials} />
        ))}
      </group>
    </>
  );
}
