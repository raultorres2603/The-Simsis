import { useWorldStore } from '../../state/useWorldStore';
import { HouseScene } from './home/HouseScene';
import { StreetScene } from './home/StreetScene';
import { MallScene } from './mall/MallScene';
import { PlazaScene } from './PlazaScene';

/**
 * Mounts the scene of the map the player is in. The others are fully
 * unmounted, so its meshes, lights and materials are released by R3F.
 */
export function WorldScene() {
  const mapId = useWorldStore((state) => state.mapId);
  if (mapId === 'plaza') return <PlazaScene />;
  if (mapId === 'street') return <StreetScene />;
  if (mapId === 'house') return <HouseScene />;
  return <MallScene floor={mapId === 'mall1' ? 1 : 0} />;
}
