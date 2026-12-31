import type { CafeId, DrinkId, FoodId, MapId, RecipeId, ShopId } from '@the-simsis/game-config';
import { create } from 'zustand';
import { resolveBootMapId } from '../game/maps/registry';
import type { Assembling, AssemblyCall } from '../home/homeAssembly';
import type { DeliveryView } from '../home/homeDelivery';
import type { HomeEditor } from '../home/homeEditor';
import type { CookOrder, KitchenView } from '../home/homeKitchen';
import type { Modesty } from '../game/scene/modesty/modesty';
import type { BathroomViews } from '../game/world/bathroom';
import type { BedViews } from '../game/world/bed';
import type { HomeActivity } from '../game/world/homeActivity';

/**
 * A café item in the local avatar's hand (TASK-055). `orderId` is the purchase receipt the room
 * verifies; `status` drives the HUD button: `pending` while the room checks the receipt and
 * `consumed` while the gesture plays before the item disappears.
 */
export type HeldItem =
  | {
      kind: 'drink';
      itemId: DrinkId;
      orderId: string;
      expiresAt: number;
      status: HeldItemStatus;
    }
  | {
      kind: 'food';
      itemId: FoodId | RecipeId;
      orderId: string;
      expiresAt: number;
      status: HeldItemStatus;
    };
export type HeldItemStatus = 'held' | 'pending' | 'consumed';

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
  /** Café whose menu is open, if any. */
  cafeId: CafeId | null;
  /** Café item the local avatar is holding, if any (expires with its receipt). */
  heldItem: HeldItem | null;
  /** Shop whose fitting room is open, if any. The clerk dialog is closed meanwhile. */
  fittingShopId: ShopId | null;
  /** The home editor while it is open (TASK-076); `home/homeEditor.ts` owns it. */
  homeEditor: HomeEditor | null;
  /** What is on order for the home, wherever the player is (TASK-082); see `home/homeDelivery.ts`. */
  delivery: DeliveryView | null;
  /** The box a player is putting together at home (TASK-084); `home/homeAssembly.ts` owns it. */
  assembling: Assembling | null;
  /** The payment to the workers who finish a box, until the room answers. */
  assemblyCall: AssemblyCall | null;
  /** The food and the plates at home (TASK-087); `home/homeKitchen.ts` owns it. Null anywhere else. */
  kitchen: KitchenView | null;
  /** The payment of a recipe, until the room answers. */
  cookOrder: CookOrder | null;
  /** What the character does with the furniture; `game/world/homeActivity.ts` owns it. */
  activity: HomeActivity | null;
  /** Who uses a toilet, a shower or a bathtub, by the id of the player; `game/world/bathroom.ts` owns it. */
  bathrooms: BathroomViews;
  /** Who is in a bed, by the id of the player; `game/world/bed.ts` owns it. */
  beds: BedViews;
  /** What those have off or on for the night; the scenes write it when it changes. */
  modesty: Readonly<Record<string, Modesty>>;
  /** A fade, travel, or leave is running; new world interactions are ignored. */
  busy: boolean;

  setMap: (mapId: MapId, entryId: string | null) => void;
  setCover: (cover: 'clear' | 'black') => void;
  setRevealPending: (pending: boolean) => void;
  openShop: (shopId: ShopId) => void;
  closeShop: () => void;
  openCafe: (cafeId: CafeId) => void;
  closeCafe: () => void;
  setHeldItem: (item: HeldItem | null) => void;
  openFittingRoom: (shopId: ShopId) => void;
  closeFittingRoom: () => void;
  setHomeEditor: (editor: HomeEditor | null) => void;
  setDelivery: (delivery: DeliveryView | null) => void;
  setAssembling: (assembling: Assembling | null) => void;
  setAssemblyCall: (call: AssemblyCall | null) => void;
  setKitchen: (kitchen: KitchenView | null) => void;
  setCookOrder: (order: CookOrder | null) => void;
  setActivity: (activity: HomeActivity | null) => void;
  setBathrooms: (bathrooms: BathroomViews) => void;
  setBeds: (beds: BedViews) => void;
  /** Of one player, or of nobody any more. */
  setModesty: (playerId: string | null, modesty?: Modesty | null) => void;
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
  cafeId: null,
  heldItem: null,
  fittingShopId: null,
  homeEditor: null,
  delivery: null,
  assembling: null,
  assemblyCall: null,
  kitchen: null,
  cookOrder: null,
  activity: null,
  bathrooms: {},
  beds: {},
  modesty: {},
  busy: false,

  setMap: (mapId, entryId) =>
    set((state) => ({
      mapId,
      entryId,
      generation: state.generation + 1,
      shopId: null,
      cafeId: null,
      fittingShopId: null,
      homeEditor: null,
      assembling: null,
      kitchen: null,
      cookOrder: null,
      activity: null,
      bathrooms: {},
      beds: {},
      modesty: {},
    })),
  setCover: (cover) => set({ cover }),
  setRevealPending: (revealPending) => set({ revealPending }),
  openShop: (shopId) => set({ shopId }),
  closeShop: () => set({ shopId: null }),
  openCafe: (cafeId) => set({ cafeId }),
  closeCafe: () => set({ cafeId: null }),
  setHeldItem: (heldItem) => set({ heldItem }),
  openFittingRoom: (shopId) => set({ shopId: null, fittingShopId: shopId }),
  closeFittingRoom: () => set({ fittingShopId: null }),
  setHomeEditor: (homeEditor) => set({ homeEditor }),
  setDelivery: (delivery) => set({ delivery }),
  setAssembling: (assembling) => set({ assembling }),
  setAssemblyCall: (assemblyCall) => set({ assemblyCall }),
  setKitchen: (kitchen) => set({ kitchen }),
  setCookOrder: (cookOrder) => set({ cookOrder }),
  setActivity: (activity) => set({ activity }),
  setBathrooms: (bathrooms) => set({ bathrooms }),
  setBeds: (beds) => set({ beds }),
  setModesty: (playerId, modesty = null) =>
    set((state) => {
      if (playerId === null) return { modesty: {} };
      const { [playerId]: _before, ...others } = state.modesty;
      return { modesty: modesty ? { ...others, [playerId]: modesty } : others };
    }),
  setBusy: (busy) => set({ busy }),
}));
