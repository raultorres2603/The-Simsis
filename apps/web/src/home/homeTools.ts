import {
  DOOR_CELLS,
  FINISH_UNIT_AREA,
  HOME_CELL,
  HOME_GRID,
  buildWall,
  cellOf,
  cellUnder,
  coverCells,
  coverFaces,
  demolish,
  edgeAt,
  homePlan,
  openDoor,
  roomUse,
  structureCost,
  structureIssue,
  type FinishDefinition,
  type HomeDesign,
  type HomeRoom,
  type StructureIssue,
  type WallAxis,
  type WallFace,
  type WallSpan,
} from '@the-simsis/game-config';
import type { HomeItem, HomeStructure, Vec2 } from '@the-simsis/game-types';
import {
  forgetBrush,
  homeBrush,
  type BrushTarget,
  type HomeTool,
  type ToolIssue,
  type ToolPreview,
} from './homeBrush';
import { cancelCarry, getHomeEditor, patchHomeEditor, setStructure } from './homeEditor';

/**
 * The works of the home editor (TASK-077): building and pulling down walls, opening doors, and
 * covering walls, floors and ceilings. A tool points somewhere with the mouse, a finger or the arrow
 * keys; `ToolPreview` is what it would do there, and applying it puts that in the draft.
 */

const { originX, originZ, columns, rows } = HOME_GRID;
const AXES: readonly WallAxis[] = ['x', 'z'];

/** A point in cells: along an axis, and across it. */
function inCells({ x, z }: Vec2, axis: WallAxis): { along: number; across: number } {
  const [column, row] = [(x - originX) / HOME_CELL, (z - originZ) / HOME_CELL];
  return axis === 'x' ? { along: column, across: row } : { along: row, across: column };
}

const lengthOf = (axis: WallAxis): number => (axis === 'x' ? columns : rows);
const linesOf = (axis: WallAxis): number => (axis === 'x' ? rows : columns);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function setEditorMode(mode: 'furniture' | 'works'): void {
  if (getHomeEditor()?.carry) cancelCarry();
  forgetBrush();
  patchHomeEditor({ mode, tool: null, preview: null, selectedId: null, lookUp: false });
}

/** Ceilings are covered from below, and walls are moved from above. */
export function setLookUp(lookUp: boolean): void {
  const editor = getHomeEditor();
  if (!editor || editor.lookUp === lookUp) return;
  if (editor.carry) cancelCarry();
  forgetBrush();
  const { tool } = editor;
  const fits = tool?.kind === 'finish' && (tool.finish.surface === 'ceiling') === lookUp;
  patchHomeEditor({ lookUp, preview: null, selectedId: null, tool: fits ? tool : null });
}

export function selectTool(tool: HomeTool | null): void {
  const editor = getHomeEditor();
  if (!editor) return;
  forgetBrush();
  const lookUp = tool ? tool.kind === 'finish' && tool.finish.surface === 'ceiling' : editor.lookUp;
  patchHomeEditor({ tool, preview: null, lookUp });
}

/** Another colour or design, or another scope, without leaving the place it points to. */
export function changeFinish(change: { finish?: FinishDefinition; scope?: 'room' | 'part' }): void {
  const tool = getHomeEditor()?.tool;
  if (tool?.kind !== 'finish') return;
  homeBrush.anchor = null;
  patchHomeEditor({ tool: { ...tool, ...change } });
  refreshPreview();
}

// ---------------------------------------------------------------------------
// What a tool would do
// ---------------------------------------------------------------------------

type Outcome = Pick<ToolPreview, 'structure' | 'issue' | 'span' | 'room' | 'amount' | 'unit'>;

/** The nearest corner of the grid. */
function corner(point: Vec2): { column: number; row: number } {
  const { along, across } = inCells(point, 'x');
  return {
    column: clamp(Math.round(along), 0, columns),
    row: clamp(Math.round(across), 0, rows),
  };
}

/** The straight wall from one corner to another, along the axis it goes further on. */
export function wallBetween(start: Vec2, end: Vec2): WallSpan | null {
  const [a, b] = [corner(start), corner(end)];
  const axis: WallAxis = Math.abs(a.column - b.column) >= Math.abs(a.row - b.row) ? 'x' : 'z';
  const [from, to] = axis === 'x' ? [a.column, b.column] : [a.row, b.row];
  if (from === to) return null;
  const line = clamp(axis === 'x' ? a.row : a.column, 1, linesOf(axis) - 1);
  return { axis, line, from: Math.min(from, to), to: Math.max(from, to) };
}

/** A closed room is not a reason to refuse a wall: its door comes next. */
function refusal(structure: HomeStructure): Exclude<StructureIssue, 'closed-room'> | null {
  const issue = structureIssue(structure);
  return issue === 'closed-room' ? null : issue;
}

function works(
  structure: HomeStructure | null,
  otherwise: ToolIssue,
  span: WallSpan | null,
  unit: 'metres' | 'door' = 'metres',
): Outcome {
  const issue = structure ? refusal(structure) : otherwise;
  return {
    structure: issue ? null : structure,
    issue,
    span,
    room: null,
    amount: unit === 'door' ? 1 : span ? (span.to - span.from) * HOME_CELL : 0,
    unit,
  };
}

/** Cells away from which a wall still attracts the door and demolition tools. */
const WALL_REACH = 4;
/** Places tried for a door around the pointer. */
const DOOR_TRIES = 8;

/** Every place of a whole wall where a door fits, the nearest to a point first. */
function doorPlaces(structure: HomeStructure, point: Vec2): WallSpan[] {
  const places: { span: WallSpan; distance: number }[] = [];
  for (const axis of AXES) {
    const { along, across } = inCells(point, axis);
    for (let line = 1; line < linesOf(axis); line += 1) {
      if (Math.abs(line - across) > WALL_REACH) continue;
      for (let from = 0; from + DOOR_CELLS <= lengthOf(axis); from += 1) {
        const offset = Math.abs(from + DOOR_CELLS / 2 - along);
        if (offset > WALL_REACH) continue;
        let whole = true;
        for (let at = from; whole && at < from + DOOR_CELLS; at += 1) {
          whole = edgeAt(structure, axis, line, at) === 'w';
        }
        if (!whole) continue;
        places.push({
          span: { axis, line, from, to: from + DOOR_CELLS },
          distance: Math.hypot(offset, line - across),
        });
      }
    }
  }
  return places.sort((a, b) => a.distance - b.distance).map(({ span }) => span);
}

function door(structure: HomeStructure, point: Vec2): Outcome {
  let nearest: Outcome | null = null;
  // The nearest place that is right, or why the nearest one is not.
  for (const span of doorPlaces(structure, point).slice(0, DOOR_TRIES)) {
    const next = openDoor(structure, span.axis, span.line, span.from);
    const outcome = works(next, 'no-door', span, 'door');
    if (!outcome.issue) return outcome;
    nearest ??= outcome;
  }
  return nearest ?? works(null, 'no-door', null);
}

/** The nearest edge with a wall or a door. */
function nearestEdge(
  structure: HomeStructure,
  point: Vec2,
  only?: Pick<WallSpan, 'axis' | 'line'>,
): (Pick<WallSpan, 'axis' | 'line'> & { readonly at: number }) | null {
  let best: { axis: WallAxis; line: number; at: number } | null = null;
  let nearest = only ? Infinity : WALL_REACH;
  for (const axis of AXES) {
    if (only && only.axis !== axis) continue;
    const { along, across } = inCells(point, axis);
    for (let line = 1; line < linesOf(axis); line += 1) {
      if (only ? only.line !== line : Math.abs(line - across) > WALL_REACH) continue;
      for (let at = 0; at < lengthOf(axis); at += 1) {
        if (edgeAt(structure, axis, line, at) === '.') continue;
        const distance = Math.hypot(at + 0.5 - along, only ? 0 : line - across);
        if (distance < nearest) {
          nearest = distance;
          best = { axis, line, at };
        }
      }
    }
  }
  return best;
}

/** A whole door, or a wall up to where another one meets it. */
function pieceAround(
  structure: HomeStructure,
  { axis, line, at }: Pick<WallSpan, 'axis' | 'line'> & { readonly at: number },
): WallSpan {
  const edge = (cell: number) => edgeAt(structure, axis, line, cell);
  let [from, to] = [at, at + 1];
  if (edge(at) !== 'w') {
    while (edge(from) === 'd') from -= 1;
    return { axis, line, from, to: from + DOOR_CELLS };
  }
  const meets = (cell: number) => {
    const other = axis === 'x' ? 'z' : 'x';
    return [line - 1, line].some((across) => edgeAt(structure, other, cell, across) !== '.');
  };
  while (from > 0 && edge(from - 1) === 'w' && !meets(from)) from -= 1;
  while (to < lengthOf(axis) && edge(to) === 'w' && !meets(to)) to += 1;
  return { axis, line, from, to };
}

function pullDown(structure: HomeStructure, point: Vec2, anchor: Vec2 | null): Outcome {
  const start = nearestEdge(structure, anchor ?? point);
  if (!start) return works(null, 'no-wall', null);
  let span = pieceAround(structure, start);
  const { along } = inCells(point, start.axis);
  if (anchor && Math.abs(along - inCells(anchor, start.axis).along) >= 1) {
    const end = nearestEdge(structure, point, start)!;
    const [from, to] = [Math.min(start.at, end.at), Math.max(start.at, end.at) + 1];
    span = { axis: start.axis, line: start.line, from, to };
  }
  return works(demolish(structure, span), 'no-wall', span);
}

/** The face of a room nearest to a point inside it. */
function faceNear(structure: HomeStructure, point: Vec2, room: number): WallFace | null {
  let best: WallFace | null = null;
  let nearest = Infinity;
  for (const face of homePlan(structure).faces) {
    if (face.room !== room) continue;
    const { along, across } = inCells(point, face.axis);
    const distance = Math.hypot(
      Math.max(face.from - along, 0, along - face.to),
      face.line - across,
    );
    if (distance < nearest) {
      nearest = distance;
      best = face;
    }
  }
  return best;
}

/** The cells of a room inside the rectangle between two points. */
function cellsBetween({ cells }: HomeRoom, start: Vec2, end: Vec2): number[] {
  const [a, b] = [inCells(start, 'x'), inCells(end, 'x')];
  const [minX, maxX] = [Math.min(a.along, b.along), Math.max(a.along, b.along)].map(Math.floor);
  const [minZ, maxZ] = [Math.min(a.across, b.across), Math.max(a.across, b.across)].map(Math.floor);
  return cells.filter((index) => {
    const { x, z } = cellOf(index);
    return x >= minX! && x <= maxX! && z >= minZ! && z <= maxZ!;
  });
}

function cover(
  structure: HomeStructure,
  { finish, scope }: Extract<HomeTool, { kind: 'finish' }>,
  items: readonly HomeItem[],
  target: BrushTarget,
  anchor: BrushTarget | null,
): Outcome | null {
  const plan = homePlan(structure);
  const from = anchor ?? target;
  const cell = cellUnder(from.point);
  const index = from.face?.room ?? (cell === null ? null : plan.roomOf[cell]!);
  const inRoom = index === null ? null : (plan.rooms[index] ?? null);
  if (!inRoom) return null;
  const { surface, code } = finish;
  let next: HomeStructure;
  let units: number;
  if (surface === 'wall') {
    const face = from.face ?? faceNear(structure, from.point, inRoom.index);
    const faces =
      scope === 'part'
        ? face
          ? [face]
          : []
        : plan.faces.filter((entry) => entry.room === inRoom.index);
    next = coverFaces(structure, faces, code);
    units = faces.reduce((sum, entry) => sum + entry.to - entry.from, 0);
  } else {
    const cells = scope === 'part' ? cellsBetween(inRoom, from.point, target.point) : inRoom.cells;
    next = coverCells(structure, surface, cells, code);
    units = cells.length;
  }
  const same =
    next.floor === structure.floor &&
    next.ceiling === structure.ceiling &&
    next.facesX === structure.facesX &&
    next.facesZ === structure.facesZ;
  return {
    structure: same ? null : next,
    issue: same ? 'nothing' : null,
    span: null,
    amount: (units * FINISH_UNIT_AREA[surface]) / 1000,
    unit: 'squareMetres',
    room: roomUse(inRoom, items),
  };
}

/**
 * What a tool would do on a draft, without touching it. Null out of the flat, and while a wall has
 * only a beginning.
 */
export function previewTool(
  { items, structure }: HomeDesign,
  tool: HomeTool,
  target: BrushTarget,
  anchor: BrushTarget | null,
): Outcome | null {
  switch (tool.kind) {
    case 'build': {
      const span = anchor && wallBetween(anchor.point, target.point);
      return span ? works(buildWall(structure, span), 'nothing', span) : null;
    }
    case 'door':
      return door(structure, target.point);
    case 'demolish':
      return pullDown(structure, target.point, anchor?.point ?? null);
    default:
      return cover(structure, tool, items, target, anchor);
  }
}

const samePreview = (a: ToolPreview | null, b: ToolPreview | null): boolean =>
  a === b ||
  (!!a &&
    !!b &&
    a.issue === b.issue &&
    a.coins === b.coins &&
    a.amount === b.amount &&
    a.room === b.room &&
    a.span?.axis === b.span?.axis &&
    a.span?.line === b.span?.line &&
    a.span?.from === b.span?.from &&
    a.span?.to === b.span?.to &&
    a.structure?.facesX === b.structure?.facesX &&
    a.structure?.facesZ === b.structure?.facesZ &&
    a.structure?.floor === b.structure?.floor &&
    a.structure?.ceiling === b.structure?.ceiling);

const totalOf = (before: HomeStructure, after: HomeStructure): number =>
  structureCost(before, after).reduce((sum, line) => sum + line.coins, 0);

/** Where the last preview was worked out: the pointer moves many times within one cell. */
let lastKey = '';

function refreshPreview(): void {
  const editor = getHomeEditor();
  const { target, anchor } = homeBrush;
  if (!editor) return;
  if (!editor.tool || !target) {
    if (editor.preview) patchHomeEditor({ preview: null });
    return;
  }
  const outcome = previewTool(
    { items: editor.draft, structure: editor.structure },
    editor.tool,
    target,
    anchor,
  );
  const paid = editor.before.structure;
  const preview: ToolPreview | null = outcome && {
    ...outcome,
    coins: outcome.structure
      ? totalOf(paid, outcome.structure) - totalOf(paid, editor.structure)
      : 0,
  };
  // React only hears about it when something changes.
  if (!samePreview(preview, editor.preview)) patchHomeEditor({ preview });
}

const cellKey = (target: BrushTarget | null): string => {
  if (!target) return '';
  const { face, point } = target;
  // Half cells: walls go by the corner that is near, and floors by the cell.
  const [x, z] = [point.x, point.z].map((value) => Math.floor((value / HOME_CELL) * 2));
  return `${x},${z},${face ? `${face.axis}${face.line}${face.side}${face.from}` : ''}`;
};

// ---------------------------------------------------------------------------
// Using it
// ---------------------------------------------------------------------------

/** The tool points somewhere else, or nowhere. */
export function pointTool(target: BrushTarget | null, keyboard = false): void {
  homeBrush.target = target;
  homeBrush.keyboard = keyboard;
  const key = `${cellKey(target)}|${cellKey(homeBrush.anchor)}`;
  if (key === lastKey && getHomeEditor()?.preview) return;
  lastKey = key;
  refreshPreview();
}

/** The browser took the pointer away: nothing is applied and nothing stays started. */
export function abandonTool(): void {
  homeBrush.anchor = null;
  pointTool(null);
}

/** A wall and a rectangle of floor go from one place to another. */
const needsEnd = (tool: HomeTool): boolean =>
  tool.kind === 'finish'
    ? tool.scope === 'part' && tool.finish.surface !== 'wall'
    : tool.kind === 'build';

/** Presses the tool: a wall or a rectangle starts here, unless it already had a start. */
export function pressTool(target: BrushTarget): void {
  const tool = getHomeEditor()?.tool;
  if (!tool) return;
  homeBrush.cancelled = false;
  if (needsEnd(tool) || tool.kind === 'demolish') homeBrush.anchor ??= target;
  pointTool(target, homeBrush.keyboard);
}

/**
 * Lets go of the tool: what it would do goes into the draft. A wall that has only a beginning waits
 * for the end, so it can also be drawn with two clicks.
 */
export function releaseTool(): void {
  const editor = getHomeEditor();
  if (!editor?.tool || (editor.tool.kind === 'build' && !editor.preview)) return;
  homeBrush.anchor = null;
  const { preview } = editor;
  if (homeBrush.cancelled) homeBrush.cancelled = false;
  else if (preview?.structure) setStructure(preview.structure);
  lastKey = '';
  if (homeBrush.keyboard) refreshPreview();
}

/** Escape: forgets where the wall started, or puts the tool away. */
export function cancelTool(): void {
  if (!homeBrush.anchor) {
    selectTool(null);
    return;
  }
  homeBrush.anchor = null;
  // The button may still be held: letting go of it must not apply anything.
  homeBrush.cancelled = true;
  refreshPreview();
}

/** One cell with the arrow keys. The first press shows where the tool is. */
export function nudgeTool(dx: number, dz: number): void {
  const from = homeBrush.target?.point ?? {
    x: originX + (columns / 2) * HOME_CELL,
    z: originZ + (rows / 2) * HOME_CELL,
  };
  const wallTool = getHomeEditor()?.tool?.kind !== 'finish';
  // Walls stand on the corners of the cells, and finishes cover the cells.
  const snap = (value: number, origin: number, size: number, step: number) => {
    const cells = (value - origin) / HOME_CELL;
    return wallTool
      ? origin + clamp(Math.round(cells) + step, 0, size) * HOME_CELL
      : origin + (clamp(Math.floor(cells) + step, 0, size - 1) + 0.5) * HOME_CELL;
  };
  const step = homeBrush.target && homeBrush.keyboard ? 1 : 0;
  pointTool(
    {
      point: {
        x: snap(from.x, originX, columns, dx * step),
        z: snap(from.z, originZ, rows, dz * step),
      },
    },
    true,
  );
}

/** Enter: presses and lets go where the arrows took it. */
export function applyToolHere(): void {
  const { target } = homeBrush;
  if (!target || !homeBrush.keyboard) {
    nudgeTool(0, 0);
    return;
  }
  const tool = getHomeEditor()?.tool;
  const started = homeBrush.anchor !== null;
  pressTool(target);
  // A wall or a rectangle needs a second Enter where it ends.
  if (tool && (!needsEnd(tool) || started)) releaseTool();
}
