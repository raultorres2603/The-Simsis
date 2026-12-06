import type { ConnectionStatus, EmoteKind, PlayerState } from '@the-simsis/game-types';
import { create } from 'zustand';

export interface PlayerEmoteState {
  emote: EmoteKind;
  at: number;
  revision: number;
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
}

let emoteRevisionCounter = 0;

export const useRoomStore = create<RoomState>()((set) => ({
  status: 'offline',
  selfId: null,
  roomId: null,
  players: [],
  latencyMs: null,
  lastError: null,
  latestEmotes: {},
  emoteRevision: 0,

  setStatus: (status) => set({ status }),
  setWelcome: (selfId, roomId, players) =>
    set({
      status: 'online',
      selfId,
      roomId,
      players,
      lastError: null,
      latestEmotes: {},
    }),
  addPlayer: (player) =>
    set((state) => ({
      players: [...state.players.filter((entry) => entry.id !== player.id), player],
    })),
  removePlayer: (playerId) =>
    set((state) => {
      const next = { ...state.latestEmotes };
      delete next[playerId];
      return {
        players: state.players.filter((entry) => entry.id !== playerId),
        latestEmotes: next,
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
    set({ selfId: null, roomId: null, players: [], latencyMs: null, latestEmotes: {} }),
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
}));
