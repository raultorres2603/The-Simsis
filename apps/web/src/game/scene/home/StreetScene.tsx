import {
  STREET_BOUNDS,
  STREET_BUILDING_WIDTH,
  STREET_BUILDING_X,
  STREET_PARKED_CARS,
  STREET_ROAD,
  STREET_WORLD,
  UNITS_PER_BUILDING,
  buildingSlot,
  buildingsOfStreet,
  streetOfBuilding,
} from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import type { HomeState } from '../../../home/homeApi';
import { useGameStore } from '../../../state/useGameStore';
import { getGraphicsConfig } from '../../settings/GraphicsConfig';
import { CameraRig } from '../../systems/CameraRig';
import { PlayerAvatar, RemoteAvatars } from '../Characters';
import { Lighting } from '../Lighting';
import { TrafficCarBatch } from '../TrafficCars';
import { GLASS_TINT, useGlassSurface } from '../glassSurface';
import { Fixtures, SeatingInstances } from '../mall/MallFurnishing';
import { MALL_SLOTS } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import { useFlatMaterial } from '../propMaterials';
import { PortalGate } from '../world/PortalGate';
import { DoorSign } from './DoorSign';
import {
  FACADE_SLOTS,
  buildApartmentBuilding,
  type BuildingGeometries,
  type FacadeSlot,
  type FlatState,
} from './apartmentBuilding';
import { useHomeMaterials } from './useHomeMaterials';
import { usePhotoSurface } from './usePhotoSurface';

const FACADE_Z = STREET_BOUNDS.minZ;
/** The scenery goes on past the walkable street, so the camera never sees its end. */
const LENGTH = 110;
const ROAD_CENTRE = (STREET_ROAD.minZ + STREET_ROAD.maxZ) / 2;
const ROAD_WIDTH = STREET_ROAD.maxZ - STREET_ROAD.minZ;
/** The traffic cars are drawn small for the distance; parked ones stand next to the player. */
const CAR_SCALE = 1.5;
const CAR_TRANSFORMS = STREET_PARKED_CARS.map(({ x, z }, index) => ({
  x: x / CAR_SCALE,
  y: 0,
  z: z / CAR_SCALE,
  rotationY: index % 2 === 0 ? 0 : Math.PI,
}));
const CAR_COLORS = STREET_PARKED_CARS.map((car) => car.color);

/** The buildings at both ends belong to other streets: always lived in, never entered. */
const NEXT_DOOR: readonly FlatState[] = ['occupied', 'vacant', 'occupied', 'occupied', 'vacant'];
const NEXT_DOOR_X = [-9.5 - STREET_BUILDING_WIDTH, 9.5 + STREET_BUILDING_WIDTH] as const;

function flatStates(building: number, home: HomeState | null | undefined): readonly FlatState[] {
  return Array.from({ length: UNITS_PER_BUILDING }, (_, index) => {
    const unit = index + 1;
    if (home?.building === building && home.unit === unit) return 'own';
    return home?.residents.some((entry) => entry.building === building && entry.unit === unit)
      ? 'occupied'
      : 'vacant';
  });
}

interface BuildingMaterials extends Readonly<Record<FacadeSlot, THREE.Material>> {
  readonly base: MallMaterials;
}

function Building({
  x,
  flats,
  seed,
  materials,
}: {
  x: number;
  flats: readonly FlatState[];
  seed: number;
  materials: BuildingMaterials;
}) {
  const { detail } = getGraphicsConfig(useGameStore((state) => state.graphics));
  // The flats array is new on every render; its content is what the geometry depends on.
  const key = flats.join();
  const geometries: BuildingGeometries = useMemo(
    () => buildApartmentBuilding(key.split(',') as FlatState[], detail, seed),
    [key, detail, seed],
  );
  useEffect(
    () => () => {
      for (const geometry of Object.values(geometries)) geometry?.dispose();
    },
    [geometries],
  );
  return (
    <group position={[x, 0, FACADE_Z]}>
      {MALL_SLOTS.map((slot) => {
        const geometry = geometries[slot];
        return geometry ? (
          <mesh
            key={slot}
            geometry={geometry}
            material={materials.base.slots[slot]}
            castShadow={slot !== 'light'}
            receiveShadow
          />
        ) : null;
      })}
      {FACADE_SLOTS.map((slot) => {
        const geometry = geometries[slot];
        return geometry ? (
          <mesh
            key={slot}
            geometry={geometry}
            material={materials[slot]}
            castShadow={slot !== 'pane'}
            receiveShadow
          />
        ) : null;
      })}
    </group>
  );
}

function Strip({
  z,
  width,
  y,
  material,
  length = LENGTH,
  x = 0,
}: {
  z: number;
  width: number;
  y: number;
  material: THREE.Material;
  length?: number;
  x?: number;
}) {
  return (
    <mesh receiveShadow rotation-x={-Math.PI / 2} position={[x, y, z]} material={material}>
      <planeGeometry args={[length, width]} />
    </mesh>
  );
}

/** Ground, kerbs, road markings and the zebra crossing. */
function StreetGround() {
  const road = usePhotoSurface('road', '#b9c4cf', 'wall');
  const pavement = usePhotoSurface('pavement', '#ded8cb', 'trim');
  const passage = usePhotoSurface('pavement', '#cbb99f', 'trim');
  const kerb = usePhotoSurface('masonry.mineral', '#d6d0c4', 'trim');
  const grass = usePhotoSurface('grass', '#b4f0c4', 'wall');
  const hedge = usePhotoSurface('grass', '#c4f0b4', 'wall');
  const paint = useFlatMaterial('#f1ede2', { roughness: 0.85 });
  const south = STREET_ROAD.maxZ;
  return (
    <>
      {road.loader}
      {pavement.loader}
      {passage.loader}
      {kerb.loader}
      {grass.loader}
      {hedge.loader}
      <Strip z={0} width={96} y={-0.09} material={grass.material} />
      <Strip z={ROAD_CENTRE} width={ROAD_WIDTH} y={-0.05} material={road.material} />
      <Strip
        z={(FACADE_Z + STREET_ROAD.minZ) / 2}
        width={STREET_ROAD.minZ - FACADE_Z}
        y={0}
        material={pavement.material}
      />
      <Strip z={south + 3.5} width={7} y={0} material={pavement.material} />
      <Strip x={0} length={4} z={FACADE_Z - 5} width={10} y={-0.004} material={passage.material} />
      {[STREET_ROAD.minZ, south].map((z) => (
        <mesh key={z} position={[0, -0.03, z]} material={kerb.material} receiveShadow>
          <boxGeometry args={[LENGTH, 0.08, 0.24]} />
        </mesh>
      ))}
      {Array.from({ length: 26 }, (_, index) => (index - 12.5) * 4)
        .filter((x) => Math.abs(x) > 3)
        .map((x) => (
          <Strip
            key={x}
            x={x}
            length={1.7}
            z={ROAD_CENTRE - 0.7}
            width={0.12}
            y={-0.044}
            material={paint}
          />
        ))}
      {/* A clipped hedge on a low wall closes the south side, just outside the walkable street. */}
      <mesh position={[0, 0.14, STREET_BOUNDS.maxZ + 0.35]} material={kerb.material} receiveShadow>
        <boxGeometry args={[LENGTH, 0.28, 0.6]} />
      </mesh>
      <mesh
        position={[0, 0.62, STREET_BOUNDS.maxZ + 0.35]}
        material={hedge.material}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[LENGTH, 0.7, 0.46]} />
      </mesh>
      {Array.from({ length: 7 }, (_, index) => STREET_ROAD.minZ + 0.6 + index * 0.8).map((z) => (
        <Strip key={z} length={3} z={z} width={0.42} y={-0.044} material={paint} />
      ))}
    </>
  );
}

/** Everything the street is made of; the no-login visual probe renders it too. */
export function StreetSet() {
  const graphics = useGameStore((state) => state.graphics);
  const home = useGameStore((state) => state.home);
  const config = getGraphicsConfig(graphics);
  const base = useHomeMaterials(false);
  const ochre = usePhotoSurface('building.stucco', '#dcab5f', 'wall');
  const rose = usePhotoSurface('building.render', '#c87c5c', 'wall');
  const plinth = usePhotoSurface('masonry.mineral', '#b9ae9b', 'plinth');
  const glass = useFlatMaterial(GLASS_TINT, { roughness: 0.06, envMapIntensity: 1.5 });
  const pane = useGlassSurface(glass, config.hdrEnabled);
  const awning = useFlatMaterial('#d2691e', { roughness: 0.9 });
  const terracotta = useFlatMaterial('#a95a3c', { roughness: 0.95 });
  const shutter = useFlatMaterial('#87919a', { roughness: 0.55, metalness: 0.25 });
  const shared = { base, plinth: plinth.material, pane, awning, terracotta, shutter };
  const facades = [ochre.material, rose.material] as const;
  const buildings = buildingsOfStreet(home ? streetOfBuilding(home.building) : 1);

  return (
    <>
      <Lighting />
      {ochre.loader}
      {rose.loader}
      {plinth.loader}
      <StreetGround />
      {buildings.map((building) => {
        const slot = buildingSlot(building);
        const x = STREET_BUILDING_X[slot]!;
        const own = home?.building === building;
        return (
          <group key={slot}>
            <Building
              x={x}
              flats={flatStates(building, home)}
              seed={building}
              materials={{ ...shared, facade: facades[slot]! }}
            />
            <DoorSign
              text={String(building)}
              sign={[x, 3.03, FACADE_Z + 0.39]}
              mat={[x, FACADE_Z + 0.62]}
              highlighted={own}
            />
          </group>
        );
      })}
      {NEXT_DOOR_X.map((x, index) => (
        <Building
          key={x}
          x={x}
          flats={NEXT_DOOR}
          seed={100 + index}
          materials={{ ...shared, facade: facades[1 - index]! }}
        />
      ))}
      <SeatingInstances world={STREET_WORLD} materials={base} detail={config.detail} />
      <Fixtures world={STREET_WORLD} materials={base} detail={config.detail} floor={0} />
      <group scale={CAR_SCALE}>
        <TrafficCarBatch tier={graphics} transforms={CAR_TRANSFORMS} colors={CAR_COLORS} />
      </group>
      {STREET_WORLD.portals
        .filter((portal) => portal.target.map === 'plaza')
        .map((portal) => (
          <PortalGate key={portal.id} portal={portal} />
        ))}
    </>
  );
}

/** The residential street with the player's building and the one next to it (TASK-073). */
export function StreetScene() {
  return (
    <>
      <StreetSet />
      <PlayerAvatar />
      <RemoteAvatars />
      <CameraRig />
    </>
  );
}
