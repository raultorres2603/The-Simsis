import { MALL1_WORLD, MALL_WORLD } from '@the-simsis/game-config';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../state/useGameStore';
import { Lighting } from '../scene/Lighting';
import { MallAtmosphere } from '../scene/mall/MallAtmosphere';
import { Fixtures, SeatingInstances, ShopFitouts } from '../scene/mall/MallFurnishing';
import { MallShell } from '../scene/mall/MallShell';
import { AtriumSigns, CafeSigns, StoreSigns } from '../scene/mall/MallSigns';
import { createMallMaterials } from '../scene/mall/mallMaterials';
import { applyMallPhotoTextures } from '../scene/mall/mallPhotoTextures';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { GraphicsEffects } from '../settings/GraphicsEffects';

/**
 * Dev-only static view of a mall floor for visual review and screenshots. Open the dev server
 * with `?mallProbe=1&map=mall` (or `mall1`). No account, avatars or network: it renders the same
 * shell, signs, seating, fixtures and fit-outs as the game from the shared world catalog.
 */
export default function MallProbe() {
  const params = new URLSearchParams(window.location.search);
  const floor = params.get('map') === 'mall1' ? 1 : 0;
  const world = floor === 0 ? MALL_WORLD : MALL1_WORLD;
  const view = params.get('view') ?? 'iso';
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const materials = useMemo(
    () =>
      createMallMaterials({
        quality: config.materialQuality,
        anisotropy: config.anisotropy,
        textureScale: config.textureScale,
      }),
    [config.materialQuality, config.anisotropy, config.textureScale],
  );
  useEffect(() => {
    const stopPhotos = applyMallPhotoTextures(materials, {
      quality: config.materialQuality,
      anisotropy: config.anisotropy,
      textureScale: config.textureScale,
    });
    return () => {
      stopPhotos();
      materials.dispose();
    };
  }, [materials, config.materialQuality, config.anisotropy, config.textureScale]);

  const zoom = Number(params.get('zoom') ?? 22);
  const cx = Number(params.get('cx') ?? 0);
  const cz = Number(params.get('cz') ?? 0);
  const position: [number, number, number] =
    view === 'top' ? [cx, 60, cz + 0.01] : [cx + 23, 27, cz + 23];

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#9aa6b8' }}>
      <Canvas
        orthographic
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, config.dprCap]}
        camera={{ position, zoom, near: 0.1, far: 200 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ camera }) => camera.lookAt(cx, 0.4, cz)}
      >
        <color attach="background" args={['#9aa6b8']} />
        <fog attach="fog" args={['#9aa6b8', 55, config.fogFar]} />
        <Lighting />
        <MallAtmosphere config={config} floor={floor} />
        <MallShell world={world} floor={floor} materials={materials} detail={config.detail} />
        <StoreSigns world={world} floor={floor} />
        <CafeSigns world={world} />
        <AtriumSigns world={world} floor={floor} />
        <SeatingInstances world={world} materials={materials} detail={config.detail} />
        <Fixtures world={world} materials={materials} detail={config.detail} floor={floor} />
        {floor === 0 ? (
          <ShopFitouts world={world} materials={materials} detail={config.detail} />
        ) : null}
        <GraphicsEffects />
      </Canvas>
    </div>
  );
}
