import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../../../state/useGameStore';
import { useWorldStore } from '../../../../state/useWorldStore';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { localPlayerRuntime } from '../../../systems/localPlayer';
import { activityDone, wardrobeIsOpen, type HomeActivity } from '../../../world/homeActivity';
import { playerHands } from '../../playerHands';
import type { HomeKit } from '../HomeFurniture';
import { deliveryClock } from '../delivery/deliveryClock';
import { ActivityStage } from './ActivityStage';
import { activityPerformer } from './activityPerformer';

type Props = HomeKit & { detail: DetailLevel };

/** The character using the furniture of the home (TASK-087), if they are. */
export function HomeActivityScene(props: Props) {
  const activity = useWorldStore((state) => state.activity);
  return activity ? <Work key={activity.id} activity={activity} {...props} /> : null;
}

/** After the last movement, so that the room has seen it end too. */
const GRACE_SECONDS = 0.25;

function Work({ activity, library, palette, detail }: Props & { activity: HomeActivity }) {
  const holder = useRef<THREE.Group>(null);
  const stage = useRef<ActivityStage | null>(null);
  const isTold = useRef(false);
  // Made once: the furniture cannot change meanwhile, and the work goes on from where it began. Before the
  // frame is drawn, because the furniture that is used has just gone from the rest.
  useLayoutEffect(() => {
    const { position, rotation } = localPlayerRuntime;
    const made = new ActivityStage({
      request: activity.request,
      pieces: activity.pieces,
      items: useGameStore.getState().home!.items,
      dirtyPlates: useWorldStore.getState().kitchen?.plates.length ?? 0,
      kit: { library, palette },
      detail,
      from: { ...position },
      heading: rotation,
      fromSeconds: activity.fromSeconds,
    });
    made.update(activity.fromSeconds);
    holder.current?.add(made.group);
    stage.current = made;
    return () => {
      stage.current = null;
      made.dispose();
      activityPerformer.performance = null;
      playerHands.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each activity is another component
  }, [library, palette, detail]);

  useFrame(() => {
    const { current } = stage;
    if (!current) return;
    const { startedAt, fromSeconds, closingAt, request } = activity;
    const now = Date.now();
    const closing = closingAt === null ? null : current.close((now - closingAt) / 1000);
    const seconds = deliveryClock.frozenAt ?? fromSeconds + (now - startedAt) / 1000;
    const performance = closing?.performance ?? current.update(Math.min(seconds, current.seconds));
    activityPerformer.performance = performance;
    playerHands.current = performance.work;
    if (closing) {
      if (closing.isDone) activityDone(activity);
      return;
    }
    const endsAt = current.seconds + (request.kind === 'cook' ? GRACE_SECONDS : 0);
    if (isTold.current || seconds < endsAt) return;
    isTold.current = true;
    if (request.kind === 'dress') wardrobeIsOpen();
    else activityDone(activity);
  });

  return <group ref={holder} />;
}
