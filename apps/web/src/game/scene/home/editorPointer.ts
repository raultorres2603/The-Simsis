import {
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
import { CUT_HEIGHT, HANG_FROM, WALL_HEIGHT } from './homeSurfaces';

/** The view cannot leave the flat behind. */
const VIEW_LIMIT = { x: 5, z: 3.5 };
/** Movement in pixels from which a press is a drag and not a click. */
const DRAG_THRESHOLD = 6;
/** Height at which a hanging piece is held. */
const WALL_GRIP = 1.8;

/**
 * The side of a wall that a ray meets first: the inner ones are cut, or hang from the ceiling, and of
 * the outer ones only two are drawn.
 */
export function faceUnderRay(
  ray: THREE.Ray,
  structure: HomeStructure,
  lookUp: boolean,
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
    const bottom = inner && lookUp ? HANG_FROM : 0;
    const top = inner && !lookUp ? CUT_HEIGHT : WALL_HEIGHT;
    if (along < from || along > to || hit.y < bottom || hit.y > top) continue;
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

  /** What a tool of the works points to: a wall, or the floor or the ceiling. */
  const targetAt = (event: Point): BrushTarget | null => {
    const editor = getHomeEditor();
    const { tool } = editor ?? {};
    const ray = screenRay(event.clientX, event.clientY, camera, canvas);
    if (!editor || !tool || !ray) return null;
    const wall = tool.kind === 'build' ? null : faceUnderRay(ray, editor.structure, editor.lookUp);
    if (tool.kind !== 'finish') {
      // Doors and demolitions: the place of the wall that is pointed at, whatever its height.
      if (wall && wall.face.line > 0) return { point: { x: wall.hit.x, z: wall.hit.z } };
    }
    const point = pointAt(event, editor.lookUp ? WALL_HEIGHT : 0);
    if (!point) return null;
    const paints = tool.kind === 'finish' && tool.finish.surface === 'wall';
    return paints && wall ? { point, face: wall.face } : { point };
  };

  const onDown = (event: PointerEvent) => {
    const editor = getHomeEditor();
    if (!editor || editor.step !== 'edit' || event.button !== 0 || press) return;
    canvas.setPointerCapture(event.pointerId);
    if (editor.mode === 'works' || editor.lookUp) {
      const at = { clientX: event.clientX, clientY: event.clientY };
      press = {
        pointerId: event.pointerId,
        start: at,
        last: at,
        pieceId: null,
        grip: { x: 0, z: 0 },
        dragging: false,
      };
      const target = targetAt(event);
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
    press = {
      pointerId: event.pointerId,
      start: { clientX: event.clientX, clientY: event.clientY },
      last: { clientX: event.clientX, clientY: event.clientY },
      pieceId: item?.id ?? null,
      grip: { x: 0, z: 0 },
      dragging: false,
    };
    // With a piece in the air, a press takes it there at once: on a touch screen nothing hovers.
    if (editor.carry && item?.id !== carried?.id) follow(event, press.grip);
  };

  const onMove = (event: PointerEvent) => {
    const editor = getHomeEditor();
    if (!editor || editor.step !== 'edit') return;
    if (editor.tool && (press || event.pointerType === 'mouse')) {
      pointTool(targetAt(event));
      return;
    }
    if (!press) {
      if (editor.carry?.sticky && event.pointerType === 'mouse') follow(event, { x: 0, z: 0 });
      return;
    }
    if (event.pointerId !== press.pointerId) return;
    if (!press.dragging) {
      if (
        Math.hypot(event.clientX - press.start.clientX, event.clientY - press.start.clientY) <
        DRAG_THRESHOLD
      )
        return;
      press.dragging = true;
      if (!editor.carry && press.pieceId) {
        liftPiece(press.pieceId, false);
        const base = homeCarry.pieces[0];
        const from = pointAt(press.start, gripHeight(press.start));
        if (base?.at && from) {
          const centre = pieceCentre(getFurniture(base.sku)!, base.at);
          press.grip = { x: centre.x - from.x, z: centre.z - from.z };
        }
      }
    }
    if (getHomeEditor()?.carry) {
      follow(event, press.grip);
      return;
    }
    // Both through the same camera, so the smoothing of its movement does not add up.
    const plane = editor.lookUp ? WALL_HEIGHT : 0;
    const [before, now] = [pointAt(press.last, plane), pointAt(event, plane)];
    press.last = { clientX: event.clientX, clientY: event.clientY };
    if (!before || !now) return;
    const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
    editorView.x = clamp(editorView.x + before.x - now.x, VIEW_LIMIT.x);
    editorView.z = clamp(editorView.z + before.z - now.z, VIEW_LIMIT.z);
  };

  const onUp = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;
    const { dragging, pieceId } = press;
    press = null;
    const editor = getHomeEditor();
    if (!editor || editor.step !== 'edit') return;
    if (editor.mode === 'works' || editor.lookUp) {
      if (editor.tool) releaseTool();
      return;
    }
    // Let go where it does not fit, a piece stays in the air to be moved again.
    if (editor.carry) dropCarry();
    else if (!dragging) selectPiece(pieceId);
  };

  const onCancel = (event: PointerEvent) => {
    if (press?.pointerId !== event.pointerId) return;
    press = null;
    abandonTool();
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
