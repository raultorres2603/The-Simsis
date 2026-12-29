import {
  FURNITURE,
  PLAYER_STEP_SECONDS,
  STARTER_HOME,
  WORKER_STEP_SECONDS,
  assemblySteps,
  buildHouse,
  cellsToWorld,
  createWorldNavGrid,
  footprint,
  getFurniture,
  isOutside,
  pieceCentre,
  solidWalls,
  wayToPiece,
  type FurnitureDefinition,
} from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import type { HomeKit } from '../HomeFurniture';
import { AssemblyStage, type Performance } from './AssemblyStage';
import { playerPerformance, playerSecondsOf, workerSecondsOf } from './playerPace';

const material = new THREE.MeshBasicMaterial();
afterAll(() => material.dispose());
const kit = { palette: { get: () => material } } as unknown as HomeKit;
const IN_PARTS = FURNITURE.filter((piece) => assemblySteps(piece) > 0);

/** A piece in the flat of the landlord, by default in the living room without the big furniture there. */
function stageOf(piece: FurnitureDefinition, at = { x: 25, z: 14, rotation: 0 }) {
  const item: HomeItem = {
    id: 'new',
    sku: piece.sku,
    at,
    paidCoins: 1,
  };
  const gone = new Set(['house-sofa', 'house-coffee-table']);
  const items = [...STARTER_HOME.items.filter((entry) => !gone.has(entry.id)), item];
  const home = { ...STARTER_HOME, items };
  const { geometry } = buildHouse(home).world;
  const stand = wayToPiece(home, item.id, { x: 3.5, z: -1.75 })!.goal;
  const centre = pieceCentre(piece, item.at!);
  const stage = new AssemblyStage({
    piece,
    centre,
    place: cellsToWorld(footprint(piece, item.at!)),
    stand,
    kit,
    cardboard: material,
    detail: 'low',
    grid: createWorldNavGrid(geometry),
    floor: {
      bounds: geometry.bounds,
      taken: geometry.colliders,
      walls: solidWalls(home.structure),
    },
  });
  return { stage, stand, centre };
}

interface MovingPart {
  readonly index: number;
  readonly object: THREE.Object3D;
  readonly part: { readonly centre: THREE.Vector3 };
}
const insideOf = (stage: AssemblyStage) =>
  stage as unknown as { body: THREE.Group; parts: (MovingPart | null)[] };
const partsOf = (stage: AssemblyStage) => insideOf(stage).parts.filter((part) => part !== null);

const steps = (sku: string) => assemblySteps(getFurniture(sku)!);

/** What can be seen of the stage, in the world. */
function seen(stage: AssemblyStage): THREE.Box3 {
  const box = new THREE.Box3();
  stage.group.updateMatrixWorld(true);
  stage.group.traverseVisible((object) => {
    if (object instanceof THREE.Mesh && !(object instanceof THREE.InstancedMesh)) {
      box.expandByObject(object);
    }
  });
  return box;
}

describe('putting furniture together', () => {
  // One case for each piece: together they take about as long as a test may on the machines of CI.
  it.each(IN_PARTS.map((piece) => [piece.sku, piece] as const))(
    'never lets the body, or anything it moves, jump or go through the floor: %s',
    (_sku, piece) => {
      const { stage, stand } = stageOf(piece);
      stage.begin(0, { from: stand, secondsOf: playerSecondsOf, takesCardboard: false });
      const total = assemblySteps(piece);
      let before: Performance | null = null;
      const places = new Map<THREE.Object3D, THREE.Vector3>();
      for (let time = 0; time < total * PLAYER_STEP_SECONDS; time += 0.1) {
        const now = playerPerformance(stage, 0, total, time)!;
        const where = `${piece.sku} at ${time.toFixed(1)}`;
        if (before) {
          const { x, z } = before.position;
          // In a tenth of a second, at the fastest of a way that is begun and ended slowly.
          expect(Math.hypot(now.position.x - x, now.position.z - z), where).toBeLessThan(0.4);
        }
        before = now;
        expect(seen(stage).min.y, where).toBeGreaterThan(-0.03);
        for (const hand of [now.work?.left, now.work?.right]) {
          if (!hand) continue;
          expect(hand.wrist.toArray().every(Number.isFinite), where).toBe(true);
          expect(hand.wrist.length(), where).toBeLessThan(2.6);
        }
        for (const { object, index } of partsOf(stage)) {
          const place = object.getWorldPosition(new THREE.Vector3());
          const last = places.get(object);
          // A wide part goes round fast with a body that turns; what must not happen is a jump. In the
          // first step the box is opened too, and all of it goes faster.
          const most = time < PLAYER_STEP_SECONDS + 0.1 ? 0.95 : 0.8;
          if (last) expect(place.distanceTo(last), `${where}, part ${index}`).toBeLessThan(most);
          places.set(object, place);
        }
      }
      expect(playerPerformance(stage, 0, total, total * PLAYER_STEP_SECONDS)).toBeNull();
      stage.dispose();
    },
  );

  it('ends where it began, with the piece exactly as the home draws it', () => {
    for (const piece of IN_PARTS) {
      const { stage, stand, centre } = stageOf(piece);
      stage.begin(0, { from: stand, secondsOf: workerSecondsOf, takesCardboard: true });
      const last = assemblySteps(piece) - 1;
      const { position } = stage.build(last, WORKER_STEP_SECONDS);
      expect(Math.hypot(position.x - stand.x, position.z - stand.z), piece.sku).toBeLessThan(0.02);
      stage.rest(last + 1);
      const { body } = insideOf(stage);
      expect(body.position.distanceTo(new THREE.Vector3(centre.x, 0, centre.z))).toBeLessThan(1e-6);
      expect(body.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-6);
      for (const part of partsOf(stage)) {
        expect(part.object.parent, piece.sku).toBe(body);
        expect(part.object.position.distanceTo(part.part.centre), piece.sku).toBeLessThan(1e-6);
      }
      stage.dispose();
    }
  });

  it('shows the same steps done to whoever comes later, and goes on from there', () => {
    const piece = getFurniture('wardrobe')!;
    const { stage, stand } = stageOf(piece);
    stage.rest(5);
    const built = () => insideOf(stage).body.children.length;
    const resting = built();
    stage.begin(5, { from: stand, secondsOf: playerSecondsOf, takesCardboard: false });
    const { position } = playerPerformance(stage, 5, steps('wardrobe'), 0)!;
    expect(position.x).toBeCloseTo(stand.x);
    expect(position.z).toBeCloseTo(stand.z);
    expect(built()).toBe(resting);
    stage.dispose();
  });

  it('is closed, with nothing on the floor, until somebody opens it', () => {
    const { stage } = stageOf(getFurniture('bookshelf')!);
    stage.closed();
    const [across, up, deep] = getFurniture('bookshelf')!.assembly!.box;
    const size = seen(stage).getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(across);
    expect(size.y).toBeCloseTo(up, 1);
    expect(size.z).toBeCloseTo(deep);
    stage.dispose();
  });

  it('stays on the terrace with a piece of the terrace (TASK-086)', () => {
    for (const sku of ['dining-chair', 'coffee-table', 'sofa-grey']) {
      const { stage, stand } = stageOf(getFurniture(sku)!, { x: -8, z: 14, rotation: 1 });
      expect(isOutside(stand), sku).toBe(true);
      const total = steps(sku);
      stage.begin(0, { from: stand, secondsOf: playerSecondsOf, takesCardboard: false });
      for (let time = 0; time < total * PLAYER_STEP_SECONDS; time += 0.5) {
        const { position } = playerPerformance(stage, 0, total, time)!;
        expect(isOutside(position), `${sku} at ${time}`).toBe(true);
      }
      // The long parts of a sofa do not fit on the floor that is left beside it.
      if (sku !== 'sofa-grey') {
        for (const { maxX } of stage.rects) expect(maxX, sku).toBeLessThanOrEqual(-5);
      }
      stage.dispose();
    }
  });

  it('puts every part on free floor when there is room', () => {
    const { stage } = stageOf(getFurniture('dresser')!);
    const { geometry } = buildHouse(STARTER_HOME).world;
    for (const { minX, maxX, minZ, maxZ } of stage.rects) {
      expect(minX).toBeGreaterThanOrEqual(geometry.bounds.minX);
      expect(maxX).toBeLessThanOrEqual(geometry.bounds.maxX);
      expect(minZ).toBeGreaterThanOrEqual(geometry.bounds.minZ);
      expect(maxZ).toBeLessThanOrEqual(geometry.bounds.maxZ);
    }
    stage.dispose();
  });
});
