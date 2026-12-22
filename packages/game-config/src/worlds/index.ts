import type { Vec2 } from '@the-simsis/game-types';
import { mapIdForRoom, type MapId } from '../maps';
import { isShopId } from '../shop';
import { HOUSE_WORLD } from './house';
import { MALL_WORLD } from './mall';
import { MALL1_WORLD } from './mall1';
import { PLAZA_WORLD } from './plaza';
import { STREET_WORLD } from './street';
import type { WorldCafe, WorldDefinition, WorldEntry, WorldPortal, WorldShop } from './types';

export * from './fixtures';
export * from './house';
export * from './mall';
export * from './mall1';
export * from './mallLayout';
export * from './plaza';
export * from './seating';
export * from './shopLayouts';
export * from './street';
export * from './types';

export const WORLDS: Readonly<Record<MapId, WorldDefinition>> = {
  plaza: PLAZA_WORLD,
  mall: MALL_WORLD,
  mall1: MALL1_WORLD,
  street: STREET_WORLD,
  house: HOUSE_WORLD,
};

export function getWorld(map: MapId): WorldDefinition {
  return WORLDS[map];
}

/** The world a room id simulates. Unknown prefixes fall back to the plaza. */
export function worldForRoom(roomId: string): WorldDefinition {
  return WORLDS[mapIdForRoom(roomId)];
}

export function getWorldEntry(world: WorldDefinition, entryId: string | undefined): WorldEntry {
  const found = world.entries.find((entry) => entry.id === entryId);
  if (found) return found;
  // `defaultEntry` is validated by the catalog test, so this always resolves.
  return world.entries.find((entry) => entry.id === world.defaultEntry) ?? world.entries[0]!;
}

export function getWorldShop(world: WorldDefinition, shopId: string): WorldShop | undefined {
  return isShopId(shopId) ? world.shops.find((shop) => shop.id === shopId) : undefined;
}

export function getWorldCafe(world: WorldDefinition, cafeId: string): WorldCafe | undefined {
  return world.cafes.find((cafe) => cafe.id === cafeId);
}

export type WorldTarget =
  | { readonly kind: 'shop'; readonly shop: WorldShop }
  | { readonly kind: 'cafe'; readonly cafe: WorldCafe }
  | { readonly kind: 'portal'; readonly portal: WorldPortal };

/** Click lookup for shop counters, café counters and portals, nearest first. */
export function getWorldTargetAt(world: WorldDefinition, x: number, z: number): WorldTarget | null {
  let best: { target: WorldTarget; distance: number } | null = null;
  for (const shop of world.shops) {
    const distance = Math.hypot(x - shop.counter.x, z - shop.counter.z);
    if (distance <= shop.clickRadius && (!best || distance < best.distance)) {
      best = { target: { kind: 'shop', shop }, distance };
    }
  }
  for (const cafe of world.cafes) {
    const distance = Math.hypot(x - cafe.counter.x, z - cafe.counter.z);
    if (distance <= cafe.clickRadius && (!best || distance < best.distance)) {
      best = { target: { kind: 'cafe', cafe }, distance };
    }
  }
  for (const portal of world.portals) {
    const distance = Math.hypot(x - portal.position.x, z - portal.position.z);
    if (distance <= portal.clickRadius && (!best || distance < best.distance)) {
      best = { target: { kind: 'portal', portal }, distance };
    }
  }
  return best?.target ?? null;
}

export type ShopExitResult =
  | { readonly ok: true; readonly position: Vec2; readonly rotation: number }
  | { readonly ok: false; readonly code: 'invalid-shop' | 'too-far' };

/**
 * Server rule for the `shop-exit` message. The client only names a shop; the
 * landing spot is the shop's own exit anchor, and the player must be standing
 * within the shop's reach, so the message cannot be used as a free teleport.
 */
export function resolveShopExit(
  world: WorldDefinition,
  shopId: string,
  position: Vec2,
): ShopExitResult {
  const shop = getWorldShop(world, shopId);
  if (!shop) return { ok: false, code: 'invalid-shop' };
  const distance = Math.hypot(position.x - shop.counter.x, position.z - shop.counter.z);
  if (distance > shop.interactionRadius) return { ok: false, code: 'too-far' };
  return { ok: true, position: { ...shop.exit.position }, rotation: shop.exit.rotation };
}
