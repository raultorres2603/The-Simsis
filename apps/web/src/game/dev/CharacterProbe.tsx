import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  EMPTY_EQUIPMENT,
  MALL_WORLD,
  getActionAnchor,
  getAnchoredExecution,
  getInteractableById,
  getSeatPose,
  getShopItem,
  mealDurationMs,
  type Equipment,
  type MealPlace,
} from '@the-simsis/game-config';
import type { AvatarAppearance, CharacterModel as CharacterModelId } from '@the-simsis/game-types';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { ClothBenchPanel, ClothView, setUpClothBench } from './ClothBench';
import { useGameStore } from '../../state/useGameStore';
import type { PlayerMealState } from '../../state/useRoomStore';
import type { CharacterActionFrame } from '../scene/CharacterActionOverlay';
import type { Ground } from '../scene/motion/footPlanting';
import { SHAPE_REACH } from '../scene/face/faceShapes';
import { MOVE_FIRST } from '../scene/motion/characterMotion';
import { CharacterModel } from '../scene/CharacterModel';
import type { MotionState } from '../scene/Avatar';
import type { CharacterActionTrigger } from '../scene/characterAnimation';
import type { BodyPart, WornLook } from '../makehuman/wornLooks';
import { createProbeWebGPURenderer } from './probeRenderer';
import { createGaitRecorder, createRoute, GAIT_ROUTES, type GaitRoute } from './gaitRecorder';
import { Lighting } from '../scene/Lighting';
import { Fixtures, SeatingInstances } from '../scene/mall/MallFurnishing';
import { createMallMaterials } from '../scene/mall/mallMaterials';
import { CappedFrameLoop } from '../settings/CappedFrameLoop';
import { getGraphicsConfig } from '../settings/GraphicsConfig';

/**
 * DEV-only character lab (TASK-059): one or more characters on a neutral floor under the real
 * plaza lighting, with a scripted motion so clothing, hair and accessory motion can be captured
 * and measured without signing in. Query parameters:
 *
 * - `model=remy|kate`, `hair=<0-9>`, `facial=<0-10>`, `hairColor`, `skin`, `top`, `bottom`, `shoes` (palette indices)
 * - `eye=<0-8>` iris colour; `equip=<item id>,<item id>` worn shop items
 * - `worn=<asset id>,<asset id>` fitted MakeHuman files shown instead of the equipped items;
 *   `<id>:<rrggbb>` tints one. The slot is the id prefix (`full-` covers top and bottom).
 * - `gallery=<worn list>|<worn list>` one character per list in a row, seen from far away;
 *   `view=full|head|feet` frames it and `turn=<degrees>` rotates every character
 * - `item=<café item id>` puts a drink or food in the hands; `motion=eat` eats it where it stands,
 *   and `motion=dine` serves it on a real café table, sits down and eats it there (TASK-070)
 * - `motion=idle|walk|run|stopgo|turn|sit|gesture` scripted movement (`sit` sits down in place
 *   and stands up again; `gesture` cycles the wave, cheer and clap overlays)
 * - `motion=route&route=straight|stops|reverse|corners|speeds|spin&speed=<m/s>` moves like the player
 *   does and records the feet in `window.__simsisGait` (TASK-089); it is meant for `cam=followSide`
 * - `face=<shape>:<weight>,...` holds face shapes (`faceShapes.ts`) for a picture of them, and
 *   `ground=slope|stairs` puts the character on a floor that is not flat
 * - `motion=talk|sleep` talks, or lies asleep on the floor
 * - `cam=front|side|back|table|tableLeft|close|face|headFront|headSide|headBack|iso|wide|track|follow|followBack`
 * - `pose=still` holds the character's reduced-motion idle pose; `count=<n>` builds a grid
 * - `bench=1`, `grid=1`, `fabric=<id>` and `cloth=all` are for the cloth (see `ClothBench.tsx`)
 * - `capped=1` draws at the frame rate of the game (TASK-075) instead of that of the screen
 * - `freeze=<seconds>` stops the frame loop after that long (stable screenshots)
 * - `renderer=webgpu` opts into the experimental renderer and reports the actual backend
 */

type ProbeMotion =
  | 'idle'
  | 'walk'
  | 'run'
  | 'stopgo'
  | 'turn'
  | 'sit'
  | 'gesture'
  | 'eat'
  | 'dine'
  | 'route'
  | 'talk'
  | 'sleep';

const PROBE_MOTIONS: readonly ProbeMotion[] = [
  'idle',
  'walk',
  'run',
  'stopgo',
  'turn',
  'sit',
  'gesture',
  'eat',
  'dine',
  'route',
  'talk',
  'sleep',
];

/** The seat used by `motion=dine`; the probe moves the camera and the floor to it. */
const DINE_SEAT = 'mall-mercat-chair-0-n';
const DINE_TABLE = 'mall-mercat-table-0';
const DINE_ORIGIN = getInteractableById(DINE_SEAT)!.position;

const WALK_SPEED = 1.6;
const RUN_SPEED = 4.2;

interface ProbeParams {
  appearance: AvatarAppearance;
  equipment: Equipment;
  fitted?: WornLook[];
  gallery: WornLook[][];
  turn: number;
  motion: ProbeMotion;
  cam: string;
  count: number;
  freeze: number | null;
  still: boolean;
  item: string | null;
  route: GaitRoute;
  speed: number;
  face: string | null;
  ground: string;
}

function intParam(params: URLSearchParams, key: string, fallback: number): number {
  const value = Number(params.get(key));
  return Number.isInteger(value) && params.has(key) ? value : fallback;
}

function readFitted(value: string): WornLook[] {
  return value.split(',').map((entry) => {
    const [asset = '', color] = entry.split(':');
    const prefix = asset.split('-')[0]!;
    const slot = prefix === 'full' ? 'top' : prefix === 'hair' ? 'hairStyle' : prefix;
    const covers: BodyPart[] =
      prefix === 'full'
        ? ['top', 'bottom']
        : ['top', 'bottom', 'shoes'].includes(prefix)
          ? [prefix as BodyPart]
          : [];
    return {
      slot: slot as WornLook['slot'],
      asset,
      color: color ? `#${color}` : prefix === 'hair' || prefix === 'beard' ? '#4a2f23' : undefined,
      covers,
    };
  });
}

function readParams(): ProbeParams {
  const params = new URLSearchParams(window.location.search);
  const model: CharacterModelId = params.get('model') === 'kate' ? 'kate' : 'remy';
  const equipment: Equipment = { ...EMPTY_EQUIPMENT };
  for (const id of (params.get('equip') ?? '').split(',').filter(Boolean)) {
    const item = getShopItem(id);
    if (item) (equipment as Record<string, string | null>)[item.slot] = id;
  }
  const motion = (params.get('motion') ?? 'idle') as ProbeMotion;
  const freeze = params.has('freeze') ? Number(params.get('freeze')) : null;
  return {
    appearance: {
      characterModel: model,
      skinTone: intParam(params, 'skin', 1),
      hairStyle: intParam(params, 'hair', 1),
      hairColor: intParam(params, 'hairColor', 1),
      topColor: intParam(params, 'top', 0),
      bottomColor: intParam(params, 'bottom', 0),
      shoeColor: intParam(params, 'shoes', 0),
      facialHair: intParam(params, 'facial', 0),
      eyeColor: intParam(params, 'eye', 0),
    },
    equipment,
    fitted: params.get('worn') ? readFitted(params.get('worn')!) : undefined,
    gallery: (params.get('gallery') ?? '').split('|').filter(Boolean).map(readFitted),
    turn: THREE.MathUtils.degToRad(Number(params.get('turn') ?? 0)),
    motion: PROBE_MOTIONS.includes(motion) ? motion : 'idle',
    cam: params.has('gallery') ? (params.get('view') ?? 'full') : (params.get('cam') ?? 'front'),
    still: params.get('pose') === 'still',
    count: Math.max(1, Math.min(40, intParam(params, 'count', 1))),
    item: params.get('item'),
    route: GAIT_ROUTES.find((route) => route === params.get('route')) ?? 'straight',
    speed: Number(params.get('speed') ?? 3.4),
    face: params.get('face'),
    ground: params.get('ground') ?? 'flat',
    freeze: freeze !== null && Number.isFinite(freeze) ? freeze : null,
  };
}

/** Scripted path: position, yaw and speed at time `t` for one motion mode. */
function probePose(
  motion: ProbeMotion,
  t: number,
): { x: number; z: number; yaw: number; speed: number } {
  switch (motion) {
    case 'walk':
    case 'run': {
      const speed = motion === 'walk' ? WALK_SPEED : RUN_SPEED;
      const radius = 2.4;
      const angle = (t * speed) / radius;
      // Counter-clockwise circle; the body faces its velocity.
      return {
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        yaw: -angle + Math.PI,
        speed,
      };
    }
    case 'stopgo': {
      // 2.2 s run to the right, 1.8 s still, 2.2 s back, 1.8 s still.
      const cycle = t % 8;
      const leg = (from: number, to: number, local: number) => {
        const k = Math.min(1, local / 2.2);
        const eased = k * k * (3 - 2 * k);
        const speed = (Math.abs(to - from) * 6 * k * (1 - k)) / 2.2;
        return { x: from + (to - from) * eased, speed };
      };
      if (cycle < 2.2) return { ...leg(-2.5, 2.5, cycle), z: 0, yaw: Math.PI / 2 };
      if (cycle < 4) return { x: 2.5, z: 0, yaw: Math.PI / 2, speed: 0 };
      if (cycle < 6.2) return { ...leg(2.5, -2.5, cycle - 4), z: 0, yaw: -Math.PI / 2 };
      return { x: -2.5, z: 0, yaw: -Math.PI / 2, speed: 0 };
    }
    case 'turn': {
      // A quick half turn every 2 s, standing still.
      const step = Math.floor(t / 2);
      const local = Math.min(1, (t % 2) / 0.35);
      return { x: 0, z: 0, yaw: step * Math.PI + local * Math.PI, speed: 0 };
    }
    case 'idle':
    case 'sit':
    case 'gesture':
    case 'eat':
    case 'dine':
    case 'route':
    case 'talk':
    case 'sleep':
      return { x: 0, z: 0, yaw: 0, speed: 0 };
  }
}

const PROBE_ACTIONS: ReadonlySet<ProbeMotion> = new Set(['sit', 'gesture', 'talk', 'sleep']);
const GESTURES = ['wave', 'cheer', 'clap'] as const;

/**
 * Low-frequency action triggers for the `sit` and `gesture` motions: sit down in place for 6 s,
 * stand for 4 s; or one gesture overlay every 3.5 s. State changes a few times per cycle only.
 */
function useProbeAction(
  motion: ProbeMotion,
): { trigger: CharacterActionTrigger | null; seated: boolean } | null {
  const [state, setState] = useState<{ trigger: CharacterActionTrigger | null; seated: boolean }>({
    trigger: null,
    seated: false,
  });
  useEffect(() => {
    if (!PROBE_ACTIONS.has(motion)) return;
    let revision = 0;
    let seated = false;
    const fire = () => {
      revision += 1;
      if (motion === 'gesture') {
        const actionId = GESTURES[(revision - 1) % GESTURES.length]!;
        setState({
          trigger: { actionId, phase: 'overlay', revision, receivedAt: performance.now() },
          seated: false,
        });
        return 3500;
      }
      if (motion === 'talk') {
        setState({
          trigger: { actionId: 'talk', phase: 'overlay', revision, receivedAt: Date.now() },
          seated: false,
        });
        return 3000;
      }
      seated = motion === 'sleep' || !seated;
      setState({
        trigger: {
          actionId: motion === 'sleep' ? 'sleep' : 'sit',
          phase: seated ? 'enter' : 'exit',
          revision,
          receivedAt: performance.now(),
        },
        seated,
      });
      return seated ? 6000 : 4000;
    };
    let timer = window.setTimeout(function tick() {
      timer = window.setTimeout(tick, fire());
    }, 500);
    return () => window.clearTimeout(timer);
  }, [motion]);
  return PROBE_ACTIONS.has(motion) ? state : null;
}

/** Repeats one meal in the hand, with a pause to show the carry pose. */
function useProbeMeal(item: string | null, place: MealPlace, running: boolean) {
  const [meal, setMeal] = useState<PlayerMealState | null>(null);
  useEffect(() => {
    if (!item || !running) return;
    let timer = window.setTimeout(function eat() {
      setMeal({ itemId: item, place, startedAt: Date.now() });
      if (place === 'table') return;
      timer = window.setTimeout(
        () => {
          setMeal(null);
          timer = window.setTimeout(eat, 1500);
        },
        mealDurationMs(item, place) + 500,
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [item, place, running]);
  return meal;
}

/** The dine action on a real seat, without a room: serve, sit down, eat. */
function DiningCharacter({ params }: { params: ProbeParams }) {
  const group = useRef<THREE.Group>(null);
  const [trigger, setTrigger] = useState<CharacterActionTrigger | null>(null);
  const [seated, setSeated] = useState(false);
  const meal = useProbeMeal(params.item, 'table', seated);
  const object = getInteractableById(DINE_SEAT)!;
  const pose = getSeatPose(object, 0, 'dine')!;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const from = getSeatPose(object, 0, 'dine')!;
      setTrigger({
        actionId: 'dine',
        phase: 'enter',
        revision: 1,
        receivedAt: Date.now(),
        transition: {
          actionId: 'dine',
          phase: 'enter',
          startPosition: from.approach,
          endPosition: from.position,
          startRotation: from.rotation + Math.PI / 2,
          endRotation: from.rotation,
          clipPhase: getAnchoredExecution('dine')!.enterPhase,
          anchor: getActionAnchor(object, 0, 'dine')!,
        },
      });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [object]);
  const onFrame = (frame: CharacterActionFrame) => {
    const node = group.current;
    if (!node) return;
    if (frame.position) node.position.set(frame.position.x, 0, frame.position.z);
    if (frame.rotation !== null) node.rotation.y = frame.rotation;
    node.position.y = frame.visualOffsetY;
    if (frame.completed) setSeated(true);
  };
  return (
    <group
      ref={group}
      name="probe-character"
      position={[pose.approach.x, 0, pose.approach.z]}
      rotation-y={pose.rotation + Math.PI / 2}
    >
      <CharacterModel
        appearance={params.appearance}
        equipment={params.equipment}
        variantSeed="probe-0"
        debugKey="probe:probe-0"
        debugLocal
        action={trigger}
        seated={trigger !== null}
        seatedActionId={trigger ? 'dine' : null}
        onActionFrame={onFrame}
        heldItemId={params.item}
        meal={meal}
      />
    </group>
  );
}

function DiningSet() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const materials = useMemo(
    () =>
      createMallMaterials({
        quality: config.materialQuality,
        anisotropy: config.anisotropy,
        textureScale: config.textureScale,
      }),
    [config],
  );
  useEffect(() => () => materials.dispose(), [materials]);
  const world = useMemo(
    () => ({
      ...MALL_WORLD,
      seating: MALL_WORLD.seating.filter((seat) => seat.id === DINE_SEAT),
      fixtures: MALL_WORLD.fixtures.filter((item) => item.id === DINE_TABLE),
    }),
    [],
  );
  return (
    <>
      <SeatingInstances world={world} materials={materials} detail={config.detail} />
      <Fixtures world={world} materials={materials} detail={config.detail} floor={0} />
    </>
  );
}

function ProbeCharacter({
  params,
  fitted,
  offset,
  seed,
}: {
  params: ProbeParams;
  fitted?: WornLook[];
  offset: [number, number];
  seed: string;
}) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<MotionState>({ moving: false, speed: 0 }) as MutableRefObject<MotionState>;
  const clock = useRef(0);
  const route = useMemo(() => createRoute(params.route, params.speed), [params]);
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    clock.current += step;
    const pose = params.motion === 'route' ? route(step) : probePose(params.motion, clock.current);
    motion.current.moving = pose.speed > 0.05;
    motion.current.speed = pose.speed;
    const node = group.current;
    if (!node) return;
    const [x, z] = [offset[0] + pose.x, offset[1] + pose.z];
    node.position.set(x, PROBE_GROUNDS[params.ground]?.height(x, z) ?? 0, z);
    node.rotation.y = pose.yaw + params.turn;
  }, MOVE_FIRST);
  const action = useProbeAction(params.motion);
  const meal = useProbeMeal(params.item, 'hand', params.motion === 'eat');
  return (
    <group ref={group} name="probe-character">
      <CharacterModel
        appearance={params.appearance}
        equipment={params.equipment}
        fitted={fitted}
        motion={motion}
        animated={!params.still}
        variantSeed={seed}
        debugKey={`probe:${seed}`}
        debugLocal={seed === 'probe-0' || params.gallery.length > 0}
        action={action?.trigger ?? null}
        seated={action?.seated ?? false}
        heldItemId={params.item}
        meal={meal}
        ground={PROBE_GROUNDS[params.ground]}
      />
    </group>
  );
}

const CAMERAS: Record<
  string,
  { position: [number, number, number]; target: [number, number, number]; fov: number }
> = {
  front: { position: [0, 1.25, 3.6], target: [0, 0.95, 0], fov: 32 },
  side: { position: [3.6, 1.25, 0], target: [0, 0.95, 0], fov: 32 },
  quarter: { position: [-1.7, 1.7, 2.1], target: [0, 1.1, 0.25], fov: 30 },
  quarterLeft: { position: [1.7, 1.7, 2.1], target: [0, 1.1, 0.25], fov: 30 },
  /** Across the table of `motion=dine`. */
  table: { position: [-0.9, 1.5, 1.75], target: [0, 0.95, 0.25], fov: 26 },
  tableLeft: { position: [1.1, 1.45, 1.6], target: [0, 0.95, 0.25], fov: 26 },
  back: { position: [0, 1.35, -3.6], target: [0, 0.95, 0], fov: 32 },
  close: { position: [0.35, 1.62, 1.15], target: [0, 1.5, 0], fov: 30 },
  face: { position: [0.2, 1.58, 0.68], target: [0, 1.53, 0], fov: 24 },
  headFront: { position: [0, 1.58, 0.9], target: [0, 1.53, 0], fov: 29 },
  headSide: { position: [0.9, 1.58, 0], target: [0, 1.53, 0], fov: 29 },
  headBack: { position: [0, 1.58, -0.9], target: [0, 1.53, 0], fov: 29 },
  iso: { position: [9, 9.5, 9], target: [0, 0.6, 0], fov: 32 },
  wide: { position: [0, 6, 10], target: [0, 0.8, 0], fov: 40 },
  // Gallery framings: a long lens, so every character in the row is seen straight on.
  full: { position: [0, 1.3, 16], target: [0, 0.93, 0], fov: 7.2 },
  head: { position: [0, 1.62, 16], target: [0, 1.55, 0], fov: 2 },
  feet: { position: [0, 1.6, 16], target: [0, 0.3, 0], fov: 2.6 },
  track: { position: [0, 1.4, 7], target: [0, 0.9, 0], fov: 34 },
};

/** `follow*`: the camera keeps one angle on the first character while it moves. */
const FOLLOW: Record<string, [number, number, number]> = {
  follow: [2.6, 0.5, 2.6],
  followBack: [-2.4, 0.7, -2.8],
  followSide: [4.2, 0.15, 0],
  followFront: [0.6, 0.2, 4.2],
};

function ProbeCamera({ cam, origin }: { cam: string; origin: { x: number; z: number } }) {
  const getState = useThree((state) => state.get);
  useFrame(({ camera, scene }) => {
    const offset = FOLLOW[cam];
    const character = scene.getObjectByName('probe-character');
    if (!offset || !character) return;
    const { x, y, z } = character.position;
    const yaw = character.rotation.y;
    const side = offset[0] * Math.cos(yaw) + offset[2] * Math.sin(yaw);
    const front = offset[2] * Math.cos(yaw) - offset[0] * Math.sin(yaw);
    camera.position.set(x + side, y + 0.9 + offset[1], z + front);
    camera.lookAt(x, y + 0.9, z);
  });
  useEffect(() => {
    const camera = getState().camera;
    const preset = CAMERAS[cam] ?? CAMERAS.front!;
    const [x, y, z] = preset.position;
    camera.position.set(x + origin.x, y, z + origin.z);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = preset.fov;
      camera.updateProjectionMatrix();
    }
    const [targetX, targetY, targetZ] = preset.target;
    camera.lookAt(targetX + origin.x, targetY, targetZ + origin.z);
  }, [cam, getState, origin]);
  return null;
}

function observeProbeDraws(scene: THREE.Scene, gl: THREE.WebGLRenderer) {
  const previousOnAfterRender = scene.onAfterRender;
  let lastFrame: Record<string, string | number> | null = null;
  // The WebGPU renderer may reset its counters before the next browser read.
  scene.onAfterRender = function (...args) {
    previousOnAfterRender.apply(this, args);
    lastFrame = {
      backend: gl.domElement.dataset.renderer ?? 'webgl2',
      calls:
        'drawCalls' in gl.info.render ? Number(gl.info.render.drawCalls) : gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      programs:
        'programs' in gl.info.memory
          ? Number(gl.info.memory.programs)
          : (gl.info.programs?.length ?? 0),
    };
  };
  return {
    info: () => lastFrame,
    stop: () => {
      scene.onAfterRender = previousOnAfterRender;
    },
  };
}

/** Holds the face shapes of `face=` for a picture of them. */
function FacePose({ shapes }: { shapes: string }) {
  const scene = useThree((state) => state.scene);
  const wanted = useMemo(
    () => shapes.split(',').map((entry) => entry.split(':') as [string, string]),
    [shapes],
  );
  useFrame(() => {
    scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.morphTargetInfluences) return;
      object.morphTargetInfluences.fill(0);
      if (/^(Teeth|Tongue)$/.test(object.name)) object.visible = true;
      for (const [name, weight] of wanted) {
        const slot = object.morphTargetDictionary?.[name];
        if (slot !== undefined) object.morphTargetInfluences[slot] = Number(weight) * SHAPE_REACH;
      }
    });
  });
  return null;
}

/** Floors that are not flat, to look at the feet on them. */
const PROBE_GROUNDS: Readonly<Record<string, Ground>> = {
  slope: { height: (_, z) => z * 0.22 },
  stairs: { height: (_, z) => Math.max(0, Math.floor(z / 0.32)) * 0.15 },
};

function ProbeGround({ name }: { name: string }) {
  const ground = PROBE_GROUNDS[name];
  const steps = useMemo(() => {
    if (!ground) return [];
    if (name === 'stairs')
      return Array.from({ length: 60 }, (_, i) => ({ z: (i + 0.5) * 0.32, y: i * 0.15, tilt: 0 }));
    return [{ z: 0, y: 0, tilt: -Math.atan(0.22) }];
  }, [ground, name]);
  return steps.map(({ z, y, tilt }) => (
    <mesh key={z} position={[0, y - 0.1, z]} rotation-x={tilt} receiveShadow>
      <boxGeometry args={[2.4, 0.2, tilt === 0 ? 0.32 : 40]} />
      <meshStandardMaterial color={Math.round(z / 0.32) % 2 ? '#a89a83' : '#c1b39a'} />
    </mesh>
  ));
}

/** Records the feet of the first character once every frame has been posed. */
function GaitRecording({ speed }: { speed: number }) {
  const scene = useThree((state) => state.scene);
  const recorder = useMemo(() => createGaitRecorder(scene), [scene]);
  useFrame((_, delta) => recorder.step(Math.min(delta, 0.05), speed));
  useEffect(() => {
    const probeWindow = window as unknown as { __simsisGait?: unknown };
    probeWindow.__simsisGait = recorder.samples;
    return () => {
      delete probeWindow.__simsisGait;
    };
  }, [recorder]);
  // A metre grid: sliding feet can be seen against it.
  return <gridHelper args={[60, 120, '#7d7466', '#a69b88']} position={[0, 0.002, 0]} />;
}

/** Publishes renderer counters and a frame-time sample for the probe scripts. */
function ProbeStats({ freeze, onFreeze }: { freeze: number | null; onFreeze: () => void }) {
  const gl = useThree((state) => state.gl);
  const elapsed = useRef(0);
  const frames = useRef<number[]>([]);
  useFrame((_, delta) => {
    elapsed.current += delta;
    frames.current.push(delta * 1000);
    if (frames.current.length > 600) frames.current.shift();
    if (freeze !== null && elapsed.current >= freeze) onFreeze();
  });
  const scene = useThree((state) => state.scene);
  useEffect(() => {
    const probeWindow = window as unknown as { __simsisCharacterProbe?: unknown };
    const draws = observeProbeDraws(scene, gl);
    probeWindow.__simsisCharacterProbe = {
      elapsed: () => elapsed.current,
      frameTimes: () => [...frames.current],
      info: draws.info,
    };
    return () => {
      draws.stop();
      delete probeWindow.__simsisCharacterProbe;
    };
  }, [gl, scene]);
  return null;
}

const ORIGIN = { x: 0, z: 0 };
const GALLERY_SPACING: Record<string, number> = { full: 0.95, head: 0.42, feet: 0.62 };

export default function CharacterProbe() {
  const params = useMemo(() => {
    setUpClothBench();
    return readParams();
  }, []);
  const tryWebGPU = new URLSearchParams(window.location.search).get('renderer') === 'webgpu';
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const capped = new URLSearchParams(window.location.search).get('capped') === '1';
  const [frozen, setFrozen] = useState(false);
  const dining = params.motion === 'dine';
  const count = params.gallery.length || params.count;
  const columns = Math.ceil(Math.sqrt(params.count));
  const offsets = useMemo(
    () =>
      Array.from({ length: count }, (_, index): [number, number] => {
        if (params.gallery.length > 0)
          return [(index - (count - 1) / 2) * (GALLERY_SPACING[params.cam] ?? 0.95), 0];
        if (params.count === 1) return [0, 0];
        const spacing = params.motion === 'idle' || params.motion === 'turn' ? 1.4 : 6;
        return [
          ((index % columns) - (columns - 1) / 2) * spacing,
          (Math.floor(index / columns) - (columns - 1) / 2) * spacing,
        ];
      }),
    [columns, count, params],
  );

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#cfe6f3' }}>
      <Canvas
        shadows={config.shadowType === 'hard' ? 'basic' : 'percentage'}
        dpr={[1, config.dprCap]}
        frameloop={frozen || capped ? 'never' : 'always'}
        camera={{ position: [0, 1.25, 3.6], fov: 32, near: 0.05, far: 200 }}
        gl={
          tryWebGPU ? createProbeWebGPURenderer : { antialias: true, preserveDrawingBuffer: true }
        }
      >
        <color attach="background" args={['#cfe6f3']} />
        <ProbeCamera cam={params.cam} origin={dining ? DINE_ORIGIN : ORIGIN} />
        {capped ? <CappedFrameLoop paused={frozen} /> : null}
        <Lighting />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#b9ad98" roughness={0.92} />
        </mesh>
        {dining ? (
          <>
            <DiningSet />
            <DiningCharacter params={params} />
          </>
        ) : (
          offsets.map((offset, index) => (
            <ProbeCharacter
              key={index}
              params={params}
              fitted={params.gallery[index] ?? params.fitted}
              offset={offset}
              seed={`probe-${index}`}
            />
          ))
        )}
        {params.face ? <FacePose shapes={params.face} /> : null}
        <ProbeGround name={params.ground} />
        {params.motion === 'route' ? <GaitRecording speed={params.speed} /> : null}
        <ClothView />
        <ProbeStats freeze={params.freeze} onFreeze={() => setFrozen(true)} />
      </Canvas>
      <ClothBenchPanel />
    </div>
  );
}
