import type { ActionId, ConnectionStatus, EmoteKind, PlayerState } from '@the-simsis/game-types';
import { create } from 'zustand';

export interface PlayerEmoteState {
  emote: EmoteKind;
  at: number;
  revision: number;
}

export interface PlayerActionState {
  actionId: ActionId;
  objectId?: string;
  seatIndex?: number;
  at: number;
  revision: number;
  /** Seat currently held by this player according to the latest action. */
  seated: { objectId: string; seatIndex: number } | null;
}

interface RoomState {
  status: ConnectionStatus;
  selfId: string | null;
  roomId: string | null;
  players: PlayerState[];
  latencyMs: number | null;
  lastError: string | null;
  latestEmotes: Record<string, PlayerEmoteState>;
  emoteRevision: number;
  latestActions: Record<string, PlayerActionState>;
  actionRevision: number;

  setStatus: (status: ConnectionStatus) => void;
  setWelcome: (selfId: string, roomId: string, players: PlayerState[]) => void;
  addPlayer: (player: PlayerState) => void;
  removePlayer: (playerId: string) => void;
  updatePlayerProfile: (
    playerId: string,
    name: string,
    appearance: PlayerState['appearance'],
  ) => void;
  setLatency: (latencyMs: number | null) => void;
  setError: (code: string | null) => void;
  clearRoster: () => void;
  setPlayerEmote: (playerId: string, emote: EmoteKind, at: number) => void;
  setPlayerAction: (
    playerId: string,
    actionId: ActionId,
    at: number,
    seat?: { objectId: string; seatIndex: number } | null,
  ) => void;
}

let emoteRevisionCounter = 0;
let actionRevisionCounter = 0;

export const useRoomStore = create<RoomState>()((set) => ({
  status: 'offline',
  selfId: null,
  roomId: null,
  players: [],
  latencyMs: null,
  lastError: null,
  latestEmotes: {},
  emoteRevision: 0,
  latestActions: {},
  actionRevision: 0,

  setStatus: (status) => set({ status }),
  setWelcome: (selfId, roomId, players) =>
    set({
      status: 'online',
      selfId,
      roomId,
      players,
      lastError: null,
      latestEmotes: {},
      latestActions: {},
    }),
  addPlayer: (player) =>
    set((state) => ({
      players: [...state.players.filter((entry) => entry.id !== player.id), player],
    })),
  removePlayer: (playerId) =>
    set((state) => {
      const nextEmotes = { ...state.latestEmotes };
      delete nextEmotes[playerId];
      const nextActions = { ...state.latestActions };
      delete nextActions[playerId];
      return {
        players: state.players.filter((entry) => entry.id !== playerId),
        latestEmotes: nextEmotes,
        latestActions: nextActions,
      };
    }),
  updatePlayerProfile: (playerId, name, appearance) =>
    set((state) => ({
      players: state.players.map((player) =>
        player.id === playerId ? { ...player, name, appearance } : player,
      ),
    })),
  setLatency: (latencyMs) => set({ latencyMs }),
  setError: (code) => set({ lastError: code }),
  clearRoster: () =>
    set({
      selfId: null,
      roomId: null,
      players: [],
      latencyMs: null,
      latestEmotes: {},
      latestActions: {},
    }),
  setPlayerEmote: (playerId, emote, at) =>
    set((state) => {
      if (!Number.isFinite(at) || at <= 0) return state;
      const existing = state.latestEmotes[playerId];
      if (existing && at <= existing.at) return state;
      emoteRevisionCounter += 1;
      return {
        emoteRevision: emoteRevisionCounter,
        latestEmotes: {
          ...state.latestEmotes,
          [playerId]: { emote, at, revision: emoteRevisionCounter },
        },
      };
    }),
  setPlayerAction: (playerId, actionId, at, seat) =>
    set((state) => {
      if (!Number.isFinite(at) || at <= 0) return state;
      const existing = state.latestActions[playerId];
      if (existing && at < existing.at) return state;

      let seated = existing?.seated ?? null;
      if (actionId === 'sit') {
        seated = seat ?? existing?.seated ?? null;
      } else if (actionId === 'stand') {
        seated = null;
      }

      const objectId = seat?.objectId ?? existing?.objectId;
      const seatIndex = seat?.seatIndex ?? existing?.seatIndex;
      actionRevisionCounter += 1;
      const entry: PlayerActionState = {
        actionId,
        at,
        revision: actionRevisionCounter,
        seated,
        ...(objectId !== undefined ? { objectId } : {}),
        ...(seatIndex !== undefined ? { seatIndex } : {}),
      };

      return {
        actionRevision: actionRevisionCounter,
        latestActions: {
          ...state.latestActions,
          [playerId]: entry,
        },
      };
    }),
}));
