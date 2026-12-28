import { getFurniture, isCircleClear, translate, type DeliveryJob } from '@the-simsis/game-config';
import type { AvatarAppearance, HomeItem } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../../../state/useGameStore';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { getActiveWorld } from '../../../world/activeWorld';
import { SpeechBubble, type MotionState } from '../../Avatar';
import { MOVE_FIRST } from '../../motion/characterMotion';
import { CharacterModel, type CharacterLod } from '../../CharacterModel';
import { npcEquipment } from '../../npcOutfits';
import { useWarmCompile } from '../../warmCompile';
import type { WorkPose } from '../../workLayer';
import type { AssemblyStages } from '../assembly/AssemblyStages';
import type { HomeKit } from '../HomeFurniture';
import { deliverySeconds } from './deliveryClock';
import { Hands } from './hands';
import { JobProps } from './JobProps';
import { jobMoment } from './jobTimeline';

/** Seconds after the door opens at which the first worker says hello, with words and with the hand. */
const HELLO = { from: 1.1, to: 3.3 } as const;
const WAVE = { from: 1.6, to: 2.7 } as const;

interface WorkerLook {
  readonly name: string;
  readonly appearance: AvatarAppearance;
}

const base = { topColor: 1, bottomColor: 3, shoeColor: 1 } as const;
/** Their clothes are in `npcOutfits.ts`. */
const CREW: readonly WorkerLook[] = [
  {
    name: 'Toni',
    appearance: {
      ...base,
      characterModel: 'remy',
      skinTone: 2,
      hairStyle: 1,
      hairColor: 1,
      facialHair: 1,
    },
  },
  {
    name: 'Merche',
    appearance: { ...base, characterModel: 'kate', skinTone: 1, hairStyle: 2, hairColor: 0 },
  },
  {
    name: 'Óscar',
    appearance: {
      ...base,
      characterModel: 'remy',
      skinTone: 4,
      hairStyle: 0,
      hairColor: 0,
      facialHair: 3,
    },
  },
];

interface Props {
  index: number;
  /** In the order they are done. */
  jobs: readonly DeliveryJob[];
  items: readonly HomeItem[];
  stages: AssemblyStages;
  kit: HomeKit;
  cardboard: THREE.Material;
  detail: DetailLevel;
  /** Low draws every character as a silhouette. */
  shown: Exclude<CharacterLod, 'hidden'>;
}

/** The job a worker is at, or the next one. */
function jobAt(jobs: readonly DeliveryJob[], seconds: number): number {
  const index = jobs.findIndex((job) => seconds < job.goneAt);
  return index < 0 ? jobs.length - 1 : index;
}

function useJobProps(
  job: DeliveryJob,
  { items, stages, kit, cardboard, detail }: Omit<Props, 'index' | 'jobs' | 'shown'>,
): JobProps {
  // What is known of the piece changes while others are put together; this one was chosen at the door.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  const item = useMemo(() => items.find((entry) => entry.id === job.itemId)!, [job]);
  const props = useMemo(() => {
    const { geometry } = getActiveWorld();
    return new JobProps({
      job,
      item,
      stages,
      piece: getFurniture(job.sku)!,
      kit,
      cardboard,
      detail,
      isFree: (point) => isCircleClear(point, 0.22, geometry),
    });
  }, [job, item, stages, kit, cardboard, detail]);
  useEffect(() => () => props.dispose(), [props]);
  return props;
}

function waving(hands: Hands, seconds: number): WorkPose | null {
  hands.reset();
  if (seconds >= WAVE.from && seconds < WAVE.to) hands.wave(seconds);
  return hands.pose();
}

/** One worker with what they carry, wherever the clock says (TASK-082). */
export function DeliveryWorker({ index, jobs, shown, ...props }: Props) {
  const { cardboard } = props;
  const { name, appearance } = CREW[index]!;
  const locale = useGameStore((state) => state.locale);
  const [current, setCurrent] = useState(() => jobAt(jobs, deliverySeconds() ?? 0));
  const [hidden, setHidden] = useState(true);
  const [greeting, setGreeting] = useState(false);
  const job = jobs[Math.min(current, jobs.length - 1)]!;
  const load = useJobProps(job, props);
  const propsGroup = useRef<THREE.Group>(null);
  // Linked while the workers wait outside, so nothing stops when they come in.
  useWarmCompile(propsGroup, cardboard);

  const body = useRef<THREE.Group>(null);
  const motion = useRef<MotionState>({ moving: false, speed: 0 });
  const work = useRef<WorkPose | null>(null);
  const hands = useMemo(() => new Hands(), []);

  useFrame(() => {
    const seconds = deliverySeconds();
    const group = body.current;
    if (!group) return;
    const now = seconds ?? -1;
    const moment = jobMoment(job, now, index === 0 && current === 0);
    const outside = seconds === null || moment.hidden || moment.stage === 'gone';
    // What they carry waits on the landing while they greet.
    const handling = load.update(moment);
    const { position, heading, speed } = load.performance ?? moment;
    group.position.set(position.x, 0, position.z);
    // Turning to the piece on arrival is the business of the job.
    group.rotation.y = moment.working > 0.5 ? heading : moment.heading;
    motion.current.moving = speed > 0;
    motion.current.speed = speed;
    work.current = moment.stage === 'greeting' ? waving(hands, now) : handling;

    // React only hears when something of this changes.
    if (outside !== hidden) setHidden(outside);
    const next = jobAt(jobs, now);
    if (next !== current) setCurrent(next);
    const says = index === 0 && now >= HELLO.from && now < HELLO.to;
    if (says !== greeting) setGreeting(says);
  }, MOVE_FIRST);

  return (
    <>
      <group ref={body}>
        <CharacterModel
          appearance={appearance}
          equipment={npcEquipment('house', name)}
          motion={motion}
          work={work}
          lod={hidden ? 'hidden' : shown}
          debugKey={`npc:${name}`}
          variantSeed={`npc:${name}`}
        />
        {/* Over the name of the player, who is beside them. */}
        <group position-y={0.45}>
          {greeting ? <SpeechBubble>{translate(locale, 'delivery.hello')}</SpeechBubble> : null}
        </group>
      </group>
      <group ref={propsGroup}>
        <primitive object={load.group} />
      </group>
    </>
  );
}
