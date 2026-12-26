import { HOUSE_BOUNDS, HOUSE_DOOR_X } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { getDeliveryPlan } from '../../../home/homeDelivery';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { SlotMeshes } from '../mall/MallFurnishing';
import { PartBuilder, disposeSlots, type SlotGeometries } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import { deliverySeconds } from './delivery/deliveryClock';
import { ramp } from './delivery/jobTimeline';
import { FRONT_DOOR } from './homeSurfaces';

/** A little past square, clear of the way in. */
const OPEN_ANGLE = -1.7;
/** Seconds from asking to opening, and from the last worker to closing. */
const OPENS = { from: 0.35, to: 1.05 } as const;
const CLOSES_IN = 0.8;

/** The leaf from its hinge, on the west side: open, it hides nobody from the camera. */
function buildLeaf(detail: DetailLevel): SlotGeometries {
  const builder = new PartBuilder(detail);
  const { width, height, handle } = FRONT_DOOR;
  const middle = width / 2;
  builder.box(
    'wood',
    width - 0.01,
    height - 0.01,
    0.05,
    {
      x: middle,
      y: height / 2,
    },
    0.01,
  );
  for (const side of [-1, 1]) {
    builder.box(
      'brass',
      0.13,
      0.025,
      0.05,
      { x: middle + handle.x, y: handle.y, z: side * 0.05 },
      0.008,
    );
  }
  builder.cylinder('brass', 0.014, 0.014, 0.07, { x: middle, y: 1.5, rx: Math.PI / 2 }, 10);
  return builder.build();
}

/** How open the front door is, 0 to 1: only the workers open it (TASK-082). */
export function doorOpening(seconds: number | null, endsAt: number): number {
  if (seconds === null) return 0;
  return ramp(seconds, OPENS.from, OPENS.to) * (1 - ramp(seconds, endsAt, endsAt + CLOSES_IN));
}

export function FrontDoor({
  materials,
  detail,
}: {
  materials: MallMaterials;
  detail: DetailLevel;
}) {
  const leaf = useRef<THREE.Group>(null);
  const geometries = useMemo(() => buildLeaf(detail), [detail]);
  useEffect(() => () => disposeSlots(geometries), [geometries]);

  useFrame(() => {
    const seconds = deliverySeconds();
    const open = seconds === null ? 0 : doorOpening(seconds, getDeliveryPlan()?.endsAt ?? 0);
    if (leaf.current) leaf.current.rotation.y = open * OPEN_ANGLE;
  });

  return (
    <group ref={leaf} position={[HOUSE_DOOR_X - FRONT_DOOR.width / 2, 0, HOUSE_BOUNDS.minZ + 0.03]}>
      <SlotMeshes geometries={geometries} materials={materials} />
    </group>
  );
}
