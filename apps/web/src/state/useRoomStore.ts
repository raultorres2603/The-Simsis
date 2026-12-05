import type { ConnectionStatus, PlayerState } from '@the-simsis/game-types';
import { create } from 'zustand';

interface RoomState {
  status: ConnectionStatus;
  selfId: string | null;
  roomId: string | null;
  players: PlayerState[];
  latencyMs: number | null;
  lastError: string | null;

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
}

export const useRoomStore = create<RoomState>()((set) => ({
  status: 'offline',
  selfId: null,
  roomId: null,
  players: [],
  latencyMs: null,
  lastError: null,

  setStatus: (status) => set({ status }),
  setWelcome: (selfId, roomId, players) =>
    set({
      status: 'online',
      selfId,
      roomId,
      players,
      lastError: null,
    }),
  addPlayer: (player) =>
    set((state) => ({
      players: [...state.players.filter((entry) => entry.id !== player.id), player],
    })),
  removePlayer: (playerId) =>
    set((state) => ({ players: state.players.filter((entry) => entry.id !== playerId) })),
  updatePlayerProfile: (playerId, name, appearance) =>
    set((state) => ({
      players: state.players.map((player) =>
        player.id === playerId ? { ...player, name, appearance } : player,
      ),
    })),
  setLatency: (latencyMs) => set({ latencyMs }),
  setError: (code) => set({ lastError: code }),
  clearRoster: () => set({ selfId: null, roomId: null, players: [], latencyMs: null }),
}));
