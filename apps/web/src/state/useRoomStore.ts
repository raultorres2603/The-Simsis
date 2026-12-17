import { ACTIONS, NEEDS_BALANCE, advanceNeeds, sameEquipment } from '@the-simsis/game-config';
import type {
  ActionId,
  ConnectionStatus,
  EmoteKind,
  NeedsSnapshotValues,
  NeedsWireActivity,
  PlayerEquipment,
  PlayerState,
} from '@the-simsis/game-types';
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

/**
 * The owner's last needs snapshot from the room (TASK-055). Display only: the HUD may
 * interpolate from `receivedAt` with the shared rates, but nothing here is ever sent back.
 */
export interface NeedsSnapshot {
  values: NeedsSnapshotValues;
  activity: NeedsWireActivity;
  /** Server time the values describe. */
  at: number;
  /** Client observation time, the interpolation origin. */
  receivedAt: number;
  /**
   * Set when the connection left `online`: the HUD holds these values until the next server
   * snapshot, so a reconnect never extrapolates over the offline gap.
   */
  frozen?: boolean;
}

/** `none` before any snapshot, `unavailable` when the room has no needs for this session. */
export type NeedsAvailability = 'none' | 'unavailable' | 'ready';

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
  needs: NeedsSnapshot | null;
  needsAvailability: NeedsAvailability;

  setStatus: (status: ConnectionStatus) => void;
  setNeeds: (
    needs: NeedsSnapshotValues | null,
    activity: NeedsWireActivity,
    at: number,
    receivedAt?: number,
  ) => void;
  clearNeeds: () => void;
  setWelcome: (selfId: string, roomId: string, players: PlayerState[]) => void;
  addPlayer: (player: PlayerState) => void;
  removePlayer: (playerId: string) => void;
  updatePlayerProfile: (
    playerId: string,
    name: string,
    appearance: PlayerState['appearance'],
  ) => void;
  updatePlayerEquipment: (playerId: string, equipment: PlayerEquipment) => void;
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
  needs: null,
  needsAvailability: 'none',

  setStatus: (status) =>
    set((state) => {
      if (status === 'online' || !state.needs || state.needs.frozen) return { status };
      // Rebase to the values shown right now, then stop interpolating until a fresh snapshot.
      const now = Date.now();
      const elapsed = Math.min(
        Math.max(0, now - state.needs.receivedAt),
        NEEDS_BALANCE.maxElapsedPerStepMs,
      );
      const values = advanceNeeds(state.needs.values, state.needs.activity, elapsed);
      return {
        status,
        needs: { ...state.needs, values: { ...values }, receivedAt: now, frozen: true },
      };
    }),
  setNeeds: (needs, activity, at, receivedAt = Date.now()) =>
    set((state) => {
      if (!Number.isFinite(at) || at <= 0) return state;
      // An older snapshot (reordered delivery) never replaces a newer one.
      if (state.needs && needs && at < state.needs.at) return state;
      if (!needs) return { needs: null, needsAvailability: 'unavailable' };
      return {
        needs: { values: { ...needs }, activity, at, receivedAt },
        needsAvailability: 'ready',
      };
    }),
  clearNeeds: () => set({ needs: null, needsAvailability: 'none' }),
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
  updatePlayerEquipment: (playerId, equipment) =>
    set((state) => ({
      players: state.players.map((player) =>
        // The same outfit keeps the same object, so the wardrobe is not rebuilt.
        player.id === playerId && !sameEquipment(player.equipment, equipment)
          ? { ...player, equipment }
          : player,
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
