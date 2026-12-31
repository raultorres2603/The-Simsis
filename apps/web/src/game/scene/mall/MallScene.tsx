import { MALL1_WORLD, MALL_FLOOR_BOUNDS, MALL_WORLD } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../../state/useGameStore';
import { CameraRig } from '../../systems/CameraRig';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { useEffectiveGraphicsConfig } from '../../settings/useEffectiveGraphicsConfig';
import { Npcs, PlayerAvatar, RemoteAvatars } from '../Characters';
import { Lighting } from '../Lighting';
import { createWaterTexture } from '../../textures';
import { waterSurfaceLevel } from '../waterSurface';
import { PortalGate } from '../world/PortalGate';
import { ShopBedScene } from '../home/bed/BedScene';
import { MallAtmosphere } from './MallAtmosphere';
import { Fixtures, SeatingInstances, ShopFitouts } from './MallFurnishing';
import { MallShell } from './MallShell';
import { AtriumSigns, CafeSigns, StoreSigns } from './MallSigns';
import { createMallMaterials } from './mallMaterials';
import { applyMallPhotoTextures } from './mallPhotoTextures';
import {
  applyPlanarReflection,
  createPlanarReflectionUniforms,
  type PlanarSurfaceOptions,
} from '../reflections/planarReflection';
import { usePlanarReflection } from '../reflections/usePlanarReflection';

/** Floor slab plus the parquet planes 8 mm above it (TASK-058, Ultra only). */
const FLOOR_REFLECTION_BOUNDS = new THREE.Box3(
  new THREE.Vector3(MALL_FLOOR_BOUNDS.minX, 0, MALL_FLOOR_BOUNDS.minZ),
  new THREE.Vector3(MALL_FLOOR_BOUNDS.maxX, 0.008, MALL_FLOOR_BOUNDS.maxZ),
);
/**
 * The floors' roughness blurs the sample; a small mirror share keeps it
 * readable from the high game camera, where Fresnel alone is about 4 %.
 * Polished tile reads a little more than oiled parquet.
 */
const TILE_REFLECTION: PlanarSurfaceOptions = { strength: 1, distortion: 0.03, mirror: 0.12 };
const PLANK_REFLECTION: PlanarSurfaceOptions = { strength: 1, distortion: 0.03, mirror: 0.06 };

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
  // The preset decides whether the floors compile the planar sample; the
  // effective (adaptive) size only switches the reflector on and off.
  const planarFloors = config.planarFloors && config.planarReflectionSize > 0;
  const waterLevel = waterSurfaceLevel(graphics);
  const effective = useEffectiveGraphicsConfig();
  const [floorReflection] = useState(createPlanarReflectionUniforms);
  const waterNormal = useMemo(() => createWaterTexture(256, 4), []);
  useEffect(() => () => waterNormal.dispose(), [waterNormal]);

  const materials = useMemo(() => {
    const created = createMallMaterials({
      quality: materialQuality,
      anisotropy,
      textureScale,
      waterLevel,
      waterNormal,
    });
    if (planarFloors) {
      applyPlanarReflection(created.tileFloor, floorReflection, TILE_REFLECTION);
      applyPlanarReflection(created.plankFloor, floorReflection, PLANK_REFLECTION);
    }
    return created;
  }, [
    materialQuality,
    anisotropy,
    textureScale,
    waterLevel,
    waterNormal,
    planarFloors,
    floorReflection,
  ]);
  const floorMaterials = useMemo(() => [materials.tileFloor, materials.plankFloor], [materials]);
  usePlanarReflection({
    uniforms: floorReflection,
    height: 0,
    bounds: FLOOR_REFLECTION_BOUNDS,
    size: planarFloors ? effective.planarReflectionSize : 0,
    interval: effective.planarFloorReflectionInterval ?? effective.planarReflectionInterval,
    updateOnCameraChange: true,
    hidden: floorMaterials,
  });
  useFrame(({ clock }) => materials.waterClock.set(clock.getElapsedTime()));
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
      <ShopBedScene materials={materials} detail={detail} />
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
