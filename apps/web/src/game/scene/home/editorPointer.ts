import {
  HOME_BOUNDS,
  HOUSE_WALL_THICKNESS,
  HOME_CELL,
  HOME_GRID,
  getFurniture,
  homePlan,
  pieceCentre,
  type WallFace,
} from '@the-simsis/game-config';
import type { HomeStructure } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { BrushTarget } from '../../../home/homeBrush';
import {
  cancelCarry,
  dropCarry,
  getHomeEditor,
  homeCarry,
  liftPiece,
  moveCarry,
  placementAt,
  selectPiece,
} from '../../../home/homeEditor';
import { editorView } from '../../../home/editorView';
import { abandonTool, pointTool, pressTool, releaseTool } from '../../../home/homeTools';
import { screenRay, screenToWorld } from '../../systems/clickToMove';
import { pieceBox, pieceUnderRay } from './homeGeometry';
import { CUT_HEIGHT, WALL_HEIGHT } from './homeSurfaces';

/** The view cannot leave the home behind. */
const VIEW_LIMIT = { minX: HOME_BOUNDS.minX, maxX: 5, minZ: -3.5, maxZ: 3.5 } as const;
/** Movement in pixels from which a press is a drag and not a click. */
const DRAG_THRESHOLD = 6;
/** Height at which a hanging piece is held. */
const WALL_GRIP = 1.8;

/**
 * The side of a wall that a ray meets first: the inner ones are cut, and of the
 * outer ones only two are drawn.
 */
export function faceUnderRay(
  ray: THREE.Ray,
  structure: HomeStructure,
): { readonly face: WallFace; readonly hit: THREE.Vector3 } | null {
  let nearest: { face: WallFace; hit: THREE.Vector3 } | null = null;
  let nearestDistance = Infinity;
  const { originX, originZ, columns, rows } = HOME_GRID;
  for (const face of homePlan(structure).faces) {
    const { axis, line, side, from, to } = face;
    const [origin, last] = axis === 'x' ? [originZ, rows] : [originX, columns];
    const [towards, start] =
      axis === 'x' ? [ray.direction.z, ray.origin.z] : [ray.direction.x, ray.origin.x];
    // Seen from behind, or an outer wall that is only a kerb.
    if (towards * side >= 0 || line === last) continue;
    const inner = line > 0;
    const across = origin + line * HOME_CELL + (inner ? (side * HOUSE_WALL_THICKNESS) / 2 : 0);
    const distance = (across - start) / towards;
    if (distance <= 0 || distance >= nearestDistance) continue;
    const hit = ray.at(distance, new THREE.Vector3());
    const along = (axis === 'x' ? hit.x - originX : hit.z - originZ) / HOME_CELL;
    const top = inner ? CUT_HEIGHT : WALL_HEIGHT;
    if (along < from || along > to || hit.y < 0 || hit.y > top) continue;
    nearest = { face, hit };
    nearestDistance = distance;
  }
  return nearest;
}

type Point = Pick<PointerEvent, 'clientX' | 'clientY'>;

interface Press {
  readonly pointerId: number;
  readonly start: Point;
  /** The piece pressed, or null for the floor. */
  readonly pieceId: string | null;
  /** Last position, to drag the view. */
  last: Point;
  /** From the point pressed to the centre of the piece. */
  grip: { x: number; z: number };
  dragging: boolean;
  /** This press took the piece from its place. */
  hasLifted: boolean;
}

/** What a tool of the works points to: a wall, or the floor. */
function toolTarget(
  { clientX, clientY }: Point,
  camera: THREE.OrthographicCamera,
  canvas: HTMLElement,
): BrushTarget | null {
  const editor = getHomeEditor();
  const tool = editor?.tool;
  const ray = screenRay(clientX, clientY, camera, canvas);
  if (!tool || !ray) return null;
  const wall = tool.kind === 'build' ? null : faceUnderRay(ray, editor.structure);
  // Doors and demolitions: the place of the wall that is pointed at, whatever its height.
  if (tool.kind !== 'finish' && wall && wall.face.line > 0) {
    return { point: { x: wall.hit.x, z: wall.hit.z } };
  }
  const point = screenToWorld(clientX, clientY, camera, canvas, 0);
  if (!point) return null;
  const paints = tool.kind === 'finish' && tool.finish.surface === 'wall';
  return paints && wall ? { point, face: wall.face } : { point };
}

const startPress = (event: PointerEvent, pieceId: string | null): Press => {
  const at = { clientX: event.clientX, clientY: event.clientY };
  const grip = { x: 0, z: 0 };
  return {
    pointerId: event.pointerId,
    start: at,
    last: at,
    pieceId,
    grip,
    dragging: false,
    hasLifted: false,
  };
};

/** Moves the view over the floor, without losing the home. */
function panView(x: number, z: number): void {
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  const { minX, maxX, minZ, maxZ } = VIEW_LIMIT;
  editorView.x = clamp(editorView.x + x, minX, maxX);
  editorView.z = clamp(editorView.z + z, minZ, maxZ);
}

/** Pointer handling of the home editor on the canvas. Returns the function that removes it. */
export function attachEditorPointer(
  canvas: HTMLElement,
  camera: THREE.OrthographicCamera,
): () => void {
  let press: Press | null = null;

  const pointAt = (event: Point, height: number) =>
    screenToWorld(event.clientX, event.clientY, camera, canvas, height);

  /** Height of the plane a piece in the air slides on: a table top under the pointer, or the floor. */
  const gripHeight = (event: Point): number => {
    const piece = getFurniture(homeCarry.pieces[0]?.sku ?? '');
    if (piece?.layer === 'wall') return WALL_GRIP;
    if (piece?.layer !== 'top') return 0;
    const ray = screenRay(event.clientX, event.clientY, camera, canvas);
    const draft = getHomeEditor()?.draft ?? [];
    const surfaces = draft.filter((item) => getFurniture(item.sku)?.surface !== undefined);
    const under = ray && pieceUnderRay(ray, surfaces);
    return under ? getFurniture(under.sku)!.surface! : 0;
  };

  const follow = (event: Point, grip: { x: number; z: number }) => {
    const base = homeCarry.pieces[0];
    const point = pointAt(event, gripHeight(event));
    if (!base?.at || !point) return;
    const piece = getFurniture(base.sku)!;
    const at = { x: point.x + grip.x, z: point.z + grip.z };
    const { structure } = getHomeEditor()!;
    moveCarry(placementAt(piece, at, base.at.rotation, structure));
  };

  /** Leaves everything as it was before the press. */
  const abandonPress = () => {
    if (press?.hasLifted) cancelCarry();
    press = null;
    abandonTool();
  };

  const onDown = (event: PointerEvent) => {
    // A second finger is a zoom (TASK-106), and the first one was not there to edit.
    if (!event.isPrimary) {
      if (press) abandonPress();
      return;
    }
    const editor = getHomeEditor();
    if (editor?.step !== 'edit' || event.button !== 0 || press) return;
    canvas.setPointerCapture(event.pointerId);
    if (editor.mode === 'works') {
      press = startPress(event, null);
      const target = toolTarget(event, camera, canvas);
      if (target) {
        pointTool(target);
        pressTool(target);
      }
      return;
    }
    const ray = screenRay(event.clientX, event.clientY, camera, canvas);
    const carried = homeCarry.pieces[0];
    const all = [...editor.draft.filter((item) => item.id !== carried?.id), ...homeCarry.pieces];
    const item = ray && pieceUnderRay(ray, all);
    press = startPress(event, item?.id ?? null);
    // With a piece in the air, a press takes it there at once: on a touch screen nothing hovers.
    if (editor.carry && item?.id !== carried?.id) follow(event, press.grip);
  };

  /** Lifts the piece that is pressed, held by the point where it was taken. */
  const liftPressed = (from: Press, pieceId: string) => {
    liftPiece(pieceId, false);
    from.hasLifted = true;
    const base = homeCarry.pieces[0];
    const point = pointAt(from.start, gripHeight(from.start));
    if (!base?.at || !point) return;
    const centre = pieceCentre(getFurniture(base.sku)!, base.at);
    from.grip = { x: centre.x - point.x, z: centre.z - point.z };
  };

  /** The floor goes with the pointer. */
  const dragView = (from: Press, event: PointerEvent) => {
    // Both through the same camera, so the smoothing of its movement does not add up.
    const [before, now] = [pointAt(from.last, 0), pointAt(event, 0)];
    from.last = { clientX: event.clientX, clientY: event.clientY };
    if (!before || !now) return;
    panView(before.x - now.x, before.z - now.z);
  };

  const onDrag = (from: Press, event: PointerEvent) => {
    if (!from.dragging) {
      const { clientX, clientY } = from.start;
      if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < DRAG_THRESHOLD) return;
      from.dragging = true;
      if (!getHomeEditor()?.carry && from.pieceId) liftPressed(from, from.pieceId);
    }
    if (getHomeEditor()?.carry) follow(event, from.grip);
    else dragView(from, event);
  };

  const onMove = (event: PointerEvent) => {
    const editor = getHomeEditor();
    if (editor?.step !== 'edit') return;
    const hovers = event.pointerType === 'mouse';
    if (editor.tool && (press || hovers)) pointTool(toolTarget(event, camera, canvas));
    else if (press?.pointerId === event.pointerId) onDrag(press, event);
    else if (!press && hovers && editor.carry?.sticky) follow(event, { x: 0, z: 0 });
  };

  const onUp = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const { dragging, pieceId } = press;
    press = null;
    const editor = getHomeEditor();
    if (editor?.step !== 'edit') return;
    if (editor.mode === 'works') {
      if (editor.tool) releaseTool();
      return;
    }
    // Let go where it does not fit, a piece stays in the air to be moved again.
    if (editor.carry) dropCarry();
    else if (!dragging) selectPiece(pieceId);
  };

  const onCancel = (event: PointerEvent) => {
    if (press?.pointerId === event.pointerId) abandonPress();
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
  };
}

/** Outline of the piece in the air, or of the selected one. */
export function outlinedBox(): THREE.Box3 | null {
  const editor = getHomeEditor();
  if (!editor) return null;
  if (editor.carry) {
    const [base] = homeCarry.pieces;
    return base ? pieceBox(base, [...editor.draft, ...homeCarry.pieces]) : null;
  }
  const item = editor.draft.find((entry) => entry.id === editor.selectedId);
  return item ? pieceBox(item, editor.draft) : null;
}
