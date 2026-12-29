import {
  HOME_AREAS,
  HOME_CELL,
  HOME_GRID,
  MAX_HOME_ITEMS,
  assemblySteps,
  backsOntoWall,
  footprint,
  getFurniture,
  hasHomeChanges,
  homeAreaBeside,
  homeAreaOf,
  homeIssues,
  homeTicket,
  piecesOn,
  placementChecker,
  placementIssues,
  structureIssue,
  translate,
  turnedSize,
  type FurnitureDefinition,
  type GridRect,
  type HomeDesign,
  type HomeIssue,
  type HomeTicket,
  type MessageKey,
  type StructureIssue,
  type TranslationParams,
} from '@the-simsis/game-config';
import type { HomeItem, HomePlacement, HomeStructure } from '@the-simsis/game-types';
import { cancelPendingSit } from '../game/interactions/localActions';
import { localPlayerRuntime } from '../game/systems/localPlayer';
import { stopAssembly } from '../game/world/assembleFurniture';
import { cancelPendingPlace } from '../game/world/placeState';
import { useAuthStore } from '../auth/useAuthStore';
import { useGameStore } from '../state/useGameStore';
import { useRoomStore } from '../state/useRoomStore';
import { useWorldStore } from '../state/useWorldStore';
import { resetEditorView } from './editorView';
import { forgetBrush, homeBrush, type HomeTool, type ToolPreview } from './homeBrush';

/**
 * The home editor (TASK-076, TASK-077). Everything happens on a draft: nothing is bought, sold or moved until
 * the ticket is paid, and discarding is forgetting the draft. The state is in `useWorldStore`; these
 * functions are the only ones that change it.
 */
export interface HomeEditor {
  /** The layout the draft started from, which the room must still have when it is saved. */
  readonly revision: number;
  readonly before: HomeDesign;
  /** The furniture of the draft. */
  readonly draft: readonly HomeItem[];
  /** Its walls and finishes. */
  readonly structure: HomeStructure;
  readonly past: readonly HomeDesign[];
  readonly future: readonly HomeDesign[];
  /** Why each badly placed piece of the draft is so. Saving waits until there is none. */
  readonly issues: ReadonlyMap<string, HomeIssue>;
  /** What is wrong with the walls of the draft. Saving waits for this too. */
  readonly structureIssue: StructureIssue | null;
  readonly selectedId: string | null;
  readonly carry: HomeCarry | null;
  /** Furniture, or the works on walls and floors (`homeTools.ts`). */
  readonly mode: 'furniture' | 'works';
  readonly tool: HomeTool | null;
  /** What the tool would do where it points now. */
  readonly preview: ToolPreview | null;
  /** The dialog on top of the editor. */
  readonly step: 'edit' | 'ticket' | 'discard';
  readonly save: HomeSave | null;
}

/** A piece in the air. It is not in the draft yet, or still in its old place there. */
export interface HomeCarry {
  readonly id: string;
  /** It and the pieces that stand on it. Where they are is in `homeCarry`. */
  readonly ids: readonly string[];
  /** Follows the pointer without a button held, until a click puts it down. */
  readonly sticky: boolean;
  /** Why it cannot be put down where it is now. */
  readonly issue: HomeIssue | null;
}

/** One checkout. A retry repeats the id, so the database charges once. */
export interface HomeSave {
  readonly requestId: string;
  readonly saving: boolean;
  readonly error: MessageKey | null;
}

/** Where the pieces in the air are. Mutable: it changes with the pointer and the scene reads it. */
export const homeCarry: { pieces: readonly HomeItem[] } = { pieces: [] };

const HISTORY_LIMIT = 50;

export function getHomeEditor(): HomeEditor | null {
  return useWorldStore.getState().homeEditor;
}

export function patchHomeEditor(patch: Partial<HomeEditor>): void {
  const editor = getHomeEditor();
  if (editor) useWorldStore.getState().setHomeEditor({ ...editor, ...patch });
}

export function editorToast(key: MessageKey, params?: TranslationParams): void {
  const { locale, showToast } = useGameStore.getState();
  showToast(translate(locale, key, params));
}

export function openHomeEditor(): boolean {
  // The room stops them too, before anything is saved.
  stopAssembly();
  const { home, closePanel, closeActionMenu } = useGameStore.getState();
  const { mapId, busy, homeEditor, delivery, bathrooms } = useWorldStore.getState();
  if (mapId !== 'house' || busy || homeEditor) return false;
  if (!home || useRoomStore.getState().status !== 'online') {
    editorToast('editor.offline');
    return false;
  }
  if (localPlayerRuntime.seated || localPlayerRuntime.transition) {
    editorToast('editor.standUp');
    return false;
  }
  if (Object.keys(bathrooms).length > 0) {
    editorToast('editor.waitForBathroom');
    return false;
  }
  if (delivery?.stage === 'working') {
    editorToast('editor.waitForWorkers');
    return false;
  }
  cancelPendingSit();
  cancelPendingPlace();
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.activePath = null;
  closePanel();
  closeActionMenu();
  homeCarry.pieces = [];
  forgetBrush();
  resetEditorView();
  const { items, structure } = home;
  const before: HomeDesign = { items, structure };
  useWorldStore.getState().setHomeEditor({
    revision: home.layoutRevision,
    before,
    draft: items,
    structure,
    past: [],
    future: [],
    issues: homeIssues(before),
    structureIssue: structureIssue(structure),
    selectedId: null,
    carry: null,
    mode: 'furniture',
    tool: null,
    preview: null,
    step: 'edit',
    save: null,
  });
  return true;
}

export function closeHomeEditor(): void {
  homeCarry.pieces = [];
  forgetBrush();
  useWorldStore.getState().setHomeEditor(null);
}

/** The home as the draft leaves it. */
function designOf({ draft, structure }: HomeEditor): HomeDesign {
  return { items: draft, structure };
}

export function editorTicket(editor: HomeEditor): HomeTicket {
  return homeTicket(editor.before, designOf(editor));
}

/** Leaves at once without changes, and asks first with them. */
export function requestDiscard(): void {
  const editor = getHomeEditor();
  if (!editor) return;
  if (hasHomeChanges(editorTicket(editor).changes)) patchHomeEditor({ step: 'discard' });
  else closeHomeEditor();
}

/** What is wrong with a draft; painting changes neither. */
function problemsOf(design: HomeDesign, editor: HomeEditor) {
  const { items, structure } = design;
  const sameWalls =
    structure.wallsX === editor.structure.wallsX && structure.wallsZ === editor.structure.wallsZ;
  return {
    issues: sameWalls && items === editor.draft ? editor.issues : homeIssues(design),
    structureIssue: sameWalls ? editor.structureIssue : structureIssue(structure),
  };
}

function setDesign(design: HomeDesign, selectedId: string | null): void {
  const editor = getHomeEditor();
  if (!editor) return;
  homeCarry.pieces = [];
  patchHomeEditor({
    draft: design.items,
    structure: design.structure,
    past: [...editor.past, designOf(editor)].slice(-HISTORY_LIMIT),
    future: [],
    ...problemsOf(design, editor),
    selectedId,
    carry: null,
    preview: null,
    save: null,
  });
}

function setDraft(items: readonly HomeItem[], selectedId: string | null): void {
  const editor = getHomeEditor();
  if (editor) setDesign({ items, structure: editor.structure }, selectedId);
}

/** Puts some works in the draft. */
export function setStructure(structure: HomeStructure): void {
  const editor = getHomeEditor();
  if (editor) setDesign({ items: editor.draft, structure }, null);
}

/** One step back (-1) or forward (1) in the changes. */
export function stepHistory(direction: -1 | 1): void {
  const editor = getHomeEditor();
  if (!editor) return;
  if (editor.carry) {
    cancelCarry();
    return;
  }
  if (homeBrush.anchor) {
    homeBrush.anchor = null;
    patchHomeEditor({ preview: null });
    return;
  }
  const { past, future } = editor;
  const now = designOf(editor);
  const target = direction < 0 ? past.at(-1) : future[0];
  if (!target) return;
  patchHomeEditor({
    draft: target.items,
    structure: target.structure,
    past: direction < 0 ? past.slice(0, -1) : [...past, now],
    future: direction < 0 ? [now, ...future] : future.slice(1),
    ...problemsOf(target, editor),
    selectedId: null,
    preview: null,
    save: null,
  });
}

export function selectPiece(id: string | null): void {
  if (getHomeEditor()?.carry) return;
  patchHomeEditor({ selectedId: id });
}

/** The draft with the pieces in the air where they are now. */
function draftWithCarry(editor: HomeEditor): HomeItem[] {
  const inAir = new Map(homeCarry.pieces.map((item) => [item.id, item]));
  const known = new Set(editor.draft.map((item) => item.id));
  return [
    ...editor.draft.map((item) => inAir.get(item.id) ?? item),
    ...homeCarry.pieces.filter((item) => !known.has(item.id)),
  ];
}

function carryIssue(editor: HomeEditor): HomeIssue | null {
  const issues = placementIssues({
    items: draftWithCarry(editor),
    structure: editor.structure,
  });
  for (const { id } of homeCarry.pieces) {
    const issue = issues.get(id);
    if (issue) return issue;
  }
  return null;
}

function beginCarry(pieces: readonly HomeItem[], sticky: boolean): void {
  const editor = getHomeEditor();
  if (!editor || !pieces[0]) return;
  homeCarry.pieces = pieces;
  const { id } = pieces[0];
  patchHomeEditor({
    selectedId: id,
    carry: { id, ids: pieces.map((item) => item.id), sticky, issue: carryIssue(editor) },
  });
}

/** Lifts a placed piece, with whatever stands on it. */
export function liftPiece(id: string, sticky: boolean): void {
  const editor = getHomeEditor();
  if (!editor || editor.carry) return;
  const ids = [id, ...piecesOn(id, editor.draft)];
  const pieces = ids.map((entry) => editor.draft.find((item) => item.id === entry)!);
  if (pieces[0]?.at) beginCarry(pieces, sticky);
}

/** Moves the pieces in the air; nothing happens while they stay on the same cells. */
export function moveCarry(at: HomePlacement): void {
  const editor = getHomeEditor();
  const [base, ...tops] = homeCarry.pieces;
  if (!editor?.carry || !base?.at) return;
  const from = base.at;
  if (from.x === at.x && from.z === at.z && from.rotation === at.rotation) return;
  const piece = getFurniture(base.sku)!;
  homeCarry.pieces = [
    { ...base, at },
    ...tops.map((top) => ({
      ...top,
      at: followBase(getFurniture(top.sku)!, top.at!, piece, from, at),
    })),
  ];
  const issue = carryIssue(editor);
  // React only hears about it when the reason changes.
  if (issue !== editor.carry.issue) patchHomeEditor({ carry: { ...editor.carry, issue } });
}

/** Where a piece ends up when the one below goes from one placement to another. */
export function followBase(
  top: FurnitureDefinition,
  topAt: HomePlacement,
  base: FurnitureDefinition,
  from: HomePlacement,
  to: HomePlacement,
): HomePlacement {
  let local = footprint(top, topAt);
  local = {
    minX: local.minX - from.x,
    maxX: local.maxX - from.x,
    minZ: local.minZ - from.z,
    maxZ: local.maxZ - from.z,
  };
  const turns = (to.rotation - from.rotation + 4) % 4;
  for (let turn = 0; turn < turns; turn += 1) {
    // A quarter turn takes the front from +z to +x, and the +x side to -z.
    const { columns } = turnedSize(base, from.rotation + turn);
    local = {
      minX: local.minZ,
      maxX: local.maxZ,
      minZ: columns - local.maxX,
      maxZ: columns - local.minX,
    };
  }
  return { x: to.x + local.minX, z: to.z + local.minZ, rotation: (topAt.rotation + turns) % 4 };
}

/** Puts down what is in the air. Refused where it does not fit: the tools already say why. */
export function dropCarry(): boolean {
  const editor = getHomeEditor();
  if (!editor?.carry) return false;
  if (editor.carry.issue) return false;
  const next = draftWithCarry(editor);
  const same =
    next.length === editor.draft.length && next.every((item, i) => item === editor.draft[i]);
  if (same) cancelCarry();
  else setDraft(next, editor.carry.id);
  return true;
}

/** Back to where it was: its place, the storage or the shop. */
export function cancelCarry(): void {
  const editor = getHomeEditor();
  if (!editor?.carry) return;
  homeCarry.pieces = [];
  const placed = editor.draft.some((item) => item.id === editor.carry!.id && item.at);
  patchHomeEditor({ carry: null, selectedId: placed ? editor.carry.id : null });
}

/** The cells of a piece inside a part of the home, as near as it can be to a place. */
function clampTo(
  { minX, maxX, minZ, maxZ }: GridRect,
  { columns, rows }: { columns: number; rows: number },
  { x, z, rotation }: HomePlacement,
): HomePlacement {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  return { x: clamp(x, minX, maxX - columns), z: clamp(z, minZ, maxZ - rows), rotation };
}

/** The placement whose footprint is centred on a point of the floor, inside the flat or its terrace. */
export function placementAt(
  piece: FurnitureDefinition,
  point: { x: number; z: number },
  rotation: number,
  structure: HomeStructure,
): HomePlacement {
  const [column, row] = [
    (point.x - HOME_GRID.originX) / HOME_CELL,
    (point.z - HOME_GRID.originZ) / HOME_CELL,
  ];
  // Outside there is no wall for what needs one.
  const area = homeAreaBeside(piece.needsWall ? 0 : column);
  const centred = (turn: number): HomePlacement => {
    const size = turnedSize(piece, turn);
    const at = {
      x: Math.round(column - size.columns / 2),
      z: Math.round(row - size.rows / 2),
      rotation: turn,
    };
    return clampTo(area, size, at);
  };
  const straight = centred(rotation);
  if (!piece.needsWall || backsOntoWall(piece, straight, structure)) return straight;

  // What goes against a wall turns towards the nearest one within reach.
  let best = straight;
  let bestDistance = WALL_REACH + 1;
  for (let turn = 0; turn < 4; turn += 1) {
    const rotated = (rotation + turn) % 4;
    const base = centred(rotated);
    for (let step = -WALL_REACH; step <= WALL_REACH; step += 1) {
      const at = rotated % 2 === 0 ? { ...base, z: base.z + step } : { ...base, x: base.x + step };
      const distance = Math.abs(step) + (turn === 0 ? 0 : 0.5);
      if (distance < bestDistance && backsOntoWall(piece, at, structure) && fitsAtHome(piece, at)) {
        best = at;
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** Cells from which a wall attracts the pieces that need one. */
const WALL_REACH = 5;

function fitsAtHome(piece: FurnitureDefinition, at: HomePlacement): boolean {
  return homeAreaOf(footprint(piece, at)) !== null;
}

/** Quarter turn of the selected piece, on the spot. It stays in the air when it does not fit. */
export function turnPiece(): void {
  const editor = getHomeEditor();
  if (!editor?.selectedId) return;
  const wasPlaced = !editor.carry;
  if (wasPlaced) liftPiece(editor.selectedId, true);
  const base = homeCarry.pieces[0];
  if (!base?.at) return;
  const piece = getFurniture(base.sku)!;
  const { columns, rows } = turnedSize(piece, base.at.rotation);
  // Truncating keeps four turns on the same cells.
  const shift = Math.trunc((columns - rows) / 2);
  const turned = {
    x: base.at.x + shift,
    z: base.at.z - shift,
    rotation: (base.at.rotation + 1) % 4,
  };
  moveCarry(clampTo(homeAreaBeside(base.at.x), { columns: rows, rows: columns }, turned));
  if (wasPlaced && !getHomeEditor()?.carry?.issue) dropCarry();
}

/** One cell further, or over the wall between the flat and the terrace. Null at the end of the home. */
function oneCellFurther(
  piece: FurnitureDefinition,
  at: HomePlacement,
  dx: number,
  dz: number,
): HomePlacement | null {
  const next = { ...at, x: at.x + dx, z: at.z + dz };
  if (fitsAtHome(piece, next)) return next;
  const here = homeAreaBeside(at.x);
  const beyond = HOME_AREAS.find((area) =>
    dx < 0 ? area.maxX < here.minX : dx > 0 && area.minX > here.maxX,
  );
  if (!beyond) return null;
  // Against the wall it has just gone over.
  const across = clampTo(beyond, turnedSize(piece, at.rotation), next);
  return fitsAtHome(piece, across) ? across : null;
}

/** One cell with the arrow keys. */
export function nudgePiece(dx: number, dz: number): void {
  const editor = getHomeEditor();
  if (!editor?.selectedId) return;
  if (!editor.carry) liftPiece(editor.selectedId, true);
  const base = homeCarry.pieces[0];
  if (!base?.at) return;
  const at = oneCellFurther(getFurniture(base.sku)!, base.at, dx, dz);
  if (at) moveCarry(at);
}

/** Every place of the home where a piece fits, whatever there is in it. */
function placesOf(piece: FurnitureDefinition, rotation: number): HomePlacement[] {
  const { columns, rows } = turnedSize(piece, rotation);
  const places: HomePlacement[] = [];
  for (const { minX, maxX, minZ, maxZ } of HOME_AREAS) {
    for (let z = minZ; z <= maxZ - rows; z += 1) {
      for (let x = minX; x <= maxX - columns; x += 1) places.push({ x, z, rotation });
    }
  }
  return places;
}

/** Places tried for one that leaves every piece within reach: a few milliseconds each. */
const FREE_PLACE_TRIES = 12;

/**
 * A free place for a new piece, the closest to the middle of the flat among the ones that do not cut
 * the way to another piece. When all of the ones tried do, the closest: the player will see why.
 */
export function findFreePlace(
  item: Pick<HomeItem, 'id' | 'sku'>,
  { items: draft, structure }: HomeDesign,
): HomePlacement | null {
  const piece = getFurniture(item.sku);
  if (!piece) return null;
  const others = draft.filter((entry) => entry.id !== item.id);
  const spots: { at: HomePlacement; distance: number }[] = [];
  for (let rotation = 0; rotation < 4; rotation += 1) {
    const { columns, rows } = turnedSize(piece, rotation);
    for (const at of placesOf(piece, rotation)) {
      if (piece.needsWall && !backsOntoWall(piece, at, structure)) continue;
      const distance = Math.hypot(
        at.x + columns / 2 - HOME_GRID.columns / 2,
        at.z + rows / 2 - HOME_GRID.rows / 2,
      );
      spots.push({ at, distance: distance + rotation / 10 });
    }
  }
  spots.sort((a, b) => a.distance - b.distance);
  const issueAt = placementChecker(item, { items: others, structure });
  const isNear = (a: HomePlacement, b: HomePlacement) =>
    a.rotation === b.rotation && Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 3;
  const known = homeIssues({ items: others, structure }).size;
  const tried: HomePlacement[] = [];
  for (const { at } of spots) {
    // The next cell over would have the same problem.
    if (tried.some((other) => isNear(at, other)) || issueAt(at)) continue;
    const next = [...others, { ...item, at, paidCoins: null }];
    if (homeIssues({ items: next, structure }).size <= known) return at;
    tried.push(at);
    if (tried.length >= FREE_PLACE_TRIES) break;
  }
  return tried[0] ?? null;
}

function carryFromCatalog(item: HomeItem): void {
  const editor = getHomeEditor();
  if (!editor) return;
  if (editor.carry) cancelCarry();
  const at = findFreePlace(item, designOf(editor));
  if (at) beginCarry([{ ...item, at }], true);
  else editorToast('editor.noRoom');
}

/** Takes a new piece from the catalog. It is paid with the ticket. */
export function buyPiece(sku: string): void {
  const editor = getHomeEditor();
  const piece = getFurniture(sku);
  if (!editor || !piece) return;
  if (editor.draft.length >= MAX_HOME_ITEMS) {
    editorToast('editor.full', { count: MAX_HOME_ITEMS });
    return;
  }
  const id = `new-${globalThis.crypto.randomUUID()}`;
  const inParts = assemblySteps(piece) > 0;
  carryFromCatalog({
    id,
    sku,
    at: null,
    paidCoins: piece.priceCoins,
    ...(inParts ? { assembly: { by: 'player', done: 0 } } : {}),
  });
}

/** Ticks on the ticket whether the workers put a new piece together (TASK-084). */
export function orderAssembly(id: string, isOrdered: boolean): void {
  const editor = getHomeEditor();
  if (!editor || editor.save?.saving) return;
  const by = isOrdered ? ('workers' as const) : ('player' as const);
  patchHomeEditor({
    draft: editor.draft.map((item) =>
      item.id === id && isNewPiece(item) && item.assembly
        ? { ...item, assembly: { by, done: 0 } }
        : item,
    ),
    // Another ticket: a try of the one before must not be taken for this one.
    save: null,
  });
}

export function takeOutPiece(id: string): void {
  const item = getHomeEditor()?.draft.find((entry) => entry.id === id);
  if (item && !item.at) carryFromCatalog(item);
}

export function isNewPiece(item: Pick<HomeItem, 'id'>): boolean {
  return item.id.startsWith('new-');
}

/** The selected piece, in the air or not. */
export function selectedPiece(editor: HomeEditor): HomeItem | null {
  if (!editor.selectedId) return null;
  return (
    editor.draft.find((item) => item.id === editor.selectedId) ??
    homeCarry.pieces.find((item) => item.id === editor.selectedId) ??
    null
  );
}

/** Takes the selected piece out of the room: stored, or sold. What stands on it is stored. */
export function removePiece(how: 'store' | 'sell'): void {
  const editor = getHomeEditor();
  const item = editor && selectedPiece(editor);
  if (!editor || !item || (how === 'sell' && item.paidCoins === null)) return;
  if (!editor.draft.some((entry) => entry.id === item.id)) {
    // Never put down: it goes back to the shop.
    cancelCarry();
    return;
  }
  const tops = new Set(piecesOn(item.id, editor.draft));
  // A new piece is not stored: it was never paid.
  const gone = how === 'sell' || isNewPiece(item);
  setDraft(
    editor.draft
      .filter((entry) => !(gone && entry.id === item.id))
      .filter((entry) => !(tops.has(entry.id) && isNewPiece(entry)))
      .map((entry) =>
        entry.id === item.id || tops.has(entry.id) ? { ...entry, at: null } : entry,
      ),
    null,
  );
}

/** First piece that keeps the draft from being saved, with its reason. */
export function firstIssue(
  editor: HomeEditor,
): { sku: string; id: string; issue: HomeIssue } | null {
  for (const [id, issue] of editor.issues) {
    const item = editor.draft.find((entry) => entry.id === id);
    if (item) return { id, sku: item.sku, issue };
  }
  return null;
}

// Signing out leaves no draft behind; travelling clears it in `setMap`.
useAuthStore.subscribe((state) => {
  if (state.status !== 'signed-in' && getHomeEditor()) closeHomeEditor();
});
