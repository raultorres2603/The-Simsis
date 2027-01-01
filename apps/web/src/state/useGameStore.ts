import {
  CAMERA_LIMITS,
  DEFAULT_APPEARANCE,
  DEFAULT_LOCALE,
  DEFAULT_PLAYER_NAME,
  DEFAULT_WALL_VIEW,
  EMPTY_EQUIPMENT,
  STARTING_COINS,
  STARTING_GEMS,
  type Equipment,
  type Locale,
  type MessageKey,
  type TranslationParams,
  type WallView,
  isLocale,
  normalizeAppearance,
  translate,
} from '@the-simsis/game-config';
import type { AvatarAppearance, PayslipServerMessage, WalletBalance } from '@the-simsis/game-types';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { HomeState } from '../home/homeApi';
import type { CharacterJob } from '../jobs/jobsApi';
import { sanitizeEquipment, sanitizeOwnedItems } from '../shop/ownership';
import {
  isGraphicsAdapterPreference,
  isGraphicsSetting,
  type GraphicsAdapterPreference,
  type GraphicsSetting,
} from '../game/settings/GraphicsConfig';
import {
  DEFAULT_RENDERER_PREFERENCE,
  isRendererPreference,
  type RendererPreference,
} from '../game/settings/rendererBackend';
import {
  appendSpeechBubble,
  type SpeechBubbleData,
  type SpeechBubblePosition,
} from './speechBubbles';

export type PanelId =
  | 'menu'
  | 'missions'
  | 'friends'
  | 'jobs'
  | 'shop'
  | 'map'
  | 'home'
  | 'avatar'
  | 'settings'
  | 'notifications'
  | 'boxes'
  | 'kitchen'
  | 'account';

/** A payslip waiting to be shown (TASK-071). */
export type PendingPayslip = Omit<PayslipServerMessage, 'type'>;

export type ControlMode = 'click' | 'keyboard';

function isControlMode(value: unknown): value is ControlMode {
  return value === 'click' || value === 'keyboard';
}

export interface ChatEntry {
  id: string;
  author: string;
  text: string;
  sentAt: number;
  self: boolean;
  system: boolean;
}

export interface LocalPosition {
  x: number;
  z: number;
}

/** What an action menu is about: a seat or a bed, or some food or a dirty plate at home (TASK-087). */
export interface MenuTarget {
  readonly kind: 'object' | 'dish' | 'plate' | 'bathroom';
  readonly id: string;
}

export interface ActionMenuState {
  target: MenuTarget;
  screenX: number;
  screenY: number;
  /** Timestamp used to absorb the second click of a double-click. */
  openedAt: number;
}

interface GameState {
  panel: PanelId | null;
  chatOpen: boolean;
  /** What others wrote while the chat was closed (TASK-106). Notices of the room do not count. */
  unreadChat: number;
  /** What is written and not sent yet. */
  chatDraft: string;
  /** The five needs with their values and advice; it shares its place with the chat. */
  needsOpen: boolean;
  locale: Locale;
  playerName: string;
  appearance: AvatarAppearance;
  /** Server-owned account balance; guests see the starting values. */
  coins: number;
  gems: number;
  /**
   * What was just earned or spent, until the HUD has shown it. Reading the balance is neither
   * (TASK-106).
   */
  coinChange: number;
  /** Server-owned shop ownership; empty for guests. Never written to the local key. */
  ownedItems: readonly string[];
  /** Worn shop items (restored with the account); empty for guests. */
  equipment: Equipment;
  /** Server-owned job (TASK-071): `null` without one, `undefined` until it is read. */
  job: CharacterJob | null | undefined;
  payslip: PendingPayslip | null;
  /** Server-owned home and neighbours (TASK-073): `undefined` until they are read. */
  home: HomeState | null | undefined;
  /** How the inner walls of the home are drawn (TASK-074); saved with the account. */
  wallView: WallView;
  chatMessages: ChatEntry[];
  toast: string | null;
  zoomMultiplier: number;
  cameraResetToken: number;
  localPosition: LocalPosition;
  graphics: GraphicsSetting;
  graphicsAdapter: GraphicsAdapterPreference;
  rendererPreference: RendererPreference;
  /** When true the renderer may step below the preset to hold its frame rate (TASK-046). */
  adaptiveQuality: boolean;
  controlMode: ControlMode;
  actionMenu: ActionMenuState | null;
  speechBubbles: SpeechBubbleData[];

  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
  toggleChat: () => void;
  toggleNeeds: () => void;
  /** Closes the chat and the needs. */
  closeCards: () => void;
  setChatDraft: (chatDraft: string) => void;
  clearCoinChange: () => void;
  setLocale: (locale: Locale) => void;
  setGraphics: (setting: GraphicsSetting) => void;
  setGraphicsAdapter: (preference: GraphicsAdapterPreference) => void;
  /** Only keeps the choice: `chooseRenderer` also changes the engine. */
  setRendererPreference: (preference: RendererPreference) => void;
  setAdaptiveQuality: (enabled: boolean) => void;
  setControlMode: (mode: ControlMode) => void;
  setPlayerName: (name: string) => void;
  /** The balance after something was earned or paid. */
  setWallet: (wallet: WalletBalance) => void;
  /** The balance as the account has it, when it is read. */
  loadWallet: (wallet: WalletBalance) => void;
  /** Forgets the balance, the job, the payslip, the home, its walls and the chat of who left. */
  resetWallet: () => void;
  setJob: (job: CharacterJob | null) => void;
  setPayslip: (payslip: PendingPayslip | null) => void;
  setHome: (home: HomeState | null) => void;
  setWallView: (view: WallView) => void;
  /** Replaces owned items and equipment from the account; unknown ids are dropped. */
  setCosmetics: (cosmetics: { ownedItems: unknown; equipment: unknown }) => void;
  /** Replaces what is worn; items must already be owned. */
  setEquipment: (equipment: unknown) => void;
  resetCosmetics: () => void;
  updateAppearance: (patch: Partial<AvatarAppearance>) => void;
  resetAppearance: () => void;
  appendChat: (entry: Omit<ChatEntry, 'id' | 'sentAt'>) => void;
  appendSystemChat: (text: string) => void;
  showToast: (message: string) => void;
  dismissToast: () => void;
  setZoomMultiplier: (value: number) => void;
  nudgeZoom: (delta: number) => void;
  resetCamera: () => void;
  setLocalPosition: (position: LocalPosition) => void;
  openActionMenu: (menu: Omit<ActionMenuState, 'openedAt'>) => void;
  closeActionMenu: () => void;
  addSpeechBubble: (bubble: {
    playerId: string;
    message: string;
    position: SpeechBubblePosition;
  }) => void;
  removeSpeechBubble: (id: string) => void;
}

const clampZoom = (value: number) =>
  Math.min(Math.max(value, CAMERA_LIMITS.minZoomMultiplier), CAMERA_LIMITS.maxZoomMultiplier);

const MAX_CHAT_ENTRIES = 80;

// While an account session owns the character, the browser-local fallback values
// are frozen instead of being overwritten by account values. Sign-out resumes
// writes and rehydrates the untouched local key.
let guestWritesPaused = false;

export function setGuestWritesPaused(paused: boolean): void {
  guestWritesPaused = paused;
}

const guestStorage = createJSONStorage(() => ({
  getItem: (name: string) => {
    try {
      return globalThis.localStorage?.getItem(name) ?? null;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    if (guestWritesPaused) return;
    try {
      globalThis.localStorage?.setItem(name, value);
    } catch {
      // Storage can be unavailable in private mode; the in-memory store still works.
    }
  },
  removeItem: (name: string) => {
    if (guestWritesPaused) return;
    try {
      globalThis.localStorage?.removeItem(name);
    } catch {
      // Ignore: nothing else depends on a removable guest key.
    }
  },
}));

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function withChatEntry(
  messages: readonly ChatEntry[],
  entry: Omit<ChatEntry, 'id' | 'sentAt'>,
): ChatEntry[] {
  return [...messages, { ...entry, id: makeId(), sentAt: Date.now() }].slice(-MAX_CHAT_ENTRIES);
}

/** Rough first-load heuristic; the user can override it in Settings. */
function detectGraphicsSetting(): GraphicsSetting {
  if (typeof navigator === 'undefined') return 'medium';
  const cores = navigator.hardwareConcurrency;
  return typeof cores === 'number' && cores <= 4 ? 'low' : 'medium';
}

/**
 * What belongs to the account: the next one of this tab starts from here, without the chat of the
 * last.
 */
const ACCOUNT_START = {
  coins: STARTING_COINS,
  gems: STARTING_GEMS,
  coinChange: 0,
  job: undefined,
  payslip: null,
  home: undefined,
  wallView: DEFAULT_WALL_VIEW,
  chatOpen: false,
  needsOpen: false,
  unreadChat: 0,
  chatDraft: '',
  chatMessages: [],
} satisfies Partial<GameState>;

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...ACCOUNT_START,
      panel: null,
      locale: DEFAULT_LOCALE,
      playerName: DEFAULT_PLAYER_NAME,
      appearance: DEFAULT_APPEARANCE,
      ownedItems: [],
      equipment: EMPTY_EQUIPMENT,
      toast: null,
      zoomMultiplier: CAMERA_LIMITS.defaultZoomMultiplier,
      cameraResetToken: 0,
      localPosition: { x: 0.8, z: 5.4 },
      graphics: detectGraphicsSetting(),
      graphicsAdapter: 'auto',
      rendererPreference: DEFAULT_RENDERER_PREFERENCE,
      adaptiveQuality: true,
      controlMode: 'click',
      actionMenu: null,
      speechBubbles: [],

      openPanel: (panel) => set({ panel }),
      closePanel: () => set({ panel: null }),
      toggleChat: () =>
        set((state) => ({ chatOpen: !state.chatOpen, needsOpen: false, unreadChat: 0 })),
      toggleNeeds: () => set((state) => ({ needsOpen: !state.needsOpen, chatOpen: false })),
      closeCards: () => set({ chatOpen: false, needsOpen: false }),
      setChatDraft: (chatDraft) => set({ chatDraft }),
      clearCoinChange: () => set({ coinChange: 0 }),
      setLocale: (locale) => set({ locale }),
      setGraphics: (graphics) => set({ graphics }),
      setGraphicsAdapter: (graphicsAdapter) => set({ graphicsAdapter }),
      setRendererPreference: (rendererPreference) => set({ rendererPreference }),
      setAdaptiveQuality: (adaptiveQuality) => set({ adaptiveQuality }),
      setControlMode: (controlMode) => set({ controlMode }),
      setPlayerName: (name) => set({ playerName: name.slice(0, 20) }),
      setWallet: ({ coins, gems }) =>
        set((state) => ({
          coins,
          gems,
          coinChange: coins === state.coins ? state.coinChange : coins - state.coins,
        })),
      loadWallet: ({ coins, gems }) => set({ coins, gems, coinChange: 0 }),
      resetWallet: () => set(ACCOUNT_START),
      setJob: (job) => set({ job }),
      setPayslip: (payslip) => set({ payslip }),
      setHome: (home) => set({ home }),
      setWallView: (wallView) => set({ wallView }),
      setCosmetics: ({ ownedItems, equipment }) => {
        const owned = sanitizeOwnedItems(ownedItems);
        set({ ownedItems: owned, equipment: sanitizeEquipment(equipment, owned) });
      },
      setEquipment: (equipment) =>
        set((state) => ({ equipment: sanitizeEquipment(equipment, state.ownedItems) })),
      resetCosmetics: () => set({ ownedItems: [], equipment: EMPTY_EQUIPMENT }),
      updateAppearance: (patch) =>
        set((state) => ({
          appearance: normalizeAppearance({ ...state.appearance, ...patch }),
        })),
      resetAppearance: () => set({ appearance: DEFAULT_APPEARANCE }),
      appendChat: (entry) =>
        set((state) => ({
          unreadChat: state.chatOpen || entry.self ? state.unreadChat : state.unreadChat + 1,
          chatMessages: withChatEntry(state.chatMessages, entry),
        })),
      appendSystemChat: (text) =>
        set((state) => ({
          chatMessages: withChatEntry(state.chatMessages, {
            author: '',
            text,
            self: false,
            system: true,
          }),
        })),
      showToast: (message) => {
        set({ toast: message });
        window.setTimeout(() => {
          if (get().toast === message) set({ toast: null });
        }, 2600);
      },
      dismissToast: () => set({ toast: null }),
      setZoomMultiplier: (value) => set({ zoomMultiplier: clampZoom(value) }),
      nudgeZoom: (delta) =>
        set((state) => ({ zoomMultiplier: clampZoom(state.zoomMultiplier + delta) })),
      resetCamera: () =>
        set((state) => ({
          zoomMultiplier: CAMERA_LIMITS.defaultZoomMultiplier,
          cameraResetToken: state.cameraResetToken + 1,
        })),
      setLocalPosition: (position) => set({ localPosition: position }),
      openActionMenu: (menu) => set({ actionMenu: { ...menu, openedAt: Date.now() } }),
      closeActionMenu: () => set({ actionMenu: null }),
      addSpeechBubble: ({ playerId, message, position }) =>
        set((state) => {
          const createdAt = Date.now();
          return {
            speechBubbles: appendSpeechBubble(state.speechBubbles, {
              id: makeId(),
              playerId,
              message,
              position,
              createdAt,
            }),
          };
        }),
      removeSpeechBubble: (id) =>
        set((state) => ({
          speechBubbles: state.speechBubbles.filter((bubble) => bubble.id !== id),
        })),
    }),
    {
      name: 'the-simsis-preferences',
      storage: guestStorage,
      version: 1,
      partialize: (state) => ({
        locale: state.locale,
        playerName: state.playerName,
        appearance: state.appearance,
        graphics: state.graphics,
        graphicsAdapter: state.graphicsAdapter,
        // Only a choice is saved, so a new default reaches the players who made none.
        rendererPreference:
          state.rendererPreference === DEFAULT_RENDERER_PREFERENCE
            ? undefined
            : state.rendererPreference,
        adaptiveQuality: state.adaptiveQuality,
        controlMode: state.controlMode,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<GameState> | undefined;
        return {
          ...current,
          locale: isLocale(saved?.locale) ? saved.locale : current.locale,
          playerName:
            typeof saved?.playerName === 'string'
              ? saved.playerName.slice(0, 20)
              : current.playerName,
          appearance: normalizeAppearance(saved?.appearance ?? current.appearance),
          graphics: isGraphicsSetting(saved?.graphics) ? saved.graphics : current.graphics,
          graphicsAdapter: isGraphicsAdapterPreference(saved?.graphicsAdapter)
            ? saved.graphicsAdapter
            : current.graphicsAdapter,
          rendererPreference: isRendererPreference(saved?.rendererPreference)
            ? saved.rendererPreference
            : current.rendererPreference,
          adaptiveQuality:
            typeof saved?.adaptiveQuality === 'boolean'
              ? saved.adaptiveQuality
              : current.adaptiveQuality,
          controlMode: isControlMode(saved?.controlMode) ? saved.controlMode : current.controlMode,
        };
      },
    },
  ),
);

export function useTranslation() {
  const locale = useGameStore((state) => state.locale);
  return {
    locale,
    t: (key: MessageKey, params?: TranslationParams) => translate(locale, key, params),
  };
}
