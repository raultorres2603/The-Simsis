import {
  EMPTY_EQUIPMENT,
  MALL1_WORLD,
  MALL_WORLD,
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  bathroomStand,
  bedClothes,
  deliveryPlan,
  getMealSpot,
  getSeatPose,
  getShopItem,
  isBed,
  isWallView,
  type Equipment,
  type RecipeId,
} from '@the-simsis/game-config';
import type { AvatarAppearance, BathroomAct, HomeItem, HomePlate } from '@the-simsis/game-types';
import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import type { HomeState } from '../../home/homeApi';
import { isUsable } from '../../home/homeKitchen';
import { useWorldStore } from '../../state/useWorldStore';
import { placeLocalPlayer } from '../world/placeLocalPlayer';
import { getActiveHouse, getActiveInteractables } from '../world/activeWorld';
import { beginActivity, startCooking, type ActivityRequest } from '../world/homeActivity';
import { activityPerformer } from '../scene/home/activity/activityPerformer';
import type { WorkPose } from '../scene/workLayer';
import { bathroomNews, bathroomPieces } from '../world/bathroom';
import { bathers } from '../scene/home/bathroom/bathers';
import { ShopBedScene } from '../scene/home/bed/BedScene';
import { sleepers } from '../scene/home/bed/sleepers';
import { bedNews } from '../world/bed';
import { deliveryClock } from '../scene/home/delivery/deliveryClock';
import type { Performance } from '../scene/home/assembly/AssemblyStage';
import { performanceOf } from '../scene/home/assembly/performer';
import type { MotionState } from '../scene/Avatar';
import { probeRenderer } from './probeRenderer';
import { MOVE_FIRST } from '../scene/motion/characterMotion';
import { CharacterModel } from '../scene/CharacterModel';
import { HouseSet } from '../scene/home/HouseScene';
import { StreetSet } from '../scene/home/StreetScene';
import { Lighting } from '../scene/Lighting';
import { MallAtmosphere } from '../scene/mall/MallAtmosphere';
import { Fixtures, SeatingInstances, ShopFitouts } from '../scene/mall/MallFurnishing';
import { MallShell } from '../scene/mall/MallShell';
import { AtriumSigns, CafeSigns, StoreSigns } from '../scene/mall/MallSigns';
import { createMallMaterials } from '../scene/mall/mallMaterials';
import { applyMallPhotoTextures } from '../scene/mall/mallPhotoTextures';
import { CappedFrameLoop } from '../settings/CappedFrameLoop';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { GraphicsEffects } from '../settings/GraphicsEffects';

/**
 * Dev-only static view of a mall floor for visual review and screenshots. Open the dev server with
 * `?mallProbe=1&map=mall` (or `mall1`). No account, avatars or network: it renders the same shell,
 * signs, seating, fixtures and fit-outs as the game from the shared world catalog. `map=street` and
 * `map=house` show the TASK-073 maps with a sample home. In the flat, `building` and `unit` pick
 * the address, `walls` the wall view, and `px`/`pz` the place the walls make way for, marked with a
 * figure. `deliver=sku@x,z,turns;…` has the workers bring some pieces (TASK-082), stopped `at` so
 * many seconds after the door was opened, or running without it. After the turns, `:w` has them put
 * the piece together, `:p` leave its box and `:c3` finish one with three steps done (TASK-084).
 * `box=sku@x,z,turns:3;…` leaves boxes at home with those steps done, and `build=1` has a character
 * build the first one, `at` so many seconds after beginning. `add=sku@x,z,turns;…` only puts pieces
 * there. `do=` has the character use the furniture (TASK-087): `cook:roast-chicken:4`,
 * `serve:tomato-pasta:fridge`, `serve:ham-baguette:worktop`, `store:garden-salad`, `wash:sink`,
 * `wash:dishwasher` or `dress`; stopped `at` so many seconds, or running.
 * `dish=recipe:servings:left` leaves a dish on the worktop, and `plates=1` a dirty plate on the
 * table. `follow=<side>,<up>` keeps the camera on who does it, from that many degrees to the left
 * of where they look and above; walls between the two are not drawn (TASK-090). A third number is
 * how many metres of what is before the character stay in the picture, 0.9 without it: less looks
 * into a corner (TASK-094). A fourth one, `fixed`, takes the first angle from the front of the home
 * and not from where they look, so that a turn is seen (TASK-095). `visit=` has the character use the bathroom (TASK-091): `pee-standing`,
 * `pee-seated`, `poo`, `shower` or `bath`, `who=remy` for the man; `without=shower,washbasin`
 * leaves those pieces out, to make room for `add=bathtub@0,0,0`. `bed=<seat>` has them go to bed (TASK-098), at home
 * or with `map=mall1` in the bed of the shop that `piece=` names, and `up=` that many seconds later
 * get up. `renderer=webgpu` draws the page with the other renderer. `wear=item,item` dresses the character with things of the shop, `skin=`
 * is the tone and `lod=low` shows the simple figure. `capped=1` draws the home at the frame rate of the game.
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

/** `sku@x,z,turns:extra;…` as pieces of the home. */
function parsePieces(text: string, prefix: string): { item: HomeItem; extra: string }[] {
  return text.split(';').map((entry, index) => {
    const [sku = '', place = ''] = entry.split('@');
    const [cells = '', extra = ''] = place.split(':');
    const [x = 0, z = 0, rotation = 0] = cells.split(',').map(Number);
    return { item: { id: `${prefix}-${index}`, sku, at: { x, z, rotation }, paidCoins: 1 }, extra };
  });
}

/** Who puts together what is on order: see the top of the file. */
function orderedAssembly(extra: string): HomeItem['assembly'] {
  if (extra === 'w') return { by: 'workers', done: 0 };
  if (extra === 'p') return { by: 'player', done: 0 };
  return extra.startsWith('c') ? { by: 'called-workers', done: Number(extra.slice(1)) } : null;
}

/** The sample home with what the address asks for, and the visit that brings what is on order. */
function sampleHome(params: URLSearchParams): HomeState {
  const parse = (name: string) => {
    const text = params.get(name);
    return text ? parsePieces(text, name) : [];
  };
  const ordered = parse('deliver').map(({ item, extra }) => ({
    ...item,
    assembly: orderedAssembly(extra),
  }));
  const boxes = parse('box').map(({ item, extra }) => ({
    ...item,
    assembly: { by: 'player' as const, done: Number(extra) },
  }));
  const without = params.get('without')?.split(',') ?? [];
  const items = [
    ...(params.has('empty') ? [] : SAMPLE_HOME.items.filter(({ sku }) => !without.includes(sku))),
    ...parse('add').map(({ item }) => item),
    ...boxes,
    ...ordered,
  ];
  const home = { ...SAMPLE_HOME, items };
  const at = params.has('at') ? Number(params.get('at')) : null;
  deliveryClock.frozenAt = at;
  // To look at one moment after another without loading the page again.
  Object.assign(window, { __simsisProbeClock: deliveryClock });
  const [first] = boxes;
  if (params.has('build') && first) {
    useWorldStore.getState().setAssembling({
      itemId: first.id,
      playerId: PROBE_PLAYER,
      isMine: false,
      done: first.assembly.done,
      startedAt: Date.now(),
    });
  }
  if (ordered.length === 0) return home;
  const { jobs } = deliveryPlan(
    home,
    ordered.map((item) => item.id),
  );
  const startedAt = Date.now() - (at ?? 0) * 1000;
  const times = jobs.map(({ itemId, installedAt }) => {
    const stopped = at !== null && installedAt > at;
    return { id: itemId, readyAt: stopped ? Infinity : startedAt + installedAt * 1000 };
  });
  return { ...home, delivery: { arrivesAt: startedAt, startedAt, items: times } };
}

const PROBE_PLAYER = 'probe';
const PROBE_LOOK = {
  characterModel: 'kate',
  skinTone: 1,
  hairStyle: 2,
  hairColor: 1,
  topColor: 2,
  bottomColor: 0,
  shoeColor: 1,
} as const;

/** What the character of the page does, whichever scene says so. */
const probePerformance = (): Performance | null =>
  performanceOf(PROBE_PLAYER) ??
  bathers.get(PROBE_PLAYER) ??
  sleepers.get(PROBE_PLAYER) ??
  activityPerformer.performance;

/** A dish that was made for `servings` and has `left`. */
const probeDish = (
  recipeId: RecipeId,
  servings: number,
  left: number,
  place: 'worktop' | 'fridge',
) => ({
  id: 'probe-dish',
  recipeId,
  servings: left,
  cookedServings: servings,
  place,
  goesOffAt: Number.MAX_SAFE_INTEGER,
});

function probePlate(): HomePlate {
  const chair = getActiveHouse().objects.find((object) => object.actions.includes('dine'));
  const { x, z } = getMealSpot(chair ?? null, 0) ?? { x: 2, z: 0.5 };
  return { id: 'probe-plate', recipeId: 'roast-chicken', x, z };
}

/** What `do=` says, as the character would be asked for it. */
function probeRequest(text: string): ActivityRequest {
  const [kind, what = '', more = ''] = text.split(':');
  switch (kind) {
    case 'cook':
      return { kind, recipeId: what as RecipeId, servings: Number(more || 2) };
    case 'serve':
      return { kind, dish: probeDish(what as RecipeId, 4, 4, more as 'worktop' | 'fridge') };
    case 'store':
      return { kind, dish: probeDish(what as RecipeId, 4, 4, 'worktop') };
    case 'wash':
      return { kind, plate: probePlate(), how: what as 'sink' | 'dishwasher' };
    default:
      return { kind: 'dress', itemId: 'house-wardrobe' };
  }
}

/** Puts the kitchen as the address says, once the home is there. */
function setUpKitchen(params: URLSearchParams): void {
  const [recipeId, servings = '4', left = servings] = params.get('dish')?.split(':') ?? [];
  const plates = params.has('plates') ? [probePlate()] : [];
  const dish = recipeId
    ? [probeDish(recipeId as RecipeId, Number(servings), Number(left), 'worktop')]
    : [];
  useWorldStore.getState().setKitchen({ cooking: null, dishes: dish, plates });
  const text = params.get('do');
  if (!text) return;
  const request = probeRequest(text);
  if (request.kind === 'cook')
    startCooking(request.recipeId, request.servings, Number(params.get('from') ?? 0));
  else beginActivity(request);
}

/** Begins the visit that `visit=` asks for, beside the piece. */
function setUpBathroom(params: URLSearchParams): void {
  const act = params.get('visit') as BathroomAct | null;
  const use = act === 'shower' ? 'shower' : act === 'bath' ? 'bathtub' : 'toilet';
  const [item] = act ? bathroomPieces(use) : [];
  const from = item && bathroomStand(item, getActiveHouse());
  if (!act || !item || !from) return;
  const visit = { itemId: item.id, act, from, heading: 0, elapsedMs: 0 };
  bathroomNews({ type: 'bathroom', playerId: PROBE_PLAYER, visit });
}

/** Begins the night that `bed=` asks for, a step away from the bed. */
function setUpBed(params: URLSearchParams): void {
  if (!params.has('bed')) return;
  const bed = getActiveInteractables().find(
    (o) => isBed(o) && (!params.has('piece') || o.id === params.get('piece')),
  );
  const seatIndex = Number(params.get('bed'));
  const pose = bed && getSeatPose(bed, seatIndex, 'sleep');
  const { home } = useGameStore.getState();
  const item = home?.items.find(({ id }) => id === bed?.id);
  const around = home && item && { ...home, item, house: getActiveHouse(), isUsable };
  const clothes = bed && bedClothes({ bed, seatIndex }, around ?? null);
  if (!pose || !clothes) return;
  // The scene takes the colours of what comes off from here.
  useGameStore.setState(probeLook(params));
  const leavesAtMs = params.has('up') ? Number(params.get('up')) * 1000 : null;
  const from = pose.approach;
  const visit = {
    objectId: bed.id,
    seatIndex,
    from,
    heading: 0,
    clothes,
    elapsedMs: 0,
    leavesAtMs,
  };
  bedNews({ type: 'bed', playerId: PROBE_PLAYER, visit });
}

function wornInProbe(params: URLSearchParams): Equipment {
  const items = (params.get('wear') ?? '').split(',').flatMap((id) => getShopItem(id) ?? []);
  return { ...EMPTY_EQUIPMENT, ...Object.fromEntries(items.map(({ slot, id }) => [slot, id])) };
}

/** Who is asked for by `who=`, `skin=` and `wear=`. */
function probeLook(params: URLSearchParams): {
  appearance: AvatarAppearance;
  equipment: Equipment;
} {
  const man = { characterModel: 'remy', hairStyle: 1 } as const;
  const skinTone = Number(params.get('skin') ?? PROBE_LOOK.skinTone);
  const own = params.get('who') === 'remy' ? man : {};
  return { appearance: { ...PROBE_LOOK, ...own, skinTone }, equipment: wornInProbe(params) };
}

/** The character who builds or uses the furniture, with whatever the scene says. */
function ProbeUser() {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<MotionState>({ moving: false, speed: 0 });
  const hands = useRef<WorkPose | null>(null);
  const modesty = useWorldStore((state) => state.modesty[PROBE_PLAYER]);
  const { search } = window.location;
  const look = useMemo(() => probeLook(new URLSearchParams(search)), [search]);
  useFrame(() => {
    const performance = probePerformance();
    hands.current = performance?.work ?? null;
    if (!group.current || !performance) return;
    const { position, heading, speed, lift = 0 } = performance;
    group.current.position.set(position.x, lift, position.z);
    group.current.rotation.y = heading;
    motion.current = { moving: speed > 0, speed };
  }, MOVE_FIRST);
  return (
    <group ref={group}>
      <CharacterModel
        {...look}
        lod={search.includes('lod=low') ? 'low' : 'full'}
        motion={motion}
        work={hands}
        modesty={modesty}
        debugKey="probe"
      />
    </group>
  );
}

/**
 * Metres from the camera of `follow=` to the character, and how many of them before it are in the
 * picture.
 */
const FOLLOW_DISTANCE = 6;
const FOLLOW_CLEAR = 0.9;

/** Looks at whoever uses the furniture: see `follow=` at the top of the file. */
function FollowCamera({ view }: { view: string }) {
  const isFixed = view.endsWith(',fixed');
  const [left = 0, above = 30, clear = FOLLOW_CLEAR] = view
    .replace(',fixed', '')
    .split(',')
    .map(Number);
  const [side, up] = [left, above].map(THREE.MathUtils.degToRad) as [number, number];
  useFrame(({ camera }) => {
    const performance = probePerformance();
    if (!performance || !(camera instanceof THREE.OrthographicCamera)) return;
    const { position, heading } = performance;
    camera.position
      .setFromSphericalCoords(FOLLOW_DISTANCE, Math.PI / 2 - up, (isFixed ? 0 : heading) + side)
      .add(new THREE.Vector3(position.x, 1.05, position.z));
    camera.lookAt(position.x, 1.05, position.z);
    camera.near = FOLLOW_DISTANCE - clear;
    camera.updateProjectionMatrix();
  });
  return null;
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
  const builds = params.has('build');
  const uses = ['do', 'visit', 'bed'].some((name) => params.has(name));
  const follow = params.get('follow');
  useEffect(() => {
    if (isWallView(walls)) useGameStore.getState().setWallView(walls);
    placeLocalPlayer({ x: px, z: pz }, 0);
  }, [walls, px, pz]);
  useEffect(() => {
    useWorldStore.getState().setMap(map, null);
    const home = sampleHome(new URLSearchParams(window.location.search));
    useGameStore.getState().setHome({ ...home, building, unit });
    if (map !== 'house') return;
    setUpKitchen(new URLSearchParams(window.location.search));
    setUpBathroom(new URLSearchParams(window.location.search));
    setUpBed(new URLSearchParams(window.location.search));
  }, [map, building, unit]);
  const capped = params.get('capped') === '1';
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas
        orthographic
        frameloop={capped ? 'never' : 'always'}
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, config.dprCap]}
        camera={{ position: [cx + 23, 27, cz + 23], zoom, near: 0.1, far: 200 }}
        gl={probeRenderer(params)}
        onCreated={({ camera }) => camera.lookAt(cx, 0.4, cz)}
      >
        {capped ? <CappedFrameLoop /> : null}
        <color attach="background" args={['#cfe6f3']} />
        <fog attach="fog" args={['#cfe6f3', 55, config.fogFar]} />
        {map === 'house' ? <HouseSet /> : <StreetSet />}
        {uses || builds ? (
          <Suspense fallback={null}>
            <ProbeUser />
          </Suspense>
        ) : null}
        {follow ? <FollowCamera view={follow} /> : null}
        {map === 'house' && !builds && !uses ? (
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

  const follow = params.get('follow');
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search);
    if (!asked.has('bed')) return;
    deliveryClock.frozenAt = asked.has('at') ? Number(asked.get('at')) : null;
    Object.assign(window, { __simsisProbeClock: deliveryClock });
    useWorldStore.getState().setMap(floor === 1 ? 'mall1' : 'mall', null);
    setUpBed(asked);
  }, [floor]);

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
        gl={probeRenderer(params)}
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
        {params.has('bed') ? (
          <Suspense fallback={null}>
            <ProbeUser />
            <ShopBedScene materials={materials} detail={config.detail} />
          </Suspense>
        ) : null}
        {follow ? <FollowCamera view={follow} /> : null}
        <GraphicsEffects />
      </Canvas>
    </div>
  );
}
