import { MALL1_WORLD, MALL_WORLD } from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { CameraRig } from '../../systems/CameraRig';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { Npcs, PlayerAvatar, RemoteAvatars } from '../Characters';
import { Lighting } from '../Lighting';
import { PortalGate } from '../world/PortalGate';
import { MallAtmosphere } from './MallAtmosphere';
import { Fixtures, SeatingInstances, ShopFitouts } from './MallFurnishing';
import { MallShell } from './MallShell';
import { AtriumSigns, CafeSigns, StoreSigns } from './MallSigns';
import { createMallMaterials } from './mallMaterials';
import { applyMallPhotoTextures } from './mallPhotoTextures';

/**
 * One floor of the shopping center. Everything is generated at runtime from the shared
 * world catalog (seating, fixtures, cafes, shops), so the picture and the collision cannot
 * drift apart. Realism adapts to the graphics tier: flat stylized materials on Low, PBR on
 * Medium, clearcoat, sheen and reflections with denser detail on High and Ultra.
 */
export function MallScene({ floor }: { floor: 0 | 1 }) {
  const world = floor === 0 ? MALL_WORLD : MALL1_WORLD;
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const { materialQuality, anisotropy, detail, textureScale } = config;

  const materials = useMemo(
    () => createMallMaterials({ quality: materialQuality, anisotropy, textureScale }),
    [materialQuality, anisotropy, textureScale],
  );
  useEffect(() => {
    // Photographic floors (Medium and up) replace the procedural ones in place once loaded.
    const stopPhotos = applyMallPhotoTextures(materials, {
      quality: materialQuality,
      anisotropy,
      textureScale,
    });
    return () => {
      stopPhotos();
      materials.dispose();
    };
  }, [materials, materialQuality, anisotropy, textureScale]);

  return (
    <>
      <Lighting />
      <MallAtmosphere config={config} floor={floor} />
      <MallShell world={world} floor={floor} materials={materials} detail={detail} />
      <StoreSigns world={world} floor={floor} />
      <CafeSigns world={world} />
      <AtriumSigns world={world} floor={floor} />
      <SeatingInstances world={world} materials={materials} detail={detail} />
      <Fixtures world={world} materials={materials} detail={detail} floor={floor} />
      {floor === 0 ? <ShopFitouts world={world} materials={materials} detail={detail} /> : null}
      {world.portals.map((portal) => (
        <PortalGate key={portal.id} portal={portal} compact={portal.id.startsWith('escalator')} />
      ))}
      <Npcs />
      <PlayerAvatar />
      <RemoteAvatars />
      <CameraRig />
    </>
  );
}
