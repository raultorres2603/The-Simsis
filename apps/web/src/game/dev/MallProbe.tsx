import {
  MALL1_WORLD,
  MALL_WORLD,
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  deliveryPlan,
  isWallView,
} from '@the-simsis/game-config';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../state/useGameStore';
import type { HomeState } from '../../home/homeApi';
import { useWorldStore } from '../../state/useWorldStore';
import { localPlayerRuntime } from '../systems/localPlayer';
import { deliveryClock } from '../scene/home/delivery/deliveryClock';
import { HouseSet } from '../scene/home/HouseScene';
import { StreetSet } from '../scene/home/StreetScene';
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
 * `map=street` and `map=house` show the TASK-073 maps with a sample home. In the flat, `building` and
 * `unit` pick the address, `walls` the wall view, and `px`/`pz` the place the walls make way for,
 * marked with a figure. `deliver=sku@x,z,turns;…` has the workers bring some pieces (TASK-082), stopped
 * `at` so many seconds after the door was opened, or running without it.
 */
export default function MallProbe() {
  const map = new URLSearchParams(window.location.search).get('map');
  return map === 'street' || map === 'house' ? <HomeProbe map={map} /> : <MallFloorProbe />;
}

const SAMPLE_HOME: HomeState = {
  building: 1,
  unit: 2,
  squareMetres: 65,
  rentCoins: 89_000,
  residents: [1, 2, 3, 5, 6, 8].map((flat) => ({
    building: Math.ceil(flat / 5),
    unit: ((flat - 1) % 5) + 1,
    name: `Vecino ${flat}`,
  })),
  layoutRevision: 0,
  delivery: null,
  structure: STARTER_STRUCTURE,
  items: STARTER_HOME_ITEMS,
};

/** The sample home with some pieces on order, and the visit that brings them. */
function sampleDelivery(order: string, at: number | null): HomeState {
  const ordered = order.split(';').map((entry, index) => {
    const [sku = '', place = ''] = entry.split('@');
    const [x = 0, z = 0, rotation = 0] = place.split(',').map(Number);
    return { id: `order-${index}`, sku, at: { x, z, rotation }, paidCoins: 1 };
  });
  const home = { ...SAMPLE_HOME, items: [...SAMPLE_HOME.items, ...ordered] };
  const { jobs } = deliveryPlan(
    home,
    ordered.map((item) => item.id),
  );
  deliveryClock.frozenAt = at;
  const startedAt = Date.now() - (at ?? 0) * 1000;
  const items = jobs.map(({ itemId, installedAt }) => {
    const stopped = at !== null && installedAt > at;
    return { id: itemId, readyAt: stopped ? Infinity : startedAt + installedAt * 1000 };
  });
  return { ...home, delivery: { arrivesAt: startedAt, startedAt, items } };
}

function HomeProbe({ map }: { map: 'street' | 'house' }) {
  const params = new URLSearchParams(window.location.search);
  const config = getGraphicsConfig(useGameStore((state) => state.graphics));
  const zoom = Number(params.get('zoom') ?? (map === 'house' ? 80 : 40));
  const cx = Number(params.get('cx') ?? 0);
  const cz = Number(params.get('cz') ?? 0);
  const walls = params.get('walls');
  const building = Number(params.get('building') ?? SAMPLE_HOME.building);
  const unit = Number(params.get('unit') ?? SAMPLE_HOME.unit);
  const px = Number(params.get('px') ?? 3.5);
  const pz = Number(params.get('pz') ?? -1.75);
  const deliver = params.get('deliver');
  const at = params.get('at');
  useEffect(() => {
    if (isWallView(walls)) useGameStore.getState().setWallView(walls);
    localPlayerRuntime.position = { x: px, z: pz };
  }, [walls, px, pz]);
  useEffect(() => {
    const home = deliver ? sampleDelivery(deliver, at === null ? null : Number(at)) : SAMPLE_HOME;
    useGameStore.getState().setHome({ ...home, building, unit });
    useWorldStore.getState().setMap(map, null);
  }, [map, building, unit, deliver, at]);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas
        orthographic
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, config.dprCap]}
        camera={{ position: [cx + 23, 27, cz + 23], zoom, near: 0.1, far: 200 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onCreated={({ camera }) => camera.lookAt(cx, 0.4, cz)}
      >
        <color attach="background" args={['#cfe6f3']} />
        <fog attach="fog" args={['#cfe6f3', 55, config.fogFar]} />
        {map === 'house' ? <HouseSet /> : <StreetSet />}
        {map === 'house' ? (
          <mesh position={[px, 0.875, pz]}>
            <capsuleGeometry args={[0.22, 1.31]} />
            <meshStandardMaterial color="#c8553d" />
          </mesh>
        ) : null}
        <GraphicsEffects />
      </Canvas>
    </div>
  );
}

function MallFloorProbe() {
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
