import type { MapId, ShopId } from '@the-simsis/game-config';
import { create } from 'zustand';
import { resolveBootMapId } from '../game/maps/registry';

/** Which map is loaded, where the player arrives, and what covers the screen. */
interface WorldState {
  mapId: MapId;
  /** Named arrival point; `null` means the map default (first boot). */
  entryId: string | null;
  /** Bumped on every map change so the boot preload and compile run again. */
  generation: number;
  /** Black cover used by map travel and shop exits. */
  cover: 'clear' | 'black';
  /** True while the cover must stay up until the new map is playable. */
  revealPending: boolean;
  /** Shop whose dialog is open, if any. */
  shopId: ShopId | null;
  /** Shop whose fitting room is open, if any. The clerk dialog is closed meanwhile. */
  fittingShopId: ShopId | null;
  /** A fade, travel, or leave is running; new world interactions are ignored. */
  busy: boolean;

  setMap: (mapId: MapId, entryId: string | null) => void;
  setCover: (cover: 'clear' | 'black') => void;
  setRevealPending: (pending: boolean) => void;
  openShop: (shopId: ShopId) => void;
  closeShop: () => void;
  openFittingRoom: (shopId: ShopId) => void;
  closeFittingRoom: () => void;
  setBusy: (busy: boolean) => void;
}

function initialMap(): MapId {
  return resolveBootMapId(typeof window === 'undefined' ? '' : window.location.search);
}

export const useWorldStore = create<WorldState>()((set) => ({
  mapId: initialMap(),
  entryId: null,
  generation: 0,
  cover: 'clear',
  revealPending: false,
  shopId: null,
  fittingShopId: null,
  busy: false,

  setMap: (mapId, entryId) =>
    set((state) => ({
      mapId,
      entryId,
      generation: state.generation + 1,
      shopId: null,
      fittingShopId: null,
    })),
  setCover: (cover) => set({ cover }),
  setRevealPending: (revealPending) => set({ revealPending }),
  openShop: (shopId) => set({ shopId }),
  closeShop: () => set({ shopId: null }),
  openFittingRoom: (shopId) => set({ shopId: null, fittingShopId: shopId }),
  closeFittingRoom: () => set({ fittingShopId: null }),
  setBusy: (busy) => set({ busy }),
}));
