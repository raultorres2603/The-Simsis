import { Canvas, useFrame, useThree, type CanvasProps } from '@react-three/fiber';
import { EMPTY_EQUIPMENT, getShopItem, type Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance, CharacterModel as CharacterModelId } from '@the-simsis/game-types';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { CharacterModel } from '../scene/CharacterModel';
import type { MotionState } from '../scene/Avatar';
import type { CharacterActionTrigger } from '../scene/characterAnimation';
import type { BodyPart, WornLook } from '../makehuman/wornLooks';
import { Lighting } from '../scene/Lighting';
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
 * - `motion=idle|walk|run|stopgo|turn|sit|gesture` scripted movement (`sit` sits down in place
 *   and stands up again; `gesture` cycles the wave, cheer and clap overlays)
 * - `cam=front|side|back|close|face|headFront|headSide|headBack|iso|wide|track|follow|followBack`
 * - `pose=still` holds the character's reduced-motion idle pose; `count=<n>` builds a grid
 * - `freeze=<seconds>` stops the frame loop after that long (stable screenshots)
 * - `renderer=webgpu` opts into the experimental renderer and reports the actual backend
 */

type ProbeMotion = 'idle' | 'walk' | 'run' | 'stopgo' | 'turn' | 'sit' | 'gesture';

const PROBE_MOTIONS: readonly ProbeMotion[] = [
  'idle',
  'walk',
  'run',
  'stopgo',
  'turn',
  'sit',
  'gesture',
];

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
      return { x: 0, z: 0, yaw: 0, speed: 0 };
  }
}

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
    if (motion !== 'sit' && motion !== 'gesture') return;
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
      seated = !seated;
      setState({
        trigger: {
          actionId: 'sit',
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
  return motion === 'sit' || motion === 'gesture' ? state : null;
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
  useFrame((_, delta) => {
    clock.current += Math.min(delta, 0.05);
    const pose = probePose(params.motion, clock.current);
    motion.current.moving = pose.speed > 0.05;
    motion.current.speed = pose.speed;
    const node = group.current;
    if (!node) return;
    node.position.set(offset[0] + pose.x, 0, offset[1] + pose.z);
    node.rotation.y = pose.yaw + params.turn;
  });
  const action = useProbeAction(params.motion);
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
        action={action?.trigger ?? null}
        seated={action?.seated ?? false}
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
};

function ProbeCamera({ cam }: { cam: string }) {
  const getState = useThree((state) => state.get);
  useFrame(({ camera, scene }) => {
    const offset = FOLLOW[cam];
    const character = scene.getObjectByName('probe-character');
    if (!offset || !character) return;
    const { x, z } = character.position;
    const yaw = character.rotation.y;
    const side = offset[0] * Math.cos(yaw) + offset[2] * Math.sin(yaw);
    const front = offset[2] * Math.cos(yaw) - offset[0] * Math.sin(yaw);
    camera.position.set(x + side, 0.9 + offset[1], z + front);
    camera.lookAt(x, 0.9, z);
  });
  useEffect(() => {
    const camera = getState().camera;
    const preset = CAMERAS[cam] ?? CAMERAS.front!;
    camera.position.set(...preset.position);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = preset.fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...preset.target);
  }, [cam, getState]);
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

const createProbeWebGPURenderer: CanvasProps['gl'] = async ({ canvas }) => {
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('The WebGPU character probe needs an HTML canvas.');
  }
  const { WebGPURenderer } = await import('three/webgpu');
  const renderer = new WebGPURenderer({ canvas, antialias: true });
  await renderer.init();
  canvas.dataset.renderer =
    'isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend === true
      ? 'webgpu'
      : 'webgpu-webgl2-fallback';
  return renderer;
};

const GALLERY_SPACING: Record<string, number> = { full: 0.95, head: 0.42, feet: 0.62 };

export default function CharacterProbe() {
  const params = useMemo(() => readParams(), []);
  const tryWebGPU = new URLSearchParams(window.location.search).get('renderer') === 'webgpu';
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const [frozen, setFrozen] = useState(false);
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
        frameloop={frozen ? 'never' : 'always'}
        camera={{ position: [0, 1.25, 3.6], fov: 32, near: 0.05, far: 200 }}
        gl={
          tryWebGPU ? createProbeWebGPURenderer : { antialias: true, preserveDrawingBuffer: true }
        }
      >
        <color attach="background" args={['#cfe6f3']} />
        <ProbeCamera cam={params.cam} />
        <Lighting />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#b9ad98" roughness={0.92} />
        </mesh>
        {offsets.map((offset, index) => (
          <ProbeCharacter
            key={index}
            params={params}
            fitted={params.gallery[index] ?? params.fitted}
            offset={offset}
            seed={`probe-${index}`}
          />
        ))}
        <ProbeStats freeze={params.freeze} onFreeze={() => setFrozen(true)} />
      </Canvas>
    </div>
  );
}
