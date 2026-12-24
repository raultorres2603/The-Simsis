import type {
  FinishDefinition,
  RoomUse,
  StructureIssue,
  WallFace,
  WallSpan,
} from '@the-simsis/game-config';
import type { HomeStructure, Vec2 } from '@the-simsis/game-types';

/** A tool of the works of the home editor (TASK-077). */
export type HomeTool =
  | { readonly kind: 'build' | 'door' | 'demolish' }
  | {
      readonly kind: 'finish';
      readonly finish: FinishDefinition;
      /** The whole room, or one wall or a rectangle of floor. */
      readonly scope: 'room' | 'part';
    };

export type ToolIssue =
  | Exclude<StructureIssue, 'closed-room'>
  /** Nothing to work on under the pointer. */
  | 'no-wall'
  | 'no-door'
  /** It is already like that. */
  | 'nothing';

/** What a tool would do where it points. */
export interface ToolPreview {
  /** The walls and finishes it would leave; null when it cannot be done. */
  readonly structure: HomeStructure | null;
  readonly issue: ToolIssue | null;
  /** The stretch of wall it touches, for the scene to mark. */
  readonly span: WallSpan | null;
  readonly room: RoomUse | null;
  /** Metres of wall, or square metres of a finish. */
  readonly amount: number;
  readonly unit: 'metres' | 'squareMetres' | 'door';
  /** What the ticket would go up by. */
  readonly coins: number;
}

/** Where a tool points: a place on the grid and, when the pointer is on a wall, its face. */
export interface BrushTarget {
  readonly point: Vec2;
  readonly face?: WallFace | undefined;
}

/**
 * Where the tool is. Mutable: it follows the pointer and the scene reads it. The editor only hears
 * when what the tool would do changes.
 */
export const homeBrush: {
  target: BrushTarget | null;
  /** Where a wall or a rectangle starts. */
  anchor: BrushTarget | null;
  /** The keyboard moves it: the scene shows where it is. */
  keyboard: boolean;
  /** Escape was pressed after the last press. */
  cancelled: boolean;
} = { target: null, anchor: null, keyboard: false, cancelled: false };

export function forgetBrush(): void {
  homeBrush.target = null;
  homeBrush.anchor = null;
  homeBrush.keyboard = false;
  homeBrush.cancelled = false;
}
