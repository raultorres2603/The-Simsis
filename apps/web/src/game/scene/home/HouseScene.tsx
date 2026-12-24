import { HOUSE_BOUNDS, HOUSE_DOOR_X, translate } from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { useWorldStore } from '../../../state/useWorldStore';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { CameraRig } from '../../systems/CameraRig';
import { PlayerAvatar, RemoteAvatars } from '../Characters';
import { Lighting } from '../Lighting';
import { MallEnvironment } from '../mall/MallAtmosphere';
import { SlotMeshes } from '../mall/MallFurnishing';
import { disposeSlots } from '../mall/geometryKit';
import { DoorSign } from './DoorSign';
import { HomeEditorScene } from './HomeEditorScene';
import { HomeFurniture, useHomeKit } from './HomeFurniture';
import { HouseWalls } from './HouseWalls';
import { BATHROOM, buildHouseShell } from './houseShell';
import { useHomeMaterials } from './useHomeMaterials';
import { useShownWallView } from './useShownWallView';

const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;

/** Warm lamps of the living room, the bedroom and the kitchen; the tier caps their number. */
const LAMPS: readonly (readonly [number, number, number, number])[] = [
  [1, 2.6, 1.6, 4],
  [-3.6, 2.4, 1, 3.5],
  [-0.4, 2.4, -1.9, 3.5],
];

/** Everything the flat is made of; the no-login visual probe renders it too. */
export function HouseSet() {
  const graphics = useGameStore((state) => state.graphics);
  const locale = useGameStore((state) => state.locale);
  const config = getGraphicsConfig(graphics);
  const materials = useHomeMaterials(true);
  const wallView = useShownWallView();
  const kit = useHomeKit(materials, config.detail);
  const shell = useMemo(() => buildHouseShell(config.detail, wallView), [config.detail, wallView]);
  useEffect(() => () => disposeSlots(shell), [shell]);
  const lamps = config.pointLights ? LAMPS.slice(0, config.maxPointLights) : [];

  return (
    <>
      <Lighting />
      {config.hdrEnabled ? (
        <MallEnvironment intensity={config.materialQuality === 'physical' ? 0.6 : 0.45} />
      ) : null}
      {lamps.map(([x, y, z, intensity]) => (
        <pointLight
          key={`${x}-${z}`}
          position={[x, y, z]}
          color="#ffd9a8"
          intensity={intensity}
          distance={8}
          decay={2}
        />
      ))}
      <mesh
        position={[(minX + maxX) / 2, 0.002, (minZ + maxZ) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={materials.plankFloor}
        receiveShadow
      >
        <planeGeometry args={[maxX - minX, maxZ - minZ]} />
      </mesh>
      <mesh
        position={[(BATHROOM.minX + BATHROOM.maxX) / 2, 0.006, (BATHROOM.minZ + BATHROOM.maxZ) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={materials.tileFloor}
        receiveShadow
      >
        <planeGeometry args={[BATHROOM.maxX - BATHROOM.minX, BATHROOM.maxZ - BATHROOM.minZ]} />
      </mesh>
      <SlotMeshes geometries={shell} materials={materials} />
      <HouseWalls materials={materials} detail={config.detail} />
      <HomeFurniture {...kit} />
      <HomeEditorScene {...kit} />
      <DoorSign
        text={translate(locale, 'street.portal.leaveHome')}
        sign={[HOUSE_DOOR_X, 2.42, minZ + 0.06]}
        mat={[HOUSE_DOOR_X, minZ + 0.45]}
        width={1.3}
      />
    </>
  );
}

/** The inside of the player's own flat (TASK-073). */
export function HouseScene() {
  // Nobody stands in the way while the furniture is moved.
  const editing = useWorldStore((state) => state.homeEditor !== null);
  return (
    <>
      <HouseSet />
      <group visible={!editing}>
        <PlayerAvatar />
        <RemoteAvatars />
      </group>
      <CameraRig />
    </>
  );
}
