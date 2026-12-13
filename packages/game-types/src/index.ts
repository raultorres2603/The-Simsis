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
}

export interface PlayerState {
  id: string;
  name: string;
  appearance: AvatarAppearance;
  position: Vec2;
  rotation: number;
  moving: boolean;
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
       * Optional flag indicating the client is running (double-click or sprint input).
       * When true, the server clamps step length to RUN_SPEED instead of PLAYER_SPEED.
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
  | ShopExitClientMessage;

/**
 * Leave a shop (v2). The client names the shop only; the server checks the
 * player is at its counter and picks the landing spot, then answers with a
 * `player-moved` broadcast that includes the sender.
 */
export interface ShopExitClientMessage {
  type: 'shop-exit';
  shopId: string;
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
  | {
      type: 'error';
      code: string;
      message: string;
    };

export type ConnectionStatus = 'offline' | 'connecting' | 'online' | 'reconnecting' | 'error';

export interface RoomSnapshot {
  roomId: string;
  selfId: string;
  players: PlayerState[];
}

/**
 * v2 (TASK-040): multi-map rooms. Adds `join.entry` and `shop-exit`, and a
 * `player-moved` addressed to the sender is an authoritative teleport.
 */
export const PROTOCOL_VERSION = 2;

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
export const ACTION_IDS = ['sit', 'stand', 'talk', 'wave', 'cheer', 'clap'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** Additive v1 client message: request an interaction or leave a seat. */
export interface ActionClientMessage {
  type: 'action';
  actionId: ActionId;
  objectId?: string;
  seatIndex?: number;
}

/** Additive v1 server broadcast of an accepted interaction. */
export interface PlayerActionMessage {
  type: 'player-action';
  playerId: string;
  actionId: ActionId;
  objectId?: string;
  seatIndex?: number;
  at: number;
}
