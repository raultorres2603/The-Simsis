import { MALL1_WORLD, MALL_WORLD } from '@the-simsis/game-config';
import { Environment, Lightformer } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { CameraRig } from '../../systems/CameraRig';
import { getGraphicsConfig, type GraphicsConfig } from '../../settings/GraphicsConfig';
import { Npcs, PlayerAvatar, RemoteAvatars } from '../Characters';
import { Lighting } from '../Lighting';
import { PortalGate } from '../world/PortalGate';
import { Fixtures, SeatingInstances, ShopFitouts } from './MallFurnishing';
import { MallShell } from './MallShell';
import { AtriumSigns, CafeSigns, StoreSigns } from './MallSigns';
import { createMallMaterials } from './mallMaterials';

/** Warm point lights that sell the cafe and the atrium on High and Ultra only. */
function MallLights({ config, floor }: { config: GraphicsConfig; floor: 0 | 1 }) {
  if (!config.pointLights || config.maxPointLights === 0) return null;
  const spots: [number, number, number, string][] = [
    [-30.5, 2.8, -9, '#ffcf8a'],
    [0, 3.4, 4.5, '#fff0d4'],
    [14, 3, 8, '#ffd9a0'],
    [30.5, 3, 0, '#e8f4d8'],
    [-8, 2.6, 13.5, '#d8f0ff'],
  ];
  return (
    <>
      {spots.slice(0, config.maxPointLights).map(([x, y, z, colour]) => (
        <pointLight
          key={`${floor}-${x}-${z}`}
          position={[x, y, z]}
          color={colour}
          intensity={14}
          distance={16}
          decay={2}
        />
      ))}
    </>
  );
}

/** Procedural studio environment: soft boxes for glossy floors, glass and brass to reflect. */
function MallEnvironment({ intensity }: { intensity: number }) {
  return (
    <Environment resolution={128} frames={1} environmentIntensity={intensity}>
      <Lightformer
        form="rect"
        intensity={3}
        color="#fff4e0"
        position={[0, 9, 0]}
        rotation-x={Math.PI / 2}
        scale={[30, 14, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.6}
        color="#dfeaff"
        position={[-14, 4, 6]}
        rotation-y={Math.PI / 2}
        scale={[16, 6, 1]}
      />
      <Lightformer
        form="rect"
        intensity={1.2}
        color="#ffe0b8"
        position={[14, 4, -6]}
        rotation-y={-Math.PI / 2}
        scale={[16, 6, 1]}
      />
      <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 3, 12]} scale={6} />
    </Environment>
  );
}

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
  const { materialQuality, anisotropy, detail } = config;

  const materials = useMemo(
    () => createMallMaterials({ quality: materialQuality, anisotropy }),
    [materialQuality, anisotropy],
  );
  useEffect(() => () => materials.dispose(), [materials]);

  return (
    <>
      <Lighting />
      {config.hdrEnabled ? (
        <MallEnvironment intensity={materialQuality === 'physical' ? 0.7 : 0.45} />
      ) : null}
      <MallLights config={config} floor={floor} />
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
