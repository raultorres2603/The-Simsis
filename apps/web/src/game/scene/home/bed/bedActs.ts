import type { BedtimeStepId, UndressStepId } from '@the-simsis/game-config';
import type * as THREE from 'three';
import { CLOTHES_ACTS, SIDES, inHands, outwards, type ClothesScene } from '../activity/clothesActs';
import { FOLDED } from '../activity/clothes';
import { arc, type Workbench } from '../activity/Workbench';
import { ramp } from '../delivery/jobTimeline';

/** What the hands do beside a bed (TASK-098). Undressing is that of the bathroom. */

/** The same act, with the garment of the pyjama. */
const AS_CLOTHES: Partial<Readonly<Record<BedtimeStepId, UndressStepId>>> = {
  'pyjama-top-off': 'top-off',
  'pyjama-top-down': 'top-down',
  'pyjama-bottom-off': 'bottom-off',
  'pyjama-bottom-down': 'bottom-down',
  'pyjama-bottom-on': 'bottom-on',
  'pyjama-top-on': 'top-on',
};

const isUndressing = (id: BedtimeStepId): id is BedtimeStepId & UndressStepId => id in CLOTHES_ACTS;

/** False when the step is not one of clothes. */
export function showClothesAct(
  id: BedtimeStepId,
  own: ClothesScene,
  pyjama: ClothesScene,
): boolean {
  const asClothes = AS_CLOTHES[id];
  if (asClothes) CLOTHES_ACTS[asClothes](pyjama);
  else if (isUndressing(id)) CLOTHES_ACTS[id](own);
  else return false;
  return true;
}

/** Takes the folded pyjama from under the pillow to the bed, or back when `t` goes down. */
export function movePyjama({ bench, props, rest }: ClothesScene, pillow: THREE.Vector3, t: number) {
  if (!rest) return;
  if (t < 0.32) {
    // Under the pillow, that hides it.
    if (t > 0.05) bench.touch('right', pillow, [0, -0.2, 1], 0.4);
    return;
  }
  const held = inHands(bench);
  const at =
    t < 0.6
      ? arc(pillow, held, ramp(t, 0.32, 0.58), 0.04)
      : arc(held, rest.top, ramp(t, 0.62, 0.92), 0.05);
  for (const [garment, up] of [
    [props.top, 0],
    [props.bottom, FOLDED.thick],
  ] as const) {
    garment.show(false);
    bench.put(garment.object, at.clone().setY(at.y + up));
  }
  if (t < 0.95) bench.carry(at.clone().setY(at.y + 0.04), FOLDED.wide / 2);
}

/** Metres between the hands on the edge of a blanket. */
const HANDS_APART = 0.2;

/** Both hands at the edge of the blanket. `edge` gives it for metres to the left of the body. */
export function holdBlanket(bench: Workbench, t: number, edge: (aside: number) => THREE.Vector3) {
  if (t < 0.04 || t > 0.94) return;
  for (const side of SIDES) {
    const out = outwards(side);
    bench.touch(side, edge(out * HANDS_APART), [-0.15 * out, -0.75, 0.6], 0.7);
  }
}
