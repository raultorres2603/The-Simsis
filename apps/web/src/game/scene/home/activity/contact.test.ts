import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createArmRig } from '../../armRig';
import { dropArms, loadRig } from '../../rig.testutil';
import { createWorkLayer } from '../../workLayer';
import { REQUESTS, stageFor } from './stage.testutil';

/** What is seen, and not only what is asked for: the bones of a shipped body follow every act (TASK-090). */

type Stage = ReturnType<typeof stageFor>;

/** Frames a second of the game. */
const RATE = 30;
/** Metres in a frame from which something is being moved, and not turned or settled. */
const MOVED = 0.004;
/** Metres from a palm to the middle of what it moves: half of the widest dish, and a little more. */
const HELD = 0.26;
/** Metres a second. A hand that throws a ball does twice as much. */
const FASTEST_HAND = 6;
/** Metres from the middle of the head to that of a dish. */
const FROM_HEAD = 0.27;

function person(file: string) {
  const outer = loadRig(file);
  const scene = outer.children[0]!;
  const anchor = new THREE.Group();
  anchor.add(outer);
  const rig = createArmRig(scene)!;
  const layer = createWorkLayer(scene, rig);
  dropArms(scene);
  const at = (name: string) =>
    scene.getObjectByName(`mixamorig${name}`)!.getWorldPosition(new THREE.Vector3());
  return {
    follow({ position, heading, work }: ReturnType<Stage['update']>) {
      layer.restore();
      rig.restore();
      anchor.position.set(position.x, 0, position.z);
      anchor.rotation.y = heading;
      outer.position.y = -layer.advance(work, 1 / RATE);
      layer.apply(anchor);
      anchor.updateMatrixWorld(true);
    },
    head: () => at('Head').add(new THREE.Vector3(0, 0.08, 0)),
    palms: () =>
      (['Left', 'Right'] as const).map((side) =>
        at(`${side}Hand`).lerp(at(`${side}HandMiddle1`), 0.8),
      ),
  };
}

/** Everything a hand can move, by its name. A plate in the dishwasher goes in with the rack. */
function handled(stage: Stage, act: string): Map<string, THREE.Object3D> {
  const { dish, pan, plate, portion, ingredients, board, knife, parcel, spatula, spoon, sponge } =
    stage.props;
  const things = { board, knife, parcel, spatula, spoon, sponge };
  const all = new Map(
    Object.entries(things).flatMap(([name, thing]) => (thing ? [[name, thing]] : [])),
  );
  for (const [name, thing] of Object.entries({ dish, pan, portion })) {
    if (thing) all.set(name, thing.object);
  }
  if (plate && act !== 'load-plate') all.set('plate', plate.object);
  ingredients.forEach(({ object }, index) => all.set(`food ${index}`, object));
  return all;
}

describe.each(['male.glb', 'female.glb'])('hands and what they move (%s)', (file) => {
  it.each(REQUESTS)('%s', (_name, request) => {
    const stage = stageFor(request);
    const body = person(file);
    const places = new Map<string, THREE.Vector3>();
    let before: THREE.Vector3[] | null = null;
    for (let frame = 0; frame <= stage.seconds * RATE; frame += 1) {
      const seconds = frame / RATE;
      body.follow(stage.update(seconds));
      const act = stage.actAt(seconds);
      const palms = body.palms();
      const head = body.head();
      for (const [name, thing] of handled(stage, act)) {
        const where = `${name} at ${seconds.toFixed(2)}, ${act}`;
        const last = places.get(name);
        if (!thing.visible) {
          places.delete(name);
          continue;
        }
        const now = thing.position.clone();
        places.set(name, now);
        if (name === 'dish' || name === 'pan' || name === 'plate')
          expect(now.distanceTo(head), `the face is over the ${where}`).toBeGreaterThan(FROM_HEAD);
        if (!last || now.distanceTo(last) < MOVED) continue;
        const gap = Math.min(...palms.map((palm) => palm.distanceTo(now)));
        expect(gap, `nobody holds the ${where}`).toBeLessThan(HELD);
      }
      palms.forEach((palm, side) => {
        if (!before || frame < 3) return;
        const speed = palm.distanceTo(before[side]!) * RATE;
        expect(speed, `hand ${side} at ${seconds.toFixed(2)}, ${act}`).toBeLessThan(FASTEST_HAND);
      });
      before = palms;
    }
    stage.dispose();
  });
});
