import {
  DEFAULT_LOCALE,
  DEFAULT_PLAYER_NAME,
  DEFAULT_WALL_VIEW,
  STARTING_COINS,
  STARTING_GEMS,
  isLocale,
  isWallView,
  normalizeAppearance,
  translate,
  type Locale,
  type WallView,
} from '@the-simsis/game-config';
import type { AvatarAppearance, WalletBalance } from '@the-simsis/game-types';
import { displayNameSchema } from '@the-simsis/validation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { equipmentFromRow, type EquipmentRow } from '../shop/ownership';
import { setGuestWritesPaused, useGameStore } from '../state/useGameStore';

export interface LocalCharacter {
  playerName: string;
  locale: Locale;
  wallView: WallView;
  appearance: AvatarAppearance;
}

export interface AccountCharacter {
  displayName: string;
  locale: Locale;
  wallView: WallView;
  appearance: AvatarAppearance;
}

export interface ProfilePayload {
  displayName: string;
  locale: Locale;
  wallView: WallView;
}

export interface CharacterPayload {
  appearance: AvatarAppearance;
}

export interface AccountSnapshot {
  profile: { displayName: string; locale: string; wallView: string } | null;
  character: { appearance: unknown } | null;
  wallet: { coins: unknown; gems: unknown } | null;
  /**
   * Owned shop items and worn items. Absent (or null) when the shop tables
   * could not be read: the account still loads and the wardrobe stays empty.
   */
  cosmetics?: AccountCosmetics | null;
}

export interface AccountCosmetics {
  ownedItems: unknown;
  equipment: unknown;
}

export interface AccountRepository {
  load: (userId: string) => Promise<AccountSnapshot>;
  createProfile: (userId: string, profile: ProfilePayload) => Promise<void>;
  createCharacter: (userId: string, character: CharacterPayload) => Promise<void>;
  updateProfile: (userId: string, profile: ProfilePayload) => Promise<void>;
  updateCharacter: (userId: string, character: CharacterPayload) => Promise<void>;
}

// The DB is the last line, not the first. Trim and apply the shared 2-20 rule,
// falling back to the shipped default only for the first-sign-in migration.
export function normalizeDisplayName(value: string): string | null {
  const parsed = displayNameSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function normalizeWallView(value: unknown): WallView {
  return isWallView(value) ? value : DEFAULT_WALL_VIEW;
}

function normalizeBalance(value: unknown, fallback: number): number {
  const numeric =
    typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : typeof value === 'number'
        ? value
        : Number.NaN;
  return Number.isSafeInteger(numeric) && numeric >= 0 ? numeric : fallback;
}

/**
 * Account balances are read-only. A missing wallet row (an old account) or a
 * malformed value shows the shared starting balances instead of failing the
 * account load. The client never inserts a wallet.
 */
export function normalizeWallet(value: unknown): WalletBalance {
  const record =
    value && typeof value === 'object'
      ? (value as { coins?: unknown; gems?: unknown })
      : { coins: undefined, gems: undefined };
  return {
    coins: normalizeBalance(record.coins, STARTING_COINS),
    gems: normalizeBalance(record.gems, STARTING_GEMS),
  };
}

export function buildMigrationPayload(local: LocalCharacter): {
  profile: ProfilePayload;
  character: CharacterPayload;
} {
  return {
    profile: {
      displayName: normalizeDisplayName(local.playerName) ?? DEFAULT_PLAYER_NAME,
      locale: normalizeLocale(local.locale),
      wallView: local.wallView,
    },
    character: { appearance: normalizeAppearance(local.appearance) },
  };
}

export function buildSavePayload(local: LocalCharacter): {
  profile: ProfilePayload;
  character: CharacterPayload;
} | null {
  const displayName = normalizeDisplayName(local.playerName);
  if (!displayName) return null;
  return {
    profile: {
      displayName,
      locale: normalizeLocale(local.locale),
      wallView: local.wallView,
    },
    character: { appearance: normalizeAppearance(local.appearance) },
  };
}

type TimerHandle = ReturnType<typeof setTimeout>;

export interface AccountPersistenceDeps {
  repo: AccountRepository;
  readLocal: () => LocalCharacter;
  applyAccount: (character: AccountCharacter) => void;
  applyWallet: (wallet: WalletBalance) => void;
  resetWallet: () => void;
  applyCosmetics: (cosmetics: AccountCosmetics) => void;
  resetCosmetics: () => void;
  applyGuest: () => void;
  setGuestWritesPaused: (paused: boolean) => void;
  showSaveError: () => void;
  debounceMs?: number;
  setTimer?: (callback: () => void, delay: number) => TimerHandle;
  clearTimer?: (handle: TimerHandle) => void;
}

const SAVE_DEBOUNCE_MS = 1500;

function snapshotKey(character: LocalCharacter): string {
  const appearance = normalizeAppearance(character.appearance);
  return JSON.stringify([
    character.playerName,
    character.locale,
    character.wallView,
    appearance.characterModel,
    appearance.skinTone,
    appearance.hairStyle,
    appearance.hairColor,
    appearance.topColor,
    appearance.bottomColor,
    appearance.shoeColor,
    appearance.facialHair,
    appearance.eyeColor,
  ]);
}

// Owns the signed-in character: first-sign-in adoption, account-wins hydrate,
// debounced save and local restore. Local storage writes are paused for the
// whole session, so the local key stays byte-identical and returns on sign-out.
export class AccountPersistence {
  private readonly deps: AccountPersistenceDeps;
  private readonly debounceMs: number;
  private readonly setTimer: (callback: () => void, delay: number) => TimerHandle;
  private readonly clearTimer: (handle: TimerHandle) => void;

  private activeUserId: string | null = null;
  private applying = false;
  private timer: TimerHandle | null = null;
  private dirty = false;
  private flushChain: Promise<void> = Promise.resolve();
  private loading: Promise<void> | null = null;

  constructor(deps: AccountPersistenceDeps) {
    this.deps = deps;
    this.debounceMs = deps.debounceMs ?? SAVE_DEBOUNCE_MS;
    this.setTimer = deps.setTimer ?? ((callback, delay) => setTimeout(callback, delay));
    this.clearTimer = deps.clearTimer ?? ((handle) => clearTimeout(handle));
  }

  get userId(): string | null {
    return this.activeUserId;
  }

  async signIn(userId: string): Promise<void> {
    if (this.activeUserId === userId) {
      await this.loading;
      return;
    }
    if (this.loading) await this.loading;

    this.activeUserId = userId;
    this.applyTimerReset();
    // Baseline before the async load. The game loop and wallet hydration keep
    // updating the store; with an empty baseline any such write would arm a
    // save of the old values before the account hydrate has even landed.
    this.lastObserved = snapshotKey(this.deps.readLocal());
    this.deps.setGuestWritesPaused(true);

    const work = this.loadAccount(userId);
    this.loading = work;
    await work;
    if (this.loading === work) this.loading = null;
  }

  private async loadAccount(userId: string): Promise<void> {
    try {
      const snapshot = await this.deps.repo.load(userId);
      if (this.activeUserId !== userId) return;
      // Wallet state lives in the same store as the character. Applying it
      // must not look like a character edit while lastObserved is still stale.
      this.runWithoutGameChanges(() => {
        this.deps.applyWallet(normalizeWallet(snapshot.wallet));
        // Owned items and equipment are server-owned and never part of the
        // character save, but they live in the same store.
        this.deps.applyCosmetics(snapshot.cosmetics ?? { ownedItems: [], equipment: null });
      });

      if (snapshot.profile) {
        let appearance = snapshot.character
          ? normalizeAppearance(snapshot.character.appearance as Partial<AvatarAppearance>)
          : null;
        if (!appearance) {
          appearance = normalizeAppearance(this.deps.readLocal().appearance);
          await this.deps.repo.createCharacter(userId, { appearance });
          if (this.activeUserId !== userId) return;
        }
        this.applyAccount({
          displayName: snapshot.profile.displayName,
          locale: normalizeLocale(snapshot.profile.locale),
          wallView: normalizeWallView(snapshot.profile.wallView),
          appearance,
        });
        return;
      }

      const migration = buildMigrationPayload(this.deps.readLocal());
      await this.deps.repo.createProfile(userId, migration.profile);
      if (this.activeUserId !== userId) return;
      await this.deps.repo.createCharacter(userId, migration.character);
    } catch {
      // Restore failed: keep the local character values already in the store
      // and show the starting balances rather than another account's wallet.
      this.runWithoutGameChanges(() => {
        this.deps.resetWallet();
        this.deps.resetCosmetics();
      });
    }
    this.lastObserved = snapshotKey(this.deps.readLocal());
  }

  private lastObserved = '';

  private runWithoutGameChanges<T>(action: () => T): T {
    this.applying = true;
    try {
      return action();
    } finally {
      this.applying = false;
    }
  }

  private applyAccount(character: AccountCharacter): void {
    this.runWithoutGameChanges(() => this.deps.applyAccount(character));
    this.lastObserved = snapshotKey(this.deps.readLocal());
  }

  loaded(): Promise<void> {
    return this.loading ?? Promise.resolve();
  }

  gameChanged(): void {
    if (!this.activeUserId || this.applying) return;
    const key = snapshotKey(this.deps.readLocal());
    if (key === this.lastObserved) return;
    this.lastObserved = key;
    this.dirty = true;
    if (this.timer) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  flush(): Promise<void> {
    this.flushChain = this.flushChain.then(() => this.flushOnce());
    return this.flushChain;
  }

  private async flushOnce(): Promise<void> {
    if (this.timer) {
      this.clearTimer(this.timer);
      this.timer = null;
    }

    while (this.activeUserId && this.dirty) {
      this.dirty = false;
      const userId = this.activeUserId;
      // Capture the snapshot the payload is built from. Re-baselining from it
      // after the write keeps an unchanged character from saving again when a
      // later unrelated store change (toast, panel, chat) reaches gameChanged.
      const local = this.deps.readLocal();
      const payload = buildSavePayload(local);
      if (!payload) {
        this.deps.showSaveError();
        return;
      }
      try {
        await this.deps.repo.updateProfile(userId, payload.profile);
        await this.deps.repo.updateCharacter(userId, payload.character);
      } catch {
        this.deps.showSaveError();
        return;
      }
      // This is the snapshot that was written, not a later re-read. An edit
      // that landed mid-flush already set dirty, so the loop still saves it.
      this.lastObserved = snapshotKey(local);
    }
  }

  // User-initiated sign-out flushes before the session is revoked. An external
  // sign-out (expired token) drops pending work; the local value is kept and
  // guest values return from the untouched local key.
  async signOut(options: { flush?: boolean } = {}): Promise<void> {
    const userId = this.activeUserId;
    if (this.loading) await this.loading;
    // A new sign-in may have claimed the controller while the old one settled.
    if (!userId || this.activeUserId !== userId) return;
    if (options.flush !== false) {
      await this.flush();
      if (this.activeUserId !== userId) return;
    }
    this.activeUserId = null;
    this.applyTimerReset();
    this.loading = null;
    this.lastObserved = '';
    this.runWithoutGameChanges(() => {
      this.deps.resetWallet();
      this.deps.resetCosmetics();
    });
    this.deps.setGuestWritesPaused(false);
    this.deps.applyGuest();
  }

  private applyTimerReset(): void {
    if (this.timer) this.clearTimer(this.timer);
    this.timer = null;
    this.dirty = false;
  }
}

/**
 * Reads the signed-in user's own ownership and equipment rows (SELECT only).
 * A failure here must not fail the account load, so it degrades to "no items".
 */
export async function loadCosmetics(
  client: SupabaseClient,
  userId: string,
): Promise<AccountCosmetics | null> {
  try {
    const [ownedResult, equipmentResult] = await Promise.all([
      client.from('owned_items').select('item_id').eq('user_id', userId),
      client.from('character_equipment').select('*').eq('user_id', userId).maybeSingle(),
    ]);
    if (ownedResult.error || equipmentResult.error) return null;
    const owned = (ownedResult.data ?? []) as { item_id: unknown }[];
    return {
      ownedItems: owned.map((row) => row.item_id),
      equipment: equipmentFromRow(equipmentResult.data as EquipmentRow | null),
    };
  } catch {
    return null;
  }
}

export function createSupabaseAccountRepository(client: SupabaseClient): AccountRepository {
  return {
    async load(userId) {
      const [profileResult, characterResult, walletResult] = await Promise.all([
        client
          .from('profiles')
          .select('display_name, locale, wall_view')
          .eq('id', userId)
          .maybeSingle(),
        client.from('characters').select('appearance').eq('user_id', userId).maybeSingle(),
        client.from('wallets').select('coins, gems').eq('user_id', userId).maybeSingle(),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (characterResult.error) throw characterResult.error;
      if (walletResult.error) throw walletResult.error;
      const profile = profileResult.data as {
        display_name: string;
        locale: string;
        wall_view: string;
      } | null;
      const character = characterResult.data as { appearance: unknown } | null;
      const wallet = walletResult.data as { coins: unknown; gems: unknown } | null;
      return {
        profile: profile
          ? {
              displayName: profile.display_name,
              locale: profile.locale,
              wallView: profile.wall_view,
            }
          : null,
        character,
        wallet,
        cosmetics: await loadCosmetics(client, userId),
      };
    },
    async createProfile(userId, profile) {
      const { error } = await client.from('profiles').insert({
        id: userId,
        display_name: profile.displayName,
        locale: profile.locale,
        wall_view: profile.wallView,
      });
      if (error) throw error;
    },
    async createCharacter(userId, character) {
      const { error } = await client
        .from('characters')
        .insert({ user_id: userId, appearance: character.appearance });
      if (error) throw error;
    },
    async updateProfile(userId, profile) {
      const { error } = await client
        .from('profiles')
        .update({
          display_name: profile.displayName,
          locale: profile.locale,
          wall_view: profile.wallView,
        })
        .eq('id', userId);
      if (error) throw error;
    },
    async updateCharacter(userId, character) {
      const { error } = await client
        .from('characters')
        .update({ appearance: character.appearance })
        .eq('user_id', userId);
      if (error) throw error;
    },
  };
}

function readLocal(): LocalCharacter {
  const state = useGameStore.getState();
  return {
    playerName: state.playerName,
    locale: state.locale,
    wallView: state.wallView,
    appearance: state.appearance,
  };
}

let production: AccountPersistence | null = null;

function getProduction(): AccountPersistence {
  production ??= new AccountPersistence({
    repo: createSupabaseAccountRepository(getSupabaseClient()),
    readLocal,
    applyAccount: (character) => {
      const state = useGameStore.getState();
      state.setPlayerName(character.displayName);
      state.setLocale(character.locale);
      state.setWallView(character.wallView);
      state.updateAppearance(character.appearance);
    },
    applyWallet: (wallet) => {
      useGameStore.getState().setWallet(wallet);
    },
    resetWallet: () => {
      useGameStore.getState().resetWallet();
    },
    applyCosmetics: (cosmetics) => {
      useGameStore.getState().setCosmetics(cosmetics);
    },
    resetCosmetics: () => {
      useGameStore.getState().resetCosmetics();
    },
    applyGuest: () => {
      void useGameStore.persist.rehydrate();
    },
    setGuestWritesPaused,
    showSaveError: () => {
      const state = useGameStore.getState();
      state.showToast(translate(state.locale, 'account.error.saveFailed'));
    },
  });
  return production;
}

/** Resolves when the account values being read, if any, are in the store. Never rejects. */
export function accountLoaded(): Promise<void> {
  return production ? production.loaded() : Promise.resolve();
}

export function flushAccountPersistence(): Promise<void> {
  return production ? production.flush() : Promise.resolve();
}

// One subscription for the app session. A signed-in identity loads the account;
// leaving it closes gameplay and restores the local values without flushing (the
// sign-out action flushes first while the token is still valid).
export function startAccountPersistence(): () => void {
  const controller = getProduction();
  const stopAuth = useAuthStore.subscribe((state, previous) => {
    if (state.status === 'signed-in' && state.userId) {
      if (previous.status !== 'signed-in' || previous.userId !== state.userId) {
        void controller.signIn(state.userId);
      }
      return;
    }
    if (previous.status === 'signed-in') {
      void controller.signOut({ flush: false });
    }
  });
  const stopGame = useGameStore.subscribe(() => controller.gameChanged());

  const auth = useAuthStore.getState();
  if (auth.status === 'signed-in' && auth.userId) void controller.signIn(auth.userId);

  return () => {
    stopAuth();
    stopGame();
  };
}
