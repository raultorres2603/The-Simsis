import {
  AVATAR_OPTION_COUNTS,
  CAREER_IDS,
  CHARACTER_MODELS,
  DRINK_IDS,
  FOOD_IDS,
  HOME_GRID,
  JOB_LEVELS,
  MAX_ASSEMBLY_STEPS,
  MAX_HOME_ITEMS,
  MAX_FRIDGE_DISHES,
  MAX_SERVINGS,
  SERVING_CHOICES,
  PLATE_COUNT,
  ROOM_LIMITS,
  SHOP_IDS,
  STRUCTURE_LAYERS,
  TERRACE,
  getShopItem,
  isHomeStructure,
  type CosmeticSlot,
} from '@the-simsis/game-config';
import {
  ACTION_IDS,
  BATHROOM_ACTS,
  EMOTE_KINDS,
  HOME_ASSEMBLERS,
  HOME_SAVE_ERRORS,
  KITCHEN_ERRORS,
  NEEDS_WIRE_ACTIVITIES,
  PLATE_WASHES,
  RECIPE_IDS,
} from '@the-simsis/game-types';
import type {
  ChatMessage,
  ClientMessage,
  HomeDelivery,
  HomeItem,
  HomeKitchen,
  HomeStructure,
  PlayerState,
  ServerMessage,
  Vec2,
} from '@the-simsis/game-types';
import { z } from 'zod';

const optionIndex = (count: number) =>
  z
    .number()
    .int()
    .min(0)
    .max(count - 1);

export const characterModelSchema = z.enum(CHARACTER_MODELS);

export const avatarAppearanceSchema = z.strictObject({
  characterModel: characterModelSchema.default('remy'),
  skinTone: optionIndex(AVATAR_OPTION_COUNTS.skinTone),
  hairStyle: optionIndex(AVATAR_OPTION_COUNTS.hairStyle),
  hairColor: optionIndex(AVATAR_OPTION_COUNTS.hairColor),
  topColor: optionIndex(AVATAR_OPTION_COUNTS.topColor),
  bottomColor: optionIndex(AVATAR_OPTION_COUNTS.bottomColor),
  shoeColor: optionIndex(AVATAR_OPTION_COUNTS.shoeColor),
  facialHair: optionIndex(AVATAR_OPTION_COUNTS.facialHair).default(0),
  eyeColor: optionIndex(AVATAR_OPTION_COUNTS.eyeColor).default(0),
});

// An id this build does not know shows the default garment; it must not drop the whole message.
const equippedId = (slot: CosmeticSlot) =>
  z
    .string()
    .max(64)
    .nullable()
    .transform((id) => (id !== null && getShopItem(id)?.slot === slot ? id : null));

/** TASK-060: what a player wears, as broadcast by the server. */
export const equipmentSchema = z.strictObject({
  top: equippedId('top'),
  bottom: equippedId('bottom'),
  shoes: equippedId('shoes'),
  head: equippedId('head'),
  face: equippedId('face'),
  bag: equippedId('bag'),
  // TASK-062 slots: a server of the previous build does not send them.
  neck: equippedId('neck').default(null),
  ears: equippedId('ears').default(null),
  hands: equippedId('hands').default(null),
  hairColor: equippedId('hairColor'),
  hairStyle: equippedId('hairStyle'),
});

export const displayNameSchema = z
  .string()
  .trim()
  .min(ROOM_LIMITS.minNameLength)
  .max(ROOM_LIMITS.maxNameLength)
  .regex(/^[\p{L}\p{N} ._-]+$/u, 'Display name contains unsupported characters');

export const chatTextSchema = z.string().trim().min(1).max(ROOM_LIMITS.maxChatLength);

export const positionSchema = z.strictObject({
  x: z.number().finite().min(-1000).max(1000),
  z: z.number().finite().min(-1000).max(1000),
});

export const joinMessageSchema = z.strictObject({
  type: z.literal('join'),
  protocolVersion: z.number().int().positive(),
  name: displayNameSchema,
  appearance: avatarAppearanceSchema,
  /** Additive v2 field: named arrival point of the room's map. */
  entry: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
});

export const moveMessageSchema = z.strictObject({
  type: z.literal('move'),
  position: positionSchema,
  rotation: z.number().finite(),
  moving: z.boolean(),
  /** Additive, optional: old clients omit it, server treats it as false. */
  running: z.boolean().optional(),
});

export const profileMessageSchema = z.strictObject({
  type: z.literal('profile'),
  name: displayNameSchema,
  appearance: avatarAppearanceSchema,
});

export const chatMessageSchema = z.strictObject({
  type: z.literal('chat'),
  text: chatTextSchema,
});

export const pingMessageSchema = z.strictObject({
  type: z.literal('ping'),
  timestamp: z.number().finite(),
});

export const emoteKindSchema = z.enum(EMOTE_KINDS);

export const emoteMessageSchema = z.strictObject({
  type: z.literal('emote'),
  emote: emoteKindSchema,
});

export const actionIdSchema = z.enum(ACTION_IDS);

export const actionMessageSchema = z.strictObject({
  type: z.literal('action'),
  actionId: actionIdSchema,
  objectId: z.string().min(1).max(64).optional(),
  seatIndex: z.number().int().min(0).max(15).optional(),
  /** v3: receipt id of a held drink or food; only a lookup key, never proof. */
  orderId: z.uuid().optional(),
});

export const shopExitMessageSchema = z.strictObject({
  type: z.literal('shop-exit'),
  shopId: z.enum(SHOP_IDS),
});

export const equipmentChangedMessageSchema = z.strictObject({
  type: z.literal('equipment-changed'),
});

/** TASK-076: cells of the home grid and, since TASK-086, of the terrace. Whether the piece fits there is the layout's business. */
export const homePlacementSchema = z.strictObject({
  x: z
    .number()
    .int()
    .min(TERRACE.minX)
    .max(HOME_GRID.columns - 1),
  z: z
    .number()
    .int()
    .min(0)
    .max(HOME_GRID.rows - 1),
  rotation: z.number().int().min(0).max(3),
});

const skuSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);
const revisionSchema = z.number().int().min(0).max(2_147_483_647);
const coinsSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

const assemblyStepSchema = z.number().int().min(0).max(MAX_ASSEMBLY_STEPS);

/** TASK-084: who puts a piece together, and how far the player got. */
export const homeAssemblySchema = z.strictObject({
  by: z.enum(HOME_ASSEMBLERS),
  done: assemblyStepSchema,
});

export const homeItemSchema = z.strictObject({
  id: z.uuid(),
  sku: skuSchema,
  at: homePlacementSchema.nullable(),
  paidCoins: coinsSchema.nullable(),
  assembly: homeAssemblySchema.nullish(),
});

/** TASK-077: the walls and finishes of a home, and every rule of how they are written. */
export const homeStructureSchema = z
  .strictObject({
    wallsX: z.string().length(STRUCTURE_LAYERS.wallsX),
    wallsZ: z.string().length(STRUCTURE_LAYERS.wallsZ),
    floor: z.string().length(STRUCTURE_LAYERS.floor),
    facesX: z.string().length(STRUCTURE_LAYERS.facesX),
    facesZ: z.string().length(STRUCTURE_LAYERS.facesZ),
  })
  .refine(isHomeStructure);

/** A run-length encoded layer. What it says is the layout's business. */
const encodedLayerSchema = z
  .string()
  .max(ROOM_LIMITS.maxMessageBytes)
  .regex(/^(?:[!-/:-~][0-9]{0,4})+$/)
  .optional();

export const homeSaveMessageSchema = z.strictObject({
  type: z.literal('home-save'),
  requestId: z.uuid(),
  revision: revisionSchema,
  expectedTotal: z.number().int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER),
  changes: z.strictObject({
    moves: z
      .array(z.strictObject({ id: z.uuid(), at: homePlacementSchema.nullable() }))
      .max(MAX_HOME_ITEMS),
    sells: z.array(z.uuid()).max(MAX_HOME_ITEMS),
    buys: z
      .array(z.strictObject({ sku: skuSchema, at: homePlacementSchema.nullable() }))
      .max(MAX_HOME_ITEMS),
    assembly: z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(MAX_HOME_ITEMS - 1),
      )
      .max(MAX_HOME_ITEMS)
      .optional(),
    structure: z
      .strictObject({
        wallsX: encodedLayerSchema,
        wallsZ: encodedLayerSchema,
        floor: encodedLayerSchema,
        facesX: encodedLayerSchema,
        facesZ: encodedLayerSchema,
      })
      .optional(),
  }),
});

export const homeDeliveryOpenMessageSchema = z.strictObject({
  type: z.literal('home-delivery-open'),
});

export const homeAssemblyMessageSchema = z.strictObject({
  type: z.literal('home-assembly'),
  action: z.enum(['start', 'stop']),
  itemId: z.uuid(),
});

export const homeAssemblyCallMessageSchema = z.strictObject({
  type: z.literal('home-assembly-call'),
  requestId: z.uuid(),
  itemId: z.uuid(),
  expectedCoins: coinsSchema,
});

const millisecondsSchema = z
  .number()
  .int()
  .min(-Number.MAX_SAFE_INTEGER)
  .max(Number.MAX_SAFE_INTEGER);

/** TASK-082: the visit of the workers, as the database and the room tell it. */
export const homeDeliverySchema = z.strictObject({
  arrivesInMs: millisecondsSchema,
  elapsedMs: millisecondsSchema.nullable(),
  items: z
    .array(z.strictObject({ id: z.uuid(), readyInMs: millisecondsSchema.nullable() }))
    .min(1)
    .max(MAX_HOME_ITEMS),
});

const recipeIdSchema = z.enum(RECIPE_IDS);
const servingsSchema = z.number().int().min(1).max(MAX_SERVINGS);

/** TASK-087: paying for a recipe, the work, the dishes and the plates. */
export const homeCookStartMessageSchema = z.strictObject({
  type: z.literal('home-cook-start'),
  requestId: z.uuid(),
  recipeId: recipeIdSchema,
  servings: z.literal(SERVING_CHOICES),
  expectedCoins: coinsSchema,
});

export const homeCookMessageSchema = z.strictObject({
  type: z.literal('home-cook'),
  action: z.enum(['resume', 'stop', 'discard']),
});

export const homeFoodMessageSchema = z.strictObject({
  type: z.literal('home-food'),
  action: z.enum(['serve', 'store', 'discard']),
  dishId: z.uuid(),
});

export const homePlateMessageSchema = z.strictObject({
  type: z.literal('home-plate'),
  plateId: z.uuid(),
  how: z.enum(PLATE_WASHES),
});

/** TASK-091: use the toilet, the shower or the bathtub. */
export const bathroomMessageSchema = z.discriminatedUnion('action', [
  z.strictObject({
    type: z.literal('bathroom'),
    action: z.literal('start'),
    itemId: z.string().min(1).max(64),
  }),
  z.strictObject({
    type: z.literal('bathroom'),
    action: z.enum(['finish', 'cancel']),
  }),
]);

/** TASK-087: the kitchen as the database and the room tell it. */
export const homeKitchenSchema = z.strictObject({
  cooking: z
    .strictObject({
      recipeId: recipeIdSchema,
      servings: servingsSchema,
      doneMs: millisecondsSchema.min(0),
      playerId: z.string().min(1).max(64).nullable(),
    })
    .nullable(),
  dishes: z
    .array(
      z.strictObject({
        id: z.uuid(),
        recipeId: recipeIdSchema,
        servings: servingsSchema,
        cookedServings: servingsSchema,
        place: z.enum(['worktop', 'fridge']),
        keepsMs: millisecondsSchema.min(0),
      }),
    )
    // The one on the worktop is not in the fridge.
    .max(MAX_FRIDGE_DISHES + 1),
  plates: z
    .array(
      z.strictObject({
        id: z.uuid(),
        recipeId: recipeIdSchema,
        x: z.number().finite().min(-1000).max(1000),
        z: z.number().finite().min(-1000).max(1000),
      }),
    )
    .max(PLATE_COUNT),
});

export const clientMessageSchema = z.discriminatedUnion('type', [
  joinMessageSchema,
  moveMessageSchema,
  profileMessageSchema,
  chatMessageSchema,
  pingMessageSchema,
  emoteMessageSchema,
  actionMessageSchema,
  shopExitMessageSchema,
  equipmentChangedMessageSchema,
  homeSaveMessageSchema,
  homeDeliveryOpenMessageSchema,
  homeAssemblyMessageSchema,
  homeAssemblyCallMessageSchema,
  homeCookStartMessageSchema,
  homeCookMessageSchema,
  homeFoodMessageSchema,
  homePlateMessageSchema,
  bathroomMessageSchema,
]);

export const playerStateSchema = z.strictObject({
  id: z.string().min(1).max(64),
  name: displayNameSchema,
  appearance: avatarAppearanceSchema,
  position: positionSchema,
  rotation: z.number().finite(),
  moving: z.boolean(),
  equipment: equipmentSchema.optional(),
});

export const chatEntrySchema = z.strictObject({
  id: z.string().min(1).max(64),
  playerId: z.string().min(1).max(64),
  author: displayNameSchema,
  text: chatTextSchema,
  sentAt: z.number().finite(),
});

const needValueSchema = z.number().finite().min(0).max(100);

export const needsSnapshotSchema = z.strictObject({
  hunger: needValueSchema,
  thirst: needValueSchema,
  energy: needValueSchema,
  bladder: needValueSchema,
  hygiene: needValueSchema,
});

export const needsServerMessageSchema = z.strictObject({
  type: z.literal('needs'),
  needs: needsSnapshotSchema.nullable(),
  activity: z.enum(NEEDS_WIRE_ACTIVITIES),
  at: z.number().int().positive(),
});

const jobLevelSchema = z.number().int().min(1).max(JOB_LEVELS.length);

export const payslipServerMessageSchema = z.strictObject({
  type: z.literal('payslip'),
  careerId: z.enum(CAREER_IDS),
  level: jobLevelSchema,
  netCoins: coinsSchema,
  rentCoins: coinsSchema,
  coinsAfter: coinsSchema,
});

export const serverMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('welcome'),
    selfId: z.string().min(1).max(64),
    roomId: z.string().min(1).max(80),
    players: z.array(playerStateSchema).max(ROOM_LIMITS.maxPlayers),
  }),
  z.strictObject({
    type: z.literal('player-joined'),
    player: playerStateSchema,
  }),
  z.strictObject({
    type: z.literal('player-left'),
    playerId: z.string().min(1).max(64),
  }),
  z.strictObject({
    type: z.literal('player-moved'),
    playerId: z.string().min(1).max(64),
    position: positionSchema,
    rotation: z.number().finite(),
    moving: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('player-profile'),
    playerId: z.string().min(1).max(64),
    name: displayNameSchema,
    appearance: avatarAppearanceSchema,
  }),
  z.strictObject({
    type: z.literal('player-equipment'),
    playerId: z.string().min(1).max(64),
    equipment: equipmentSchema,
  }),
  z.strictObject({
    type: z.literal('player-emote'),
    playerId: z.string().min(1).max(64),
    emote: emoteKindSchema,
    at: z.number().int().positive(),
  }),
  z.strictObject({
    type: z.literal('player-action'),
    playerId: z.string().min(1).max(64),
    actionId: actionIdSchema,
    objectId: z.string().min(1).max(64).optional(),
    seatIndex: z.number().int().min(0).max(15).optional(),
    itemId: z.enum([...DRINK_IDS, ...FOOD_IDS, ...RECIPE_IDS]).optional(),
    at: z.number().int().positive(),
  }),
  z.strictObject({
    type: z.literal('chat'),
    message: chatEntrySchema,
  }),
  z.strictObject({
    type: z.literal('pong'),
    timestamp: z.number().finite(),
  }),
  needsServerMessageSchema,
  payslipServerMessageSchema,
  z.strictObject({
    type: z.literal('home-saved'),
    requestId: z.uuid(),
    revision: revisionSchema,
    coinsAfter: coinsSchema,
    items: z.array(homeItemSchema).max(MAX_HOME_ITEMS),
    structure: homeStructureSchema,
    delivery: homeDeliverySchema.nullable(),
  }),
  z.strictObject({
    type: z.literal('home-delivery'),
    delivery: homeDeliverySchema,
  }),
  z.strictObject({
    type: z.literal('home-assembly'),
    itemId: z.uuid(),
    done: assemblyStepSchema,
    playerId: z.string().min(1).max(64).nullable(),
    elapsedMs: millisecondsSchema,
  }),
  z.strictObject({
    type: z.literal('home-kitchen'),
    kitchen: homeKitchenSchema,
    paid: z.strictObject({ requestId: z.uuid(), coinsAfter: coinsSchema }).optional(),
  }),
  z.strictObject({
    type: z.literal('home-serving'),
    orderId: z.uuid(),
    recipeId: recipeIdSchema,
  }),
  z.strictObject({
    type: z.literal('home-kitchen-rejected'),
    requestId: z.uuid().optional(),
    code: z.enum(KITCHEN_ERRORS),
  }),
  z.strictObject({
    type: z.literal('bathroom'),
    playerId: z.string().min(1).max(64),
    visit: z
      .strictObject({
        itemId: z.string().min(1).max(64),
        act: z.enum(BATHROOM_ACTS),
        from: positionSchema,
        heading: z.number().finite(),
        elapsedMs: millisecondsSchema.nullable(),
      })
      .nullable(),
  }),
  z.strictObject({
    type: z.literal('bed'),
    playerId: z.string().min(1).max(64),
    visit: z
      .strictObject({
        objectId: z.string().min(1).max(64),
        seatIndex: z.number().int().min(0).max(8),
        from: positionSchema,
        heading: z.number().finite(),
        clothes: z.strictObject({
          x: z.number().finite(),
          y: z.number().finite(),
          z: z.number().finite(),
          rotation: z.number().finite(),
          isHung: z.boolean(),
          stand: positionSchema,
          isOnlyShoes: z.boolean(),
        }),
        elapsedMs: millisecondsSchema,
        leavesAtMs: millisecondsSchema.nullable(),
      })
      .nullable(),
  }),
  z.strictObject({
    type: z.literal('home-save-rejected'),
    requestId: z.uuid(),
    code: z.enum(HOME_SAVE_ERRORS),
  }),
  z.strictObject({
    type: z.literal('home-layout'),
    revision: revisionSchema,
  }),
  z.strictObject({
    type: z.literal('error'),
    code: z.string().min(1).max(64),
    message: z.string().min(1).max(300),
  }),
]);

/** Safely parses untrusted WebSocket input. Returns null instead of throwing. */
export function parseClientMessage(input: unknown): ClientMessage | null {
  const result = clientMessageSchema.safeParse(input);
  return result.success ? result.data : null;
}

/** Safely parses untrusted server output on the client. */
export function parseServerMessage(input: unknown): ServerMessage | null {
  const result = serverMessageSchema.safeParse(input);
  return result.success ? result.data : null;
}

/** Safely parses the pieces of a home as the database returns them. */
export function parseHomeItems(input: unknown): HomeItem[] | null {
  const result = z.array(homeItemSchema).safeParse(input);
  return result.success ? result.data : null;
}

/** Safely parses the walls and finishes of a home as the database returns them. */
export function parseHomeStructure(input: unknown): HomeStructure | null {
  const result = homeStructureSchema.safeParse(input);
  return result.success ? result.data : null;
}

/** Safely parses a visit of the workers. `undefined` when it makes no sense; there may be none. */
export function parseHomeDelivery(input: unknown): HomeDelivery | null | undefined {
  const result = homeDeliverySchema.nullable().safeParse(input);
  return result.success ? result.data : undefined;
}

/** Safely parses the kitchen of a home as the database returns it. */
export function parseHomeKitchen(input: unknown): HomeKitchen | null {
  const result = homeKitchenSchema.safeParse(input);
  return result.success ? result.data : null;
}

export function isVec2(value: unknown): value is Vec2 {
  return positionSchema.safeParse(value).success;
}

export type ValidatedChatMessage = ChatMessage;
export type ValidatedPlayerState = PlayerState;
