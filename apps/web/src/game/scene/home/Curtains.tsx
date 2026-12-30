import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useReducedMotion } from '../../../boot/useReducedMotion';
import { localPlayerRuntime } from '../../systems/localPlayer';
import { motionSchedulerFor } from '../../wardrobe/motionScheduler';
import type { MallMaterials } from '../mall/mallMaterials';
import { createCurtains } from './curtainCloth';

/** The curtains of the flat as cloth (TASK-096). Only for the qualities that have time for it. */
export function Curtains({ materials }: { materials: MallMaterials }) {
  const curtains = useMemo(() => createCurtains(), []);
  const reducedMotion = useReducedMotion();
  useEffect(() => () => curtains.forEach((curtain) => curtain.dispose()), [curtains]);
  useFrame(({ camera }, delta) => {
    if (reducedMotion) return;
    const start = performance.now();
    let isMoving = false;
    for (const curtain of curtains)
      isMoving = curtain.update(delta, localPlayerRuntime.position) || isMoving;
    if (isMoving) motionSchedulerFor(camera).spendCloth(performance.now() - start);
  });
  return curtains.map(({ geometry }) => (
    <mesh
      key={geometry.uuid}
      geometry={geometry}
      material={materials.slots.fabric}
      frustumCulled={false}
      castShadow
      receiveShadow
    />
  ));
}
