import {
  deliveryPlan,
  isBoxed,
  translate,
  type DeliveryPlan,
  type MessageKey,
} from '@the-simsis/game-config';
import type { HomeDelivery } from '@the-simsis/game-types';
import { useGameStore } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';
import type { HomeState } from './homeApi';

/**
 * What is on order for the home and who is bringing it (TASK-082). The room says when each thing
 * happens; here a timer tells the interface and the scene when it does. The workers themselves are
 * moved by `game/scene/home/delivery/` from the same plan.
 */

/** A visit of the workers, in milliseconds of the clock of this browser. */
export interface DeliveryTimes {
  readonly arrivesAt: number;
  readonly startedAt: number | null;
  readonly items: readonly { readonly id: string; readonly readyAt: number | null }[];
}

/** Where the visit is now. */
export interface DeliveryView {
  /** On the road, at the door until the player opens, or at work inside. */
  readonly stage: 'coming' | 'waiting' | 'working';
  /** Pieces that are not installed yet: nobody can use them. */
  readonly missing: ReadonlySet<string>;
  readonly total: number;
}

/** The door closes behind the last worker. */
const DOOR_CLOSES_SECONDS = 1;

export function onThisClock(
  delivery: HomeDelivery | null,
  now: number = Date.now(),
): DeliveryTimes | null {
  if (!delivery) return null;
  const { arrivesInMs, elapsedMs, items } = delivery;
  return {
    arrivesAt: now + arrivesInMs,
    startedAt: elapsedMs === null ? null : now - elapsedMs,
    items: items.map(({ id, readyInMs }) => ({
      id,
      readyAt: readyInMs === null ? null : now + readyInMs,
    })),
  };
}

let planned: { structure: HomeState['structure']; key: string; plan: DeliveryPlan } | null = null;

/**
 * Who brings what to the home on screen, or null without a visit. It is the plan of when the door opened:
 * nothing can be moved meanwhile, and a box the player finishes must not send the workers elsewhere.
 */
export function getDeliveryPlan(): DeliveryPlan | null {
  const { home } = useGameStore.getState();
  if (!home?.delivery) return null;
  const ids = home.delivery.items.map((item) => item.id);
  const key = [home.layoutRevision, ...ids].join();
  if (planned?.key !== key || planned.structure !== home.structure) {
    planned = { structure: home.structure, key, plan: deliveryPlan(home, ids) };
  }
  return planned.plan;
}

function endOf(times: DeliveryTimes): number {
  const seconds = (getDeliveryPlan()?.endsAt ?? 0) + DOOR_CLOSES_SECONDS;
  return times.startedAt === null ? Infinity : times.startedAt + seconds * 1000;
}

/** The moment of a visit, and when it changes next. */
function viewDelivery(
  times: DeliveryTimes,
  endsAt: number,
  now: number,
): { view: DeliveryView | null; next: number } {
  const { arrivesAt, startedAt, items } = times;
  const pending = items.filter(({ readyAt }) => readyAt === null || readyAt > now);
  const missing = new Set(pending.map((item) => item.id));
  const view = (stage: DeliveryView['stage']): DeliveryView => ({
    stage,
    missing,
    total: items.length,
  });
  if (startedAt === null) {
    return now < arrivesAt
      ? { view: view('coming'), next: arrivesAt }
      : { view: view('waiting'), next: Infinity };
  }
  if (missing.size === 0 && now >= endsAt) return { view: null, next: Infinity };
  const ready = pending.map((item) => item.readyAt!);
  return { view: view('working'), next: Math.min(endsAt, ...ready) };
}

function toast(key: MessageKey): void {
  const { locale, showToast } = useGameStore.getState();
  showToast(translate(locale, key));
}

let timer: ReturnType<typeof setTimeout> | null = null;

/** Brings the world store up to date, and comes back when the next thing happens. */
function update(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const times = useGameStore.getState().home?.delivery ?? null;
  const before = useWorldStore.getState().delivery;
  const now = Date.now();
  const { view, next } = times
    ? viewDelivery(times, endOf(times), now)
    : { view: null, next: Infinity };
  if (view || before) useWorldStore.getState().setDelivery(view);
  if (before?.stage === 'coming' && view?.stage === 'waiting') toast('delivery.arrived');
  if (before && before.missing.size > 0 && view?.missing.size === 0) {
    const hasBoxes = useGameStore.getState().home?.items.some((item) => item.at && isBoxed(item));
    toast(hasBoxes ? 'delivery.doneWithBoxes' : 'delivery.done');
  }
  if (Number.isFinite(next)) timer = setTimeout(update, Math.max(0, next - now) + 5);
}

useGameStore.subscribe((state, previous) => {
  if (state.home?.delivery !== previous.home?.delivery || !state.home !== !previous.home) update();
});

/** The room says where the visit is: the player, or another window, has just opened the door. */
export function setHomeDelivery(delivery: HomeDelivery | null): void {
  const { home, setHome } = useGameStore.getState();
  if (home) setHome({ ...home, delivery: onThisClock(delivery) });
}
