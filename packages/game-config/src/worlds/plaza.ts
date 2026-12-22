import { PLAYER_START } from '../gameplay';
import { PLAZA_GEOMETRY } from '../world';
import type { WorldDefinition } from './types';

/**
 * The plaza keeps its legacy rules: the geometry is the global plaza data and
 * the default entry is the original player start. The only additions are the
 * north gates that lead to the mall and to the residential street.
 */
export const PLAZA_WORLD: WorldDefinition = {
  id: 'plaza',
  geometry: PLAZA_GEOMETRY,
  defaultEntry: 'start',
  entries: [
    { id: 'start', position: { x: PLAYER_START.x, z: PLAYER_START.z }, rotation: 0.35 },
    // Arrival from the mall: just inside the gate, facing the fountain.
    { id: 'mall-gate', position: { x: 0.8, z: -11.2 }, rotation: 0 },
    { id: 'street-gate', position: { x: -2.9, z: -11.2 }, rotation: 0 },
  ],
  portals: [
    {
      id: 'mall-gate',
      labelKey: 'mall.portal.toMall',
      position: { x: 0.8, z: -12.8 },
      clickRadius: 1.6,
      approach: { x: 0.8, z: -11.6 },
      target: { map: 'mall', entry: 'plaza-gate' },
    },
    // West of the mall gate: further east the residence hides it from the camera.
    {
      id: 'street-gate',
      labelKey: 'street.portal.toStreet',
      position: { x: -2.9, z: -12.8 },
      clickRadius: 1.6,
      approach: { x: -2.9, z: -11.6 },
      target: { map: 'street', entry: 'plaza-gate' },
    },
  ],
  shops: [],
  cafes: [],
  seating: [],
  fixtures: [],
  cameraFollow: 0.32,
};
