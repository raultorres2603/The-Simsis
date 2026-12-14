import type { AvatarAppearance, Vec2 } from '@the-simsis/game-types';
import type { MessageKey } from '../i18n';
import type { CafeId } from '../cafe';
import type { MapId } from '../maps';
import type { ShopId } from '../shop';
import type { WorldGeometry } from '../world';
import type { WorldFixture } from './fixtures';
import type { SeatingSpec } from './seating';

/** A named arrival point. The client may ask for one by id, never by coordinates. */
export interface WorldEntry {
  readonly id: string;
  readonly position: Vec2;
  readonly rotation: number;
}

/** Walk-in door to another map. */
export interface WorldPortal {
  readonly id: string;
  readonly labelKey: MessageKey;
  /** Centre of the clickable door area. */
  readonly position: Vec2;
  readonly clickRadius: number;
  /** Walkable point the avatar walks to before the travel starts. */
  readonly approach: Vec2;
  readonly target: { readonly map: MapId; readonly entry: string };
}

export interface WorldShopNpc {
  readonly name: string;
  readonly position: Vec2;
  readonly rotation: number;
  readonly appearance: AvatarAppearance;
}

/** One shop inside a map: counter, clerk, and where "Leave" puts the player. */
export interface WorldShop {
  readonly id: ShopId;
  /** Centre of the counter; the dialog and the exit check measure from here. */
  readonly counter: Vec2;
  /** Server-side reach for `shop-exit`, measured from `counter`. */
  readonly interactionRadius: number;
  readonly clickRadius: number;
  /** Walkable point in front of the counter. */
  readonly approach: Vec2;
  /** Server-chosen landing spot for `shop-exit` (outside the storefront). */
  readonly exit: { readonly position: Vec2; readonly rotation: number };
  readonly npc: WorldShopNpc;
}

/** One coffee counter: click it to open the drinks menu. */
export interface WorldCafe {
  readonly id: CafeId;
  /** Centre of the counter; the menu and the click test measure from here. */
  readonly counter: Vec2;
  readonly interactionRadius: number;
  readonly clickRadius: number;
  /** Walkable point in front of the counter. */
  readonly approach: Vec2;
  readonly npc: WorldShopNpc;
}

export interface WorldDefinition {
  readonly id: MapId;
  readonly geometry: WorldGeometry;
  /** Entry used when a join does not name one. */
  readonly defaultEntry: string;
  readonly entries: readonly WorldEntry[];
  readonly portals: readonly WorldPortal[];
  readonly shops: readonly WorldShop[];
  /** Coffee counters. Empty on maps without a café. */
  readonly cafes: readonly WorldCafe[];
  /** Sofas, chairs and benches the player can sit on; the plaza benches live in `world.ts`. */
  readonly seating: readonly SeatingSpec[];
  /** Tables, planters, gardens and architecture; solid ones are part of the colliders. */
  readonly fixtures: readonly WorldFixture[];
  /**
   * Build the nav grid with body clearance (cells and shortcuts use the full standing
   * body) and hold turns that would overlap a prop. The plaza keeps
   * it off so its paths stay identical; new maps turn it on.
   */
  readonly bodyAwareNav: boolean;
  /** Share of the player offset the camera follows; large maps follow closer. */
  readonly cameraFollow: number;
}
