import {
  getWorld,
  getWorldEntry,
  resolveShopExit,
  translate,
  type ShopId,
  type WorldPortal,
} from '@the-simsis/game-config';
import { useBootStore } from '../../boot/bootStore';
import { roomClient } from '../../net/roomClient';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { resetLocalActionState } from '../interactions/localActions';
import { localPlayerRuntime } from '../systems/localPlayer';
import { getActiveWorld } from './activeWorld';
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

function toast(key: Parameters<typeof translate>[1]): void {
  useGameStore.getState().showToast(translate(useGameStore.getState().locale, key));
}

/**
 * Walks through a portal: fade to black, swap the map, and let the boot gate
 * preload and compile it behind the loading screen. The room socket closes
 * when the HUD unmounts and reconnects to `<map>:001` once the map is ready.
 */
export async function travelThroughPortal(portal: WorldPortal): Promise<void> {
  const store = useWorldStore.getState();
  if (store.busy) return;
  store.setBusy(true);
  store.closeShop();

  await coverScreen();

  const target = portal.target;
  const entry = getWorldEntry(getWorld(target.map), target.entry);
  store.setRevealPending(true);
  store.setMap(target.map, target.entry);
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
