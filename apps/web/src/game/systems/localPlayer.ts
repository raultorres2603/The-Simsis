import type { Vec2 } from '@the-simsis/game-types';
import { PLAYER_START } from '@the-simsis/game-config';

/**
 * Mutable runtime state for the local avatar. Kept outside React because it
 * changes every frame: the camera reads it, the minimap samples it slowly, and
 * the network layer sends throttled snapshots.
 */
export const localPlayerRuntime: {
  position: Vec2;
  rotation: number;
  moving: boolean;
} = {
  position: { x: PLAYER_START.x, z: PLAYER_START.z },
  rotation: 0.35,
  moving: false,
};
