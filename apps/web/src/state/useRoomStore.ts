import { ACTIONS } from '@the-simsis/game-config';
import type { ActionId, ConnectionStatus, EmoteKind, PlayerState } from '@the-simsis/game-types';
import { create } from 'zustand';

export interface PlayerEmoteState {
  emote: EmoteKind;
  at: number;
  revision: number;
  /** Client observation time; not serialized or used by the server. */
  receivedAt: number;
}

/** Exclusive anchor currently held by a player, including its owning action. */
export interface PlayerOccupancy {
  objectId: string;
  seatIndex: number;
  /** Original anchored action id so a later Talk does not erase the profile. */
  actionId: ActionId;
}

export interface PlayerActionState {
  actionId: ActionId;
  objectId?: string;
  seatIndex?: number;
  at: number;
  revision: number;
  /** Client observation time; drives Talk freshness. */
  receivedAt: number;
  /** Seat currently held by this player according to the latest action. */
  seated: PlayerOccupancy | null;
}

/** Seat payload accepted by `setPlayerAction`; the anchored action is implied. */
export interface ActionSeatInput {
  objectId: string;
  seatIndex: number;
  actionId?: ActionId;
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
  setPlayerEmote: (playerId: string, emote: EmoteKind, at: number, receivedAt?: number) => void;
  setPlayerAction: (
    playerId: string,
    actionId: ActionId,
    at: number,
    seat?: ActionSeatInput | null,
    receivedAt?: number,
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
  setPlayerEmote: (playerId, emote, at, receivedAt = Date.now()) =>
    set((state) => {
      if (!Number.isFinite(at) || at <= 0) return state;
      const existing = state.latestEmotes[playerId];
      if (existing && at <= existing.at) return state;
      emoteRevisionCounter += 1;
      return {
        emoteRevision: emoteRevisionCounter,
        latestEmotes: {
          ...state.latestEmotes,
          [playerId]: { emote, at, revision: emoteRevisionCounter, receivedAt },
        },
      };
    }),
  setPlayerAction: (playerId, actionId, at, seat, receivedAt = Date.now()) =>
    set((state) => {
      if (!Number.isFinite(at) || at <= 0) return state;
      const existing = state.latestActions[playerId];
      if (existing && at < existing.at) return state;

      // Occupancy behaviour lives in the shared action catalog, never in a
      // literal `sit`/`stand` comparison here.
      const execution = ACTIONS[actionId]?.execution;
      let seated: PlayerOccupancy | null = existing?.seated ?? null;
      if (execution?.mode === 'anchored') {
        seated = seat
          ? {
              objectId: seat.objectId,
              seatIndex: seat.seatIndex,
              actionId: seat.actionId ?? actionId,
            }
          : (existing?.seated ?? null);
      } else if (execution?.mode === 'release') {
        seated = null;
      }

      const objectId = seat?.objectId ?? existing?.objectId;
      const seatIndex = seat?.seatIndex ?? existing?.seatIndex;
      actionRevisionCounter += 1;
      const entry: PlayerActionState = {
        actionId,
        at,
        revision: actionRevisionCounter,
        receivedAt,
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
