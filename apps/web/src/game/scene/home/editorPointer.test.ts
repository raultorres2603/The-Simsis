import {
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  getFurniture,
  pieceCentre,
} from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));

const { getHomeEditor, openHomeEditor } = await import('../../../home/homeEditor');
const { useAuthStore } = await import('../../../auth/useAuthStore');
const { useGameStore } = await import('../../../state/useGameStore');
const { useRoomStore } = await import('../../../state/useRoomStore');
const { useWorldStore } = await import('../../../state/useWorldStore');
const { attachEditorPointer } = await import('./editorPointer');

/** A piece on the floor with nothing over it. */
const CHAIR: HomeItem = {
  id: 'my-chair',
  sku: 'dining-chair',
  at: { x: 30, z: 14, rotation: 0 },
  paidCoins: 4_995,
};
const SIZE = 800;

const editorState = () => getHomeEditor()!;

class FakeCanvas extends EventTarget {
  setPointerCapture = vi.fn();
  getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE });
}

let canvas: FakeCanvas;
let camera: THREE.OrthographicCamera;
let detach: () => void;

const send = (type: string, pointerId: number, x: number, y: number) =>
  canvas.dispatchEvent(
    Object.assign(new Event(type), {
      pointerId,
      clientX: x,
      clientY: y,
      button: 0,
      pointerType: 'touch',
      isPrimary: pointerId === 1,
    }),
  );

/** The pixel over the seat of the chair. */
function chairOnScreen(): { x: number; y: number } {
  const { x, z } = pieceCentre(getFurniture(CHAIR.sku)!, CHAIR.at!);
  const seen = new THREE.Vector3(x, 0.2, z).project(camera);
  return { x: ((seen.x + 1) / 2) * SIZE, y: ((1 - seen.y) / 2) * SIZE };
}

beforeEach(() => {
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false }) });
  useAuthStore.setState({ status: 'signed-in' });
  useRoomStore.setState({ status: 'online' });
  useWorldStore.setState({ mapId: 'house', busy: false, homeEditor: null });
  useGameStore.setState({
    home: {
      building: 1,
      unit: 1,
      squareMetres: 65,
      rentCoins: 89_000,
      residents: [],
      layoutRevision: 7,
      delivery: null,
      items: [...STARTER_HOME_ITEMS, CHAIR],
      structure: STARTER_STRUCTURE,
    },
  });
  openHomeEditor();
  camera = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 200);
  camera.position.set(23, 27, 23);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  canvas = new FakeCanvas();
  detach = attachEditorPointer(canvas as unknown as HTMLElement, camera);
});
afterEach(() => {
  detach();
  vi.unstubAllGlobals();
});

it('lifts a piece with one finger and puts it back when a second one comes to zoom', () => {
  const before = editorState().draft;
  const { x, y } = chairOnScreen();
  send('pointerdown', 1, x, y);
  send('pointermove', 1, x + 30, y);
  expect(editorState().carry?.id).toBe(CHAIR.id);

  send('pointerdown', 2, x + 200, y);
  expect(editorState().carry).toBeNull();
  send('pointermove', 1, x - 60, y);
  send('pointerup', 1, x - 60, y);
  send('pointerup', 2, x + 200, y);
  expect(editorState()).toMatchObject({ draft: before, past: [], carry: null });
});
