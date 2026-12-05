export interface Vec2 {
  x: number;
  z: number;
}

export type CharacterModel = 'remy' | 'kate';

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
    }
  | {
      type: 'move';
      position: Vec2;
      rotation: number;
      moving: boolean;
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
    };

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

export const PROTOCOL_VERSION = 1;
