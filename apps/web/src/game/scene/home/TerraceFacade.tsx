import { TERRACE_DOORWAY } from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useReducedMotion } from '../../../boot/useReducedMotion';
import { useWorldStore } from '../../../state/useWorldStore';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { localPlayerRuntime } from '../../systems/localPlayer';
import { SlotMeshes } from '../mall/MallFurnishing';
import { disposeSlots } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import { SurfaceMeshes } from './SurfaceMeshes';
import { Curtains } from './Curtains';
import { buildFacade, buildTerraceLeaves, hasClothCurtains, type TerraceLeaf } from './facade';
import { facadeIsDown, facadeView } from './facadeView';
import type { FinishMaterials } from './finishMaterials';
import { buildFacadeFaces } from './homeSurfaces';
import { DOOR_SPEED, doorIsOpen } from './innerWalls';

interface Props {
  materials: MallMaterials;
  finishes: FinishMaterials;
  structure: HomeStructure;
  detail: DetailLevel;
}

/** One leaf of the glazed door, which opens for the player. */
function Leaf({ leaf, materials }: { leaf: TerraceLeaf; materials: MallMaterials }) {
  const pivot = useRef<THREE.Group>(null);
  const reducedMotion = useReducedMotion();
  useFrame((_, delta) => {
    if (!pivot.current) return;
    const { homeEditor } = useWorldStore.getState();
    const isOpen = !homeEditor && doorIsOpen(TERRACE_DOORWAY, localPlayerRuntime.position);
    const angle = isOpen ? leaf.openAngle : 0;
    const { rotation } = pivot.current;
    rotation.y = reducedMotion ? angle : THREE.MathUtils.damp(rotation.y, angle, DOOR_SPEED, delta);
  });
  return (
    <group ref={pivot} position={[TERRACE_DOORWAY.across + 0.05, 0, leaf.z]}>
      <SlotMeshes geometries={leaf.geometries} materials={materials} />
    </group>
  );
}

/**
 * The wall between the flat and its terrace, which goes away while the terrace is used, and the door in
 * it (TASK-086). The frame of the door and the kerb are in the shell of the flat.
 */
export function TerraceFacade({ materials, finishes, structure, detail }: Props) {
  const wall = useRef<THREE.Group>(null);
  const facade = useMemo(() => buildFacade(detail), [detail]);
  useEffect(() => () => disposeSlots(facade), [facade]);
  const faces = useMemo(() => buildFacadeFaces(structure), [structure]);
  const leaves = useMemo(() => buildTerraceLeaves(detail), [detail]);
  useEffect(
    () => () => {
      for (const leaf of leaves) disposeSlots(leaf.geometries);
    },
    [leaves],
  );

  useFrame(() => {
    const { homeEditor } = useWorldStore.getState();
    const { position } = localPlayerRuntime;
    facadeView.isDown = facadeIsDown(position, homeEditor, facadeView.isDown);
    if (wall.current) wall.current.visible = !facadeView.isDown;
  });

  return (
    <>
      <group ref={wall}>
        <SlotMeshes geometries={facade} materials={materials} />
        <SurfaceMeshes surfaces={faces} finishes={finishes} />
        {hasClothCurtains(detail) && <Curtains materials={materials} />}
      </group>
      {leaves.map((leaf) => (
        <Leaf key={leaf.z} leaf={leaf} materials={materials} />
      ))}
    </>
  );
}
