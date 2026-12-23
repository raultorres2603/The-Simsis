import {
  getWorld,
  getWorldEntry,
  resolveShopExit,
  translate,
  type MapId,
  type ShopId,
  type TranslationParams,
  type WorldPortal,
} from '@the-simsis/game-config';
import { useBootStore } from '../../boot/bootStore';
import { refreshHome } from '../../home/homeApi';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { resetLocalActionState } from '../interactions/localActions';
import { localPlayerRuntime } from '../systems/localPlayer';
import { getActiveWorld } from './activeWorld';
import { portalDestination } from './homeTravel';
import { placeLocalPlayer } from './placeLocalPlayer';
import { onWorldEvent } from './worldEvents';

export const FADE_MS = 350;
/** How long a shop exit waits for the server before it fades back in anyway. */
const SHOP_EXIT_TIMEOUT_MS = 2500;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Reduced motion is an instant cut: no fade time at all. */
export function fadeDurationMs(): number {
  return prefersReducedMotion() ? 0 : FADE_MS;
}

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

export async function coverScreen(): Promise<void> {
  useWorldStore.getState().setCover('black');
  await wait(fadeDurationMs());
}

export function uncoverScreen(): void {
  useWorldStore.getState().setCover('clear');
}

function toast(key: Parameters<typeof translate>[1], params?: TranslationParams): void {
  useGameStore.getState().showToast(translate(useGameStore.getState().locale, key, params));
}

/** Walks through a portal, unless this player may not use that door. */
export async function travelThroughPortal(portal: WorldPortal): Promise<void> {
  const destination = portalDestination(
    portal,
    useWorldStore.getState().mapId,
    useGameStore.getState().home,
  );
  if ('refused' in destination) {
    toast(destination.refused, destination.params);
    // An address that failed to load is asked for again, so the next try can work.
    if (!useGameStore.getState().home) void refreshHome();
    return;
  }
  await travelTo(destination.map, destination.entry);
}

/**
 * Fade to black, swap the map, and let the boot gate preload and compile it
 * behind the loading screen. The room socket closes when the HUD unmounts and
 * reconnects to the room of the new map once it is ready.
 */
export async function travelTo(map: MapId, entryId: string): Promise<void> {
  const store = useWorldStore.getState();
  if (store.busy) return;
  store.setBusy(true);
  store.closeShop();

  await coverScreen();

  const entry = getWorldEntry(getWorld(map), entryId);
  store.setRevealPending(true);
  store.setMap(map, entryId);
  resetLocalActionState();
  placeLocalPlayer(entry.position, entry.rotation);
  useBootStore.getState().reset();
}

/** Called by the app once the new map is playable and the HUD is back. */
export function finishTravel(): void {
  const store = useWorldStore.getState();
  if (!store.revealPending) return;
  store.setRevealPending(false);
  uncoverScreen();
  store.setBusy(false);
}

/**
 * Clerk dialog to fitting room: fade to black, then open the full-screen studio
 * (it fades in from black on its own, because a modal dialog sits above the
 * cover). Reduced motion is a cut.
 */
export async function enterFittingRoom(shopId: ShopId): Promise<void> {
  const store = useWorldStore.getState();
  if (store.busy) return;
  store.setBusy(true);

  await coverScreen();
  useWorldStore.getState().openFittingRoom(shopId);
  uncoverScreen();
  await wait(fadeDurationMs());
  useWorldStore.getState().setBusy(false);
}

/**
 * Leave a shop: fade out, ask the server to place us at the shop exit, then
 * fade in. The client never picks the destination. Without a live room
 * (offline or not joined yet) the same world rule runs locally.
 */
export async function leaveShop(shopId: ShopId): Promise<void> {
  const store = useWorldStore.getState();
  if (store.busy) return;
  store.setBusy(true);
  store.closeShop();

  await coverScreen();
  // The fitting room (if it was open) closes behind the black cover.
  store.closeFittingRoom();

  const world = getActiveWorld();
  const outcome = new Promise<'done' | 'error' | 'busy'>((resolve) => {
    const stop = onWorldEvent((event) => {
      if (event.type === 'self-teleport') {
        stop();
        resolve('done');
      } else if (event.type === 'shop-exit-error') {
        stop();
        resolve(event.code === 'action-rate-limited' ? 'busy' : 'error');
      }
    });
    window.setTimeout(() => {
      stop();
      resolve('error');
    }, SHOP_EXIT_TIMEOUT_MS);
  });

  if (roomClient.sendShopExit(shopId)) {
    const result = await outcome;
    if (result === 'error') toast('shop.dialog.tooFar');
    // 'busy': roomClient already toasted the rate limit; no misleading "too far" notice.
  } else {
    const exit = resolveShopExit(world, shopId, localPlayerRuntime.position);
    if (exit.ok) placeLocalPlayer(exit.position, exit.rotation);
    else toast('shop.dialog.tooFar');
  }

  uncoverScreen();
  await wait(fadeDurationMs());
  useWorldStore.getState().setBusy(false);
}
