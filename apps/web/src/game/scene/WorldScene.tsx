import { useWorldStore } from '../../state/useWorldStore';
import { MallScene } from './mall/MallScene';
import { PlazaScene } from './PlazaScene';

/**
 * Mounts the scene of the map the player is in. The other map is fully
 * unmounted, so its meshes, lights and materials are released by R3F.
 */
export function WorldScene() {
  const mapId = useWorldStore((state) => state.mapId);
  return mapId === 'plaza' ? <PlazaScene /> : <MallScene floor={mapId === 'mall1' ? 1 : 0} />;
}
