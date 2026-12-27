import { getFurniture } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { remoteRuntime } from '../../../../net/runtime';
import { useWorldStore } from '../../../../state/useWorldStore';
import { localPlayerRuntime } from '../../../systems/localPlayer';
import { playerHands } from '../../playerHands';
import { deliveryClock } from '../delivery/deliveryClock';
import type { AssemblyStage } from './AssemblyStage';
import type { AssemblyStages } from './AssemblyStages';
import { clearPerformer, performer } from './performer';
import { playerPerformance, playerSecondsOf } from './playerPace';

interface Work {
  readonly stage: AssemblyStage;
  readonly steps: number;
  readonly done: number;
  readonly startedAt: number;
  readonly isMine: boolean;
}

/** The player at work on a box, in this window or in another one (TASK-084). It draws nothing itself. */
export function PlayerAssembly({
  stages,
  items,
}: {
  stages: AssemblyStages;
  items: readonly HomeItem[];
}) {
  const assembling = useWorldStore((state) => state.assembling);
  const work = useRef<Work | null>(null);

  useEffect(() => {
    const item = items.find((entry) => entry.id === assembling?.itemId);
    const stage = item && stages.borrow(item);
    if (!assembling || !stage) return undefined;
    const { playerId, isMine, done, startedAt } = assembling;
    const body = isMine ? localPlayerRuntime : remoteRuntime.get(playerId);
    const from = { ...(body?.position ?? stage.stand) };
    stage.begin(done, { from, secondsOf: playerSecondsOf, takesCardboard: false });
    const steps = getFurniture(item.sku)!.assembly!.steps;
    work.current = { stage, steps, done, startedAt, isMine };
    performer.playerId = playerId;
    performer.isMine = isMine;
    performer.from = from;
    return () => {
      work.current = null;
      clearPerformer();
      if (isMine) playerHands.current = null;
      stages.giveBack(item.id);
    };
    // The pieces change while others are put together; this work goes on with the one it began.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [assembling, stages]);

  useFrame(() => {
    const { current } = work;
    if (!current) return;
    const { stage, steps, done, startedAt, isMine } = current;
    const elapsed = deliveryClock.frozenAt ?? (Date.now() - startedAt) / 1000;
    const performance = playerPerformance(stage, done, steps, elapsed);
    performer.performance = performance;
    performer.hands.current = performance?.work ?? null;
    if (isMine) playerHands.current = performance?.work ?? null;
  });

  return null;
}
