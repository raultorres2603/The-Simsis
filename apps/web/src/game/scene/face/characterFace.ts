import type * as THREE from 'three';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { expressionOf, isSpeaking, type FaceMoment } from './expressionOf';
import { createFaceController } from './faceController';
import { createFaceRig } from './faceRig';

/** TASK-089: the face of one character, as long as somebody is close enough to see it. */

export interface FaceFrame {
  readonly delta: number;
  readonly moment: FaceMoment;
  readonly mouthful: { readonly bite: number; readonly chewing: boolean };
  readonly calm: boolean;
  readonly detail: DetailLevel;
  /** Metres to the camera. */
  readonly distance: number;
}

export interface CharacterFace {
  update(frame: FaceFrame): void;
}

/** Metres from which a face stops moving on each graphics setting; a blink is a pixel there. */
const FURTHEST: Readonly<Record<DetailLevel, number>> = { low: 5, medium: 9, high: 14, ultra: 20 };
/** A face that is left is given this long to come to rest, in seconds. */
const REST_STEP = 0.6;

/** Call before the first animation frame. Null for a body whose face does not move. */
export function createCharacterFace(scene: THREE.Object3D, seed: string): CharacterFace | null {
  const rig = createFaceRig(scene);
  if (!rig) return null;
  const controller = createFaceController(seed);
  let resting = false;
  return {
    update({ delta, moment, mouthful, calm, detail, distance }) {
      const asleep = expressionOf(moment) === 'asleep';
      const far = distance > FURTHEST[detail];
      if (far && resting) return;
      // Leaving the range in the middle of a blink or a word must not freeze it there.
      resting = far;
      const face = controller.update({
        delta: far ? REST_STEP : delta,
        expression: far && !asleep ? 'neutral' : expressionOf(moment),
        talking: !far && isSpeaking(moment.clip),
        bite: far ? 0 : mouthful.bite,
        chewing: !far && mouthful.chewing,
        calm: calm || far,
      });
      rig.apply(face);
    },
  };
}
