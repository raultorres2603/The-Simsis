export interface Vec2 {
  x: number;
  z: number;
}

export type CharacterModel = 'remy' | 'kate';

/** Server-owned account balances. The browser only ever reads these. */
export interface WalletBalance {
  coins: number;
  gems: number;
}

/**
 * Indexes into the shared palettes exported by `@the-simsis/game-config`.
 * Keeping appearance as numbers makes the network payload small and lets the
 * server validate ranges without accepting arbitrary strings. The preset union
 * is a closed enum so the renderer never builds an asset path from user input.
 */
export interface AvatarAppearance {
  characterModel: CharacterModel;
  skinTone: number;
  hairStyle: number;
  hairColor: number;
  topColor: number;
  bottomColor: number;
  shoeColor: number;
  /** TASK-060: 0 none, 1 stubble, 2 moustache, 3 beard. Absent in old saves means none. */
  facialHair?: number;
  /** TASK-062: iris palette index. Absent in old saves means brown (0). */
  eyeColor?: number;
}

/**
 * Equipped shop item ids per cosmetic slot (TASK-060). Slot names mirror `COSMETIC_SLOTS` of
 * `@the-simsis/game-config`, which this package cannot import.
 */
export type PlayerEquipment = Record<
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'head'
  | 'face'
  | 'bag'
  | 'neck'
  | 'ears'
  | 'hands'
  | 'hairColor'
  | 'hairStyle',
  string | null
>;

export interface PlayerState {
  id: string;
  name: string;
  appearance: AvatarAppearance;
  position: Vec2;
  rotation: number;
  moving: boolean;
  /** TASK-060: read by the server from the account's stored equipment; absent for guests. */
  equipment?: PlayerEquipment;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  author: string;
  text: string;
  sentAt: number;
}

export type ClientMessage =
  | {
      type: 'join';
      protocolVersion: number;
      name: string;
      appearance: AvatarAppearance;
      /**
       * Named arrival point of the room's map (v2). The server resolves the
       * coordinates itself; an unknown id falls back to the map default.
       */
      entry?: string;
    }
  | {
      type: 'move';
      position: Vec2;
      rotation: number;
      moving: boolean;
      /**
       * Optional flag indicating that the client goes faster than a walk (double-click or Shift).
       * When true, the server clamps step length to JOG_SPEED instead of WALK_SPEED.
       * Old clients omit this field; the server treats it as false.
       */
      running?: boolean;
    }
  | {
      type: 'profile';
      name: string;
      appearance: AvatarAppearance;
    }
  | {
      type: 'chat';
      text: string;
    }
  | {
      type: 'ping';
      timestamp: number;
    }
  | {
      type: 'emote';
      emote: EmoteKind;
    }
  | ActionClientMessage
  | ShopExitClientMessage
  | EquipmentChangedClientMessage
  | HomeSaveClientMessage
  | HomeDeliveryOpenClientMessage
  | HomeAssemblyClientMessage
  | HomeAssemblyCallClientMessage
  | HomeCookStartClientMessage
  | HomeCookClientMessage
  | HomeFoodClientMessage
  | HomePlateClientMessage
  | BathroomClientMessage;

/**
 * Leave a shop (v2). The client names the shop only; the server checks the
 * player is at its counter and picks the landing spot, then answers with a
 * `player-moved` broadcast that includes the sender.
 */
export interface ShopExitClientMessage {
  type: 'shop-exit';
  shopId: string;
}

/** TASK-060: the account's equipment changed. No item ids: the server reads them itself. */
export interface EquipmentChangedClientMessage {
  type: 'equipment-changed';
}

/**
 * Whole cells of the home grid, from the corner with the lowest x and z, and quarter turns. On the
 * terrace `x` is negative.
 */
export interface HomePlacement {
  /** Cell of the footprint's corner with the lowest x and z, after the turn. */
  readonly x: number;
  readonly z: number;
  /** The front looks to +z, +x, -z and -x for 0, 1, 2 and 3. */
  readonly rotation: number;
}

/**
 * Who puts a piece of furniture together (TASK-084): the player, the workers who bring it, or workers
 * called later for a box that was already at home.
 */
export const HOME_ASSEMBLERS = ['player', 'workers', 'called-workers'] as const;
export type HomeAssembler = (typeof HOME_ASSEMBLERS)[number];

/** A piece that comes in parts. */
export interface HomeAssembly {
  readonly by: HomeAssembler;
  /** Steps the player has finished. Workers go on from there. */
  readonly done: number;
}

/** A piece of furniture of one home (TASK-076). */
export interface HomeItem {
  readonly id: string;
  readonly sku: string;
  /** `null` while the piece is stored. */
  readonly at: HomePlacement | null;
  /** Price paid in coins; `null` for what the landlord left, which cannot be sold. */
  readonly paidCoins: number | null;
  /** Null or absent once the player has put it together, and for what comes whole (TASK-084). */
  readonly assembly?: HomeAssembly | null | undefined;
}

/**
 * The inner walls and the finishes of a home (TASK-077). Each layer is a string of fixed length with
 * one character per cell, or per edge between two cells; `homeStructure.ts` gives their order.
 */
export interface HomeStructure {
  /** Edges that run along x: `.` nothing, `w` wall, `D` the first cell of a door and `d` the rest. */
  readonly wallsX: string;
  /** Edges that run along z. */
  readonly wallsZ: string;
  /** Finish code of each cell. */
  readonly floor: string;
  /** Finish of the wall beside each cell that runs along x, and along z; `.` without a wall. */
  readonly facesX: string;
  readonly facesZ: string;
}

/** What one save of the home editor asks for. */
export interface HomeChanges {
  readonly moves: readonly { readonly id: string; readonly at: HomePlacement | null }[];
  /** Ids of the pieces sold. */
  readonly sells: readonly string[];
  readonly buys: readonly { readonly sku: string; readonly at: HomePlacement | null }[];
  /** Which of `buys`, from 0, the workers put together, for a fee (TASK-084). */
  readonly assembly?: readonly number[] | undefined;
  /** The layers that change, whole and run-length encoded: `a12b3` is twelve `a` and three `b`. */
  readonly structure?: Partial<HomeStructure> | undefined;
}

/**
 * v9 (TASK-076): pay for the changes of the home editor. The room checks the layout and the database
 * the ownership and the prices; `expectedTotal` is only a guard. A retry repeats the `requestId`.
 */
export interface HomeSaveClientMessage {
  type: 'home-save';
  requestId: string;
  /** The layout the changes were made on. */
  revision: number;
  expectedTotal: number;
  changes: HomeChanges;
}

/**
 * v12 (TASK-082): open the front door to the workers. The room knows what is on order and works out
 * how long it takes.
 */
export interface HomeDeliveryOpenClientMessage {
  type: 'home-delivery-open';
}

/**
 * v13 (TASK-084): the player starts to put together the box they stand by, or stops. The room keeps the
 * clock and counts the steps: the browser only says when it stops.
 */
export interface HomeAssemblyClientMessage {
  type: 'home-assembly';
  action: 'start' | 'stop';
  itemId: string;
}

/**
 * v13 (TASK-084): pay workers to finish a box that is at home. The database knows the fee;
 * `expectedCoins` is only a guard. A retry repeats the `requestId`. Answered as a `home-save`.
 */
export interface HomeAssemblyCallClientMessage {
  type: 'home-assembly-call';
  requestId: string;
  itemId: string;
  expectedCoins: number;
}

/** What can be cooked at home (TASK-087). `recipes.ts` in the game config says how. */
export const RECIPE_IDS = [
  'ham-baguette',
  'garden-salad',
  'potato-omelette',
  'tomato-pasta',
  'grilled-salmon',
  'roast-chicken',
  'vegetable-lasagna',
  'margherita-pizza',
] as const;
export type RecipeId = (typeof RECIPE_IDS)[number];

/** Something cooked at home, with what is left of it (TASK-087). */
export interface HomeDish {
  readonly id: string;
  readonly recipeId: RecipeId;
  readonly servings: number;
  /** How many it was made with. */
  readonly cookedServings: number;
  /** On the worktop until it is stored. There is at most one. */
  readonly place: 'worktop' | 'fridge';
  /** Until it goes off, in milliseconds connected; 0 when it has. */
  readonly keepsMs: number;
}

/** A dirty plate, where it was eaten from. How high depends on the furniture that is there. */
export interface HomePlate {
  readonly id: string;
  readonly recipeId: RecipeId;
  readonly x: number;
  readonly z: number;
}

/** A dish that is paid and not done yet. */
export interface HomeCooking {
  readonly recipeId: RecipeId;
  readonly servings: number;
  /** Milliseconds of work done, up to now. */
  readonly doneMs: number;
  /** Who is at it, or null while nobody is. */
  readonly playerId: string | null;
}

/** Everything about the kitchen of a home that is not furniture (TASK-087). */
export interface HomeKitchen {
  readonly cooking: HomeCooking | null;
  readonly dishes: readonly HomeDish[];
  readonly plates: readonly HomePlate[];
}

/**
 * v15 (TASK-087): pay for the ingredients of a recipe. The database knows the price; `expectedCoins` is
 * only a guard. A retry repeats the `requestId`. The work begins with `home-cook`.
 */
export interface HomeCookStartClientMessage {
  type: 'home-cook-start';
  requestId: string;
  recipeId: RecipeId;
  servings: number;
  expectedCoins: number;
}

/**
 * v15 (TASK-087): begin or go on with the dish that is paid, stop, or throw it away. The room keeps the
 * clock.
 */
export interface HomeCookClientMessage {
  type: 'home-cook';
  action: 'resume' | 'stop' | 'discard';
}

/** v15 (TASK-087): take a serving of a dish, put it in the fridge or throw it away. */
export interface HomeFoodClientMessage {
  type: 'home-food';
  action: 'serve' | 'store' | 'discard';
  dishId: string;
}

export const PLATE_WASHES = ['sink', 'dishwasher'] as const;
export type PlateWash = (typeof PLATE_WASHES)[number];

/** v15 (TASK-087): a dirty plate has been washed up, or put in the dishwasher. */
export interface HomePlateClientMessage {
  type: 'home-plate';
  plateId: string;
  how: PlateWash;
}

/** What somebody does in a bathroom (TASK-091). The room picks it: the browser only says where. */
export const BATHROOM_ACTS = ['pee-standing', 'pee-seated', 'poo', 'shower', 'bath'] as const;
export type BathroomAct = (typeof BATHROOM_ACTS)[number];

/** Somebody using a toilet, a shower or a bathtub. Every browser works the rest out from this. */
export interface BathroomVisit {
  readonly itemId: string;
  readonly act: BathroomAct;
  /** Where the character stood when it was asked for. */
  readonly from: Vec2;
  readonly heading: number;
  /** Since it began, or null while the others are still leaving the room. */
  readonly elapsedMs: number | null;
}

/**
 * v16 (TASK-091): use the piece the character stands by. `finish` ends the washing before its time, or says
 * that it has been seen to its end; the clothes are always put on again.
 */
export type BathroomClientMessage =
  | { type: 'bathroom'; action: 'start'; itemId: string }
  | { type: 'bathroom'; action: 'finish' | 'cancel' };

/** Where what somebody takes off to sleep waits, and from where it is left and taken (TASK-098). */
export interface BedClothes extends Vec2 {
  readonly y: number;
  readonly rotation: number;
  /** On a hook, or folded on something. */
  readonly isHung: boolean;
  readonly stand: Vec2;
  /** In a public place nobody changes into pyjamas. */
  readonly isOnlyShoes: boolean;
}

/** Somebody going to bed, asleep or getting up. Every browser works the rest out from this. */
export interface BedVisit {
  readonly objectId: string;
  readonly seatIndex: number;
  /** Where the character stood when it was asked for. */
  readonly from: Vec2;
  readonly heading: number;
  readonly clothes: BedClothes;
  readonly elapsedMs: number;
  /** When they were asked to get up, since it began, or null until then. */
  readonly leavesAtMs: number | null;
}

/** v17 (TASK-098): somebody in a bed, or `null` when they have got up. */
export interface BedServerMessage {
  type: 'bed';
  playerId: string;
  visit: BedVisit | null;
}

/** The visit of the workers who bring what was bought, in milliseconds from now (TASK-082). */
export interface HomeDelivery {
  readonly arrivesInMs: number;
  /** Since the player opened the door; `null` until then. */
  readonly elapsedMs: number | null;
  /** What the visit brings. `readyInMs` is null until the door is open, and negative once installed. */
  readonly items: readonly { readonly id: string; readonly readyInMs: number | null }[];
}

export type ServerMessage =
  | {
      type: 'welcome';
      selfId: string;
      roomId: string;
      players: PlayerState[];
    }
  | {
      type: 'player-joined';
      player: PlayerState;
    }
  | {
      type: 'player-left';
      playerId: string;
    }
  | {
      type: 'player-moved';
      playerId: string;
      position: Vec2;
      rotation: number;
      moving: boolean;
    }
  | {
      type: 'player-profile';
      playerId: string;
      name: string;
      appearance: AvatarAppearance;
    }
  | {
      type: 'player-equipment';
      playerId: string;
      equipment: PlayerEquipment;
    }
  | {
      type: 'player-emote';
      playerId: string;
      emote: EmoteKind;
      at: number;
    }
  | PlayerActionMessage
  | {
      type: 'chat';
      message: ChatMessage;
    }
  | {
      type: 'pong';
      timestamp: number;
    }
  | NeedsServerMessage
  | PayslipServerMessage
  | HomeSavedServerMessage
  | HomeSaveRejectedServerMessage
  | HomeLayoutServerMessage
  | HomeDeliveryServerMessage
  | HomeAssemblyServerMessage
  | HomeKitchenServerMessage
  | HomeServingServerMessage
  | HomeKitchenRejectedServerMessage
  | BathroomServerMessage
  | BedServerMessage
  | {
      type: 'error';
      code: string;
      message: string;
    };

/** Wire shape of the needs, each in [0, 100]. */
export interface NeedsSnapshotValues {
  hunger: number;
  thirst: number;
  energy: number;
  /** v16 (TASK-091). */
  bladder: number;
  hygiene: number;
}

export const NEEDS_WIRE_ACTIVITIES = ['none', 'sitting', 'sleeping'] as const;
export type NeedsWireActivity = (typeof NEEDS_WIRE_ACTIVITIES)[number];

/**
 * v3 (TASK-055): the owner's needs. Sent only to the socket it describes, never broadcast.
 * `needs: null` means needs are unavailable for this session (a guest, or a server without
 * persistence). `at` is the server time the values describe; the browser may interpolate from it
 * for display but never sends values back.
 */
export interface NeedsServerMessage {
  type: 'needs';
  needs: NeedsSnapshotValues | null;
  activity: NeedsWireActivity;
  at: number;
}

/**
 * v7 (TASK-071): a completed month of work. Sent only to the socket whose check completed it, after
 * the database paid. Amounts are in coins (euro cents).
 */
export interface PayslipServerMessage {
  type: 'payslip';
  careerId: string;
  /** Position held during the month. */
  level: number;
  /** The salary, before the rent. */
  netCoins: number;
  /** v8 (TASK-073): rent taken from this payslip; 0 without a rented home. */
  rentCoins: number;
  coinsAfter: number;
}

/** v9 (TASK-076): the answer to `home-save`, only to the socket that sent it. */
export interface HomeSavedServerMessage {
  type: 'home-saved';
  requestId: string;
  revision: number;
  coinsAfter: number;
  items: HomeItem[];
  /** v10 (TASK-077). */
  structure: HomeStructure;
  /** v12 (TASK-082): `null` when nothing is on order. */
  delivery: HomeDelivery | null;
}

export const HOME_SAVE_ERRORS = [
  'unavailable',
  'invalid-layout',
  'stale-layout',
  'price-changed',
  'insufficient-funds',
  'seated',
  'rate-limited',
  'delivery-running',
] as const;
export type HomeSaveError = (typeof HOME_SAVE_ERRORS)[number];

export interface HomeSaveRejectedServerMessage {
  type: 'home-save-rejected';
  requestId: string;
  code: HomeSaveError;
}

/** v9 (TASK-076): the layout this room walks by. A browser that shows another one reads it again. */
export interface HomeLayoutServerMessage {
  type: 'home-layout';
  revision: number;
}

/** v12 (TASK-082): the player has opened the door and the work begins. To every window of the home. */
export interface HomeDeliveryServerMessage {
  type: 'home-delivery';
  delivery: HomeDelivery;
}

/** v13 (TASK-084): how far the player has got with a box. To every window of the home. */
export interface HomeAssemblyServerMessage {
  type: 'home-assembly';
  itemId: string;
  /** Steps finished; all of them when the piece can be used. */
  done: number;
  /** Who is at it, or null when nobody is. */
  playerId: string | null;
  /** Since the step after `done` began. */
  elapsedMs: number;
}

/** v15 (TASK-087): the whole kitchen, on entering and after each change. To every window of the home. */
export interface HomeKitchenServerMessage {
  type: 'home-kitchen';
  kitchen: HomeKitchen;
  /** Only to who paid, with the balance after it. */
  paid?: { readonly requestId: string; readonly coinsAfter: number } | undefined;
}

/** v15 (TASK-087): a serving for who asked: a receipt to eat it, as the ones of the cafés. */
export interface HomeServingServerMessage {
  type: 'home-serving';
  orderId: string;
  recipeId: RecipeId;
}

/** v16 (TASK-091): what a player does in a bathroom, or null when they have ended. To everybody in the room. */
export interface BathroomServerMessage {
  type: 'bathroom';
  playerId: string;
  visit: BathroomVisit | null;
}

export const KITCHEN_ERRORS = [
  'unavailable',
  'rate-limited',
  'price-changed',
  'insufficient-funds',
  /** The piece of furniture is not there, or cannot be used. */
  'missing-furniture',
  /** Another dish is being cooked, or waits on the worktop. */
  'busy',
  'fridge-full',
  'gone-off',
  'no-plates',
  /** The dish or the plate is not there any more. */
  'gone',
] as const;
export type KitchenError = (typeof KITCHEN_ERRORS)[number];

export interface HomeKitchenRejectedServerMessage {
  type: 'home-kitchen-rejected';
  /** Of the payment that was refused, if it was one. */
  requestId?: string | undefined;
  code: KitchenError;
}

export type ConnectionStatus = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'error';

export interface RoomSnapshot {
  roomId: string;
  selfId: string;
  players: PlayerState[];
}

/**
 * v2 (TASK-040): multi-map rooms. Adds `join.entry` and `shop-exit`, and a
 * `player-moved` addressed to the sender is an authoritative teleport.
 *
 * v3 (TASK-055): needs. Adds the owner-only `needs` message, the `sleep`, `eat`
 * and `drink` actions and `action.orderId`. A v2 browser cannot render or send
 * any of them, so the version is bumped and a stale tab reloads.
 *
 * v4 (TASK-060): adds `equipment-changed`, `player-equipment` and `PlayerState.equipment`.
 *
 * v5 (TASK-062): adds `appearance.eyeColor`, the `neck`, `ears` and `hands` slots and more hair
 * indexes. A v4 browser rejects all of them, so a stale tab reloads.
 *
 * v6 (TASK-070): adds the `dine` action and `player-action.itemId`. A v5 browser rejects both.
 *
 * v7 (TASK-071): adds the owner-only `payslip` message, and coins become euro cents. A v6 browser
 * would show the balance a hundred times too high and offer old prices, so a stale tab reloads.
 *
 * v8 (TASK-072, TASK-073): `payslip` loses `newLevel`, because promotions are bought with gems, and
 * gains `rentCoins`. Adds the `street` and `house` rooms.
 *
 * v9 (TASK-076): every home has its own furniture. Adds `home-save`, `home-saved`,
 * `home-save-rejected` and `home-layout`. A v8 browser would walk through what it does not draw.
 *
 * v10 (TASK-077): every home has its own walls. Adds `structure` to `home-save` and `home-saved`.
 *
 * v12 (TASK-082): workers bring what is bought. Adds `home-delivery-open`, `home-delivery` and
 * `delivery` in `home-saved`, which a v11 browser refuses.
 *
 * v13 (TASK-084): furniture is put together. Adds `home-assembly` both ways, `home-assembly-call`,
 * `assembly` in `home-save` and in the pieces, which a v12 browser refuses.
 *
 * v14 (TASK-086): furniture on the terrace, at negative `x`, which a v13 browser refuses.
 *
 * v15 (TASK-087): cooking and washing up at home. Adds `home-cook-start`, `home-cook`, `home-food`,
 * `home-plate`, `home-kitchen`, `home-serving` and `home-kitchen-rejected`, and recipes as `itemId` of a
 * meal, which a v14 browser refuses.
 *
 * v16 (TASK-091): toilets, showers and bathtubs. Adds `bathroom` both ways and the needs `bladder` and
 * `hygiene`, which a v15 browser refuses.
 *
 * v17 (TASK-098): going to bed and getting up take time. Adds `bed`, which a v16 browser refuses, and
 * `sleep` no longer answers with `player-action`.
 */
export const PROTOCOL_VERSION = 17;

export const EMOTE_KINDS = ['wave'] as const;
export type EmoteKind = (typeof EMOTE_KINDS)[number];

export interface CharacterEmoteTrigger {
  readonly emote: EmoteKind;
  readonly revision: number;
  /** Client observation time; not serialized or used by the server. */
  readonly receivedAt: number;
}

/**
 * Interactions advertised by world objects and executed by the action system.
 * Shared by the browser, the validation schemas, and the Durable Object so an
 * unknown id is rejected before it reaches the room.
 */
export const ACTION_IDS = [
  'sit',
  'stand',
  'talk',
  'wave',
  'cheer',
  'clap',
  'sleep',
  'eat',
  'drink',
  'dine',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** Additive v1 client message: request an interaction or leave a seat. */
export interface ActionClientMessage {
  type: 'action';
  actionId: ActionId;
  objectId?: string;
  seatIndex?: number;
  /**
   * v3: receipt id of the held drink or food for `drink` / `eat`. The server
   * checks ownership, expiry and single use in the database; the id alone
   * proves nothing and is never broadcast.
   */
  orderId?: string;
}

/** Additive v1 server broadcast of an accepted interaction. */
export interface PlayerActionMessage {
  type: 'player-action';
  playerId: string;
  actionId: ActionId;
  objectId?: string;
  seatIndex?: number;
  /** v6: item of a confirmed `eat` or `drink`, read by the server from the consumed receipt. */
  itemId?: string;
  at: number;
}
