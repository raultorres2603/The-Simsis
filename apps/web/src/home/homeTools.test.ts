import {
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  WORK_PRICES,
  buildWall,
  edgeAt,
  finishCost,
  getFinish,
  homePlan,
} from '@the-simsis/game-config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/client', () => ({ getSupabaseClient: () => null, isAuthConfigured: () => false }));

const { editorTicket, getHomeEditor, openHomeEditor, stepHistory } = await import('./homeEditor');
const {
  abandonTool,
  applyToolHere,
  cancelTool,
  changeFinish,
  nudgeTool,
  pointTool,
  pressTool,
  releaseTool,
  selectTool,
  setEditorMode,
  wallBetween,
} = await import('./homeTools');
const { homeBrush } = await import('./homeBrush');
const { useAuthStore } = await import('../auth/useAuthStore');
const { useGameStore } = await import('../state/useGameStore');
const { useRoomStore } = await import('../state/useRoomStore');
const { useWorldStore } = await import('../state/useWorldStore');

const editor = () => getHomeEditor()!;
/** What a mouse does: point, press, drag and let go. */
function drag(from: { x: number; z: number }, to = from): void {
  pointTool({ point: from });
  pressTool({ point: from });
  pointTool({ point: to });
  releaseTool();
}
const LIVING = { x: 2, z: 1.5 };
const BATHROOM = { x: -4, z: -2 };
const paint = (code: string, scope: 'room' | 'part' = 'room') =>
  selectTool({ kind: 'finish', finish: getFinish('wall', code)!, scope });

beforeEach(() => {
  useAuthStore.setState({ status: 'signed-in' });
  useWorldStore.setState({ mapId: 'house', busy: false, homeEditor: null });
  useRoomStore.setState({ status: 'online' });
  useGameStore.setState({
    coins: 1_000_000,
    home: {
      building: 1,
      unit: 1,
      squareMetres: 65,
      rentCoins: 89_000,
      residents: [],
      layoutRevision: 1,
      delivery: null,
      items: STARTER_HOME_ITEMS,
      structure: STARTER_STRUCTURE,
    },
  });
  openHomeEditor();
  setEditorMode('works');
});

describe('walls', () => {
  it('go along the longer side of the drag, on a line that can have one', () => {
    expect(wallBetween({ x: 0, z: 0 }, { x: 2, z: 0.3 })).toEqual({
      axis: 'x',
      line: 13,
      from: 20,
      to: 28,
    });
    expect(wallBetween({ x: 0, z: 1 }, { x: 0.3, z: -1 })).toMatchObject({ axis: 'z', line: 20 });
    expect(wallBetween({ x: 0, z: -9 }, { x: 2, z: -9 })).toMatchObject({ line: 1 });
    expect(wallBetween({ x: 0, z: 0 }, { x: 0.1, z: 0.1 })).toBeNull();
  });

  it('are built by dragging, with the price on the way', () => {
    selectTool({ kind: 'build' });
    pointTool({ point: { x: 3, z: 0 } });
    expect(editor().preview).toBeNull();
    pressTool({ point: { x: 3, z: 0 } });
    pointTool({ point: { x: 3, z: 1 } });
    expect(editor().preview).toMatchObject({
      amount: 1,
      coins: 4 * WORK_PRICES.build,
      issue: null,
    });
    expect(editor().structure).toBe(STARTER_STRUCTURE);
    releaseTool();
    expect(edgeAt(editor().structure, 'z', 32, 14)).toBe('w');
    expect(editorTicket(editor()).total).toBe(4 * WORK_PRICES.build);
    stepHistory(-1);
    expect(editor().structure).toBe(STARTER_STRUCTURE);
  });

  it('are built with two clicks too, and Escape forgets the first one', () => {
    selectTool({ kind: 'build' });
    drag({ x: 3, z: 0 });
    expect(homeBrush.anchor).not.toBeNull();
    cancelTool();
    expect(homeBrush.anchor).toBeNull();
    expect(editor().tool).not.toBeNull();
    drag({ x: 3, z: 0 });
    drag({ x: 3, z: 1 });
    expect(edgeAt(editor().structure, 'z', 32, 15)).toBe('w');
    cancelTool();
    expect(editor().tool).toBeNull();
  });

  it('say why they cannot be there, and change nothing', () => {
    selectTool({ kind: 'build' });
    pressTool({ point: { x: -5, z: 0.75 } });
    pointTool({ point: { x: -3, z: 0.75 } });
    expect(editor().preview).toMatchObject({ issue: 'window', structure: null, coins: 0 });
    releaseTool();
    expect(editor().structure).toBe(STARTER_STRUCTURE);
  });

  it('may close a room until its door is opened, but not to be saved', () => {
    selectTool({ kind: 'build' });
    drag({ x: 2, z: -1 }, { x: 2, z: 3.25 });
    drag({ x: 2, z: -1 }, { x: 5, z: -1 });
    expect(editor().structureIssue).toBe('closed-room');
    selectTool({ kind: 'door' });
    drag({ x: 2.1, z: 1.5 });
    expect(editor().structureIssue).toBeNull();
    expect(homePlan(editor().structure).doorways).toHaveLength(3);
  });
});

describe('demolition', () => {
  it('takes a whole wall with a click, and a stretch by dragging', () => {
    selectTool({ kind: 'demolish' });
    pointTool({ point: { x: -1.4, z: 1.5 } });
    expect(editor().preview).toMatchObject({
      span: { axis: 'z', line: 14, from: 13, to: 26 },
      // The door beside it goes too: nothing would hold it.
      coins: 17 * WORK_PRICES.demolish,
    });
    drag({ x: -1.4, z: 1.1 }, { x: -1.4, z: 1.9 });
    expect(editor().structure.wallsZ.slice(13 * 26 + 13, 14 * 26)).toBe('wwww....wwwww');
  });

  it('leaves the bearing wall alone', () => {
    selectTool({ kind: 'demolish' });
    pointTool({ point: { x: -2.75, z: -2.8 } });
    expect(editor().preview).toMatchObject({ issue: 'bearing', structure: null });
    pointTool({ point: { x: 3, z: 2 } });
    expect(editor().preview).toMatchObject({ issue: 'no-wall', span: null });
  });

  it('clears the door to the terrace one wall at a time in a home from before (TASK-086)', () => {
    const one = buildWall(STARTER_STRUCTURE, { axis: 'x', line: 11, from: 0, to: 3 })!;
    const structure = buildWall(one, { axis: 'z', line: 3, from: 11, to: 13 })!;
    const { home } = useGameStore.getState();
    useGameStore.setState({ home: { ...home!, structure } });
    useWorldStore.setState({ homeEditor: null });
    openHomeEditor();
    setEditorMode('works');
    expect(editor().structureIssue).toBe('terrace');

    selectTool({ kind: 'demolish' });
    pointTool({ point: { x: -2.75, z: -2.8 } });
    expect(editor().preview).toMatchObject({ issue: 'bearing', structure: null });
    drag({ x: -4.6, z: -0.5 });
    expect(edgeAt(editor().structure, 'x', 11, 0)).toBe('.');
    // The other one is still there, so it cannot be saved yet.
    expect(editor().structureIssue).toBe('terrace');
    drag({ x: -4.25, z: -0.25 });
    expect(edgeAt(editor().structure, 'z', 3, 11)).toBe('.');
    expect(editor().structureIssue).toBeNull();
  });
});

describe('finishes', () => {
  it('cover a whole room, or only the wall that is pointed at', () => {
    paint('u');
    pointTool({ point: BATHROOM });
    expect(editor().preview).toMatchObject({
      room: 'bathroom',
      amount: 36 * 0.675,
      coins: finishCost(getFinish('wall', 'u')!, 36),
    });
    changeFinish({ scope: 'part' });
    pointTool({ point: { x: -4, z: -3.1 } });
    expect(editor().preview!.amount).toBeCloseTo(9 * 0.675);
    releaseTool();
    const { facesX, facesZ } = editor().structure;
    expect([...facesX].filter((code) => code === 'u')).toHaveLength(9);
    expect(facesZ).toBe(STARTER_STRUCTURE.facesZ);
    // The same again changes nothing.
    pointTool({ point: { x: -4, z: -3.1 } });
    expect(editor().preview).toMatchObject({ issue: 'nothing', coins: 0 });
  });

  it('cover a rectangle of floor, never past the walls of its room', () => {
    selectTool({ kind: 'finish', finish: getFinish('floor', 'm')!, scope: 'part' });
    drag({ x: -3.9, z: -3.1 }, { x: 1, z: 1 });
    const { floor } = editor().structure;
    // From the fifth column of the bathroom to its last one, and to its last row.
    expect([...floor].filter((code) => code === 'm')).toHaveLength(5 * 9);
  });

  it('try another colour without leaving the place', () => {
    paint('a');
    pointTool({ point: LIVING });
    const white = editor().preview!.structure!;
    changeFinish({ finish: getFinish('wall', 'j')! });
    expect(editor().preview!.structure!.facesX).toBe(white.facesX.replaceAll('a', 'j'));
    expect(editor().structure).toBe(STARTER_STRUCTURE);
  });
});

describe('giving up halfway', () => {
  const start = (point: { x: number; z: number }, to: { x: number; z: number }) => {
    pointTool({ point });
    pressTool({ point });
    pointTool({ point: to });
  };
  const floorPart = () =>
    selectTool({ kind: 'finish', finish: getFinish('floor', 'm')!, scope: 'part' });

  it('applies nothing when Escape comes before letting go', () => {
    selectTool({ kind: 'demolish' });
    start({ x: -1.4, z: 1.1 }, { x: -1.4, z: 1.9 });
    cancelTool();
    releaseTool();
    expect(editor().structure).toBe(STARTER_STRUCTURE);
    floorPart();
    start({ x: 1, z: 1 }, { x: 2, z: 2 });
    cancelTool();
    releaseTool();
    expect(editor().structure).toBe(STARTER_STRUCTURE);
    // The next press works as usual.
    drag({ x: 1.1, z: 1.1 });
    expect([...editor().structure.floor].filter((code) => code === 'm')).toHaveLength(1);
  });

  it('forgets where it started when the browser takes the pointer away', () => {
    floorPart();
    start({ x: -1, z: -1 }, { x: 0, z: 0 });
    abandonTool();
    drag({ x: 3.1, z: 2.6 });
    expect([...editor().structure.floor].filter((code) => code === 'm')).toHaveLength(1);
  });

  it('undoes the start of a wall before anything else', () => {
    selectTool({ kind: 'build' });
    drag({ x: 3, z: 0 }, { x: 3, z: 1 });
    const { structure } = editor();
    drag({ x: 2, z: 0 });
    stepHistory(-1);
    expect(homeBrush.anchor).toBeNull();
    expect(editor().structure).toBe(structure);
    stepHistory(-1);
    expect(editor().structure).toBe(STARTER_STRUCTURE);
  });
});

describe('the keyboard', () => {
  it('moves the tool by cells and builds with two Enters', () => {
    selectTool({ kind: 'build' });
    nudgeTool(1, 0);
    expect(homeBrush).toMatchObject({ keyboard: true, target: { point: { x: 0, z: 0 } } });
    for (let step = 0; step < 8; step += 1) nudgeTool(1, 0);
    applyToolHere();
    for (let step = 0; step < 4; step += 1) nudgeTool(0, 1);
    expect(editor().preview).toMatchObject({ amount: 1 });
    applyToolHere();
    expect(edgeAt(editor().structure, 'z', 28, 13)).toBe('w');
  });

  it('covers the room it is in with one', () => {
    paint('u');
    nudgeTool(0, 0);
    applyToolHere();
    expect(editor().structure.facesX).toContain('u');
    expect(editor().structure.facesX).toContain('Y');
  });
});
