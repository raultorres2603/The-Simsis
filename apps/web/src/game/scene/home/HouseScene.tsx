import { HOUSE_BOUNDS, HOUSE_DOOR_X, STARTER_STRUCTURE, translate } from '@the-simsis/game-config';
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
import { HomeActivityScene } from './activity/HomeActivityScene';
import { KitchenThings } from './activity/KitchenThings';
import { RecipeThumbnails } from './activity/RecipeThumbnails';
import { BathroomScene } from './bathroom/BathroomScene';
import { BedScene } from './bed/BedScene';
import { DeliveryScene } from './delivery/DeliveryScene';
import { DoorSign } from './DoorSign';
import { FrontDoor } from './FrontDoor';
import { HomeEditorScene } from './HomeEditorScene';
import { HomeFurniture, useHomeKit } from './HomeFurniture';
import { HouseWalls } from './HouseWalls';
import { SurfaceMeshes } from './SurfaceMeshes';
import { TerraceFacade } from './TerraceFacade';
import { buildFloor, buildWallFaces, slotsOf } from './homeSurfaces';
import { buildHouseShell } from './houseShell';
import { FlatSurroundings } from './surroundings/FlatSurroundings';
import { OwnBalcony } from './surroundings/OwnBalcony';
import { useFinishMaterials, useHomeMaterials } from './useHomeMaterials';
import { useShownHome } from './useShownHome';
import { useShownWallView } from './useShownWallView';

const { minZ } = HOUSE_BOUNDS;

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
  const materials = useHomeMaterials();
  const finishes = useFinishMaterials();
  const { items, structure } = useShownHome();
  const saved = useGameStore((state) => state.home?.structure) ?? STARTER_STRUCTURE;
  const editing = useWorldStore((state) => state.homeEditor !== null);
  const shown = useShownWallView();
  const kit = useHomeKit(materials, config.detail);
  const shell = useMemo(
    () => buildHouseShell(config.detail, structure, shown),
    [config.detail, structure, shown],
  );
  useEffect(() => () => disposeSlots(shell), [shell]);
  const { floor } = structure;
  const floors = useMemo(() => buildFloor(floor), [floor]);
  const faces = useMemo(() => buildWallFaces(structure, shown), [structure, shown]);
  // The finishes that were only tried on are let go with the editor.
  useEffect(() => {
    if (!editing) finishes.keep(slotsOf(saved));
  }, [editing, finishes, saved]);
  const lamps = config.pointLights ? LAMPS.slice(0, config.maxPointLights) : [];

  return (
    <>
      <Lighting />
      <FlatSurroundings />
      <OwnBalcony materials={materials} detail={config.detail} />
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
      <group position-y={0.002}>
        <SurfaceMeshes surfaces={floors} finishes={finishes} />
      </group>
      <SurfaceMeshes surfaces={faces} finishes={finishes} />
      <SlotMeshes geometries={shell} materials={materials} />
      <FrontDoor materials={materials} detail={config.detail} />
      <TerraceFacade
        materials={materials}
        finishes={finishes}
        structure={structure}
        detail={config.detail}
      />
      <HouseWalls
        materials={materials}
        finishes={finishes}
        structure={structure}
        saved={saved}
        shown={shown}
        detail={config.detail}
      />
      <HomeFurniture {...kit} items={items} />
      <HomeEditorScene {...kit} />
      {editing ? null : <DeliveryScene {...kit} items={items} />}
      {editing ? null : <KitchenThings {...kit} items={items} />}
      {editing ? null : <HomeActivityScene {...kit} detail={config.detail} />}
      {editing ? null : <BathroomScene {...kit} detail={config.detail} />}
      {editing ? null : <BedScene palette={kit.palette} detail={config.detail} />}
      <RecipeThumbnails {...kit} />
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
