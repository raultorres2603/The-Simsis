import {
  DEFAULT_APPEARANCE,
  DEFAULT_LOCALE,
  DEFAULT_PLAYER_NAME,
  STARTING_COINS,
  STARTING_GEMS,
  type Locale,
} from '@the-simsis/game-config';
import type { AvatarAppearance, WalletBalance } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AccountPersistence,
  buildMigrationPayload,
  buildSavePayload,
  type AccountCharacter,
  type AccountRepository,
  type AccountCosmetics,
  type AccountSnapshot,
  type LocalCharacter,
} from './accountPersistence';

const GUEST: LocalCharacter = {
  playerName: '  Invitada  ',
  locale: 'en',
  wallView: 'half',
  appearance: { ...DEFAULT_APPEARANCE, skinTone: 3, topColor: 4 },
};

interface Harness {
  controller: AccountPersistence;
  local: LocalCharacter;
  applied: AccountCharacter[];
  wallets: WalletBalance[];
  cosmetics: AccountCosmetics[];
  cosmeticResets: number;
  walletResets: number;
  guestRestores: number;
  saveErrors: number;
  pauses: boolean[];
  repo: {
    load: ReturnType<typeof vi.fn>;
    createProfile: ReturnType<typeof vi.fn>;
    createCharacter: ReturnType<typeof vi.fn>;
    updateProfile: ReturnType<typeof vi.fn>;
    updateCharacter: ReturnType<typeof vi.fn>;
  };
}

function createHarness(
  options: { snapshot?: AccountSnapshot; guest?: LocalCharacter } = {},
): Harness {
  const local: LocalCharacter = {
    ...(options.guest ?? GUEST),
    appearance: { ...(options.guest ?? GUEST).appearance },
  };
  const applied: AccountCharacter[] = [];
  const wallets: WalletBalance[] = [];
  const cosmetics: AccountCosmetics[] = [];
  let cosmeticResets = 0;
  let walletResets = 0;
  const pauses: boolean[] = [];
  let guestRestores = 0;
  let saveErrors = 0;
  // The production wallet setters live in the game store, so each write fires
  // the same subscription that calls gameChanged. Model that emission here so
  // a wallet-only change cannot quietly pass the harness.
  let fireGameChange: () => void = () => undefined;

  const repo = {
    load: vi.fn(async () => options.snapshot ?? { profile: null, character: null, wallet: null }),
    createProfile: vi.fn(async () => undefined),
    createCharacter: vi.fn(async () => undefined),
    updateProfile: vi.fn(async () => undefined),
    updateCharacter: vi.fn(async () => undefined),
  };

  const controller = new AccountPersistence({
    repo: repo as AccountRepository,
    readLocal: () => ({ ...local, appearance: { ...local.appearance } }),
    applyAccount: (character) => {
      applied.push(character);
      local.playerName = character.displayName;
      local.locale = character.locale;
      local.wallView = character.wallView;
      local.appearance = { ...character.appearance };
    },
    applyWallet: (wallet) => {
      wallets.push(wallet);
      fireGameChange();
    },
    resetWallet: () => {
      walletResets += 1;
      fireGameChange();
    },
    applyCosmetics: (value) => {
      cosmetics.push(value);
      fireGameChange();
    },
    resetCosmetics: () => {
      cosmeticResets += 1;
      fireGameChange();
    },
    applyGuest: () => {
      guestRestores += 1;
      local.playerName = GUEST.playerName;
      local.locale = GUEST.locale;
      local.wallView = GUEST.wallView;
      local.appearance = { ...GUEST.appearance };
    },
    setGuestWritesPaused: (paused) => pauses.push(paused),
    showSaveError: () => {
      saveErrors += 1;
    },
  });
  fireGameChange = () => controller.gameChanged();

  return {
    controller,
    local,
    applied,
    wallets,
    cosmetics,
    get cosmeticResets() {
      return cosmeticResets;
    },
    get walletResets() {
      return walletResets;
    },
    get guestRestores() {
      return guestRestores;
    },
    get saveErrors() {
      return saveErrors;
    },
    pauses,
    repo,
  } as Harness;
}

function snapshot(
  displayName: string,
  locale: Locale,
  appearance: Partial<AvatarAppearance>,
): AccountSnapshot {
  return {
    profile: { displayName, locale, wallView: 'full' },
    character: { appearance },
    wallet: null,
  };
}

describe('account payload builders', () => {
  it('trims the guest name and normalizes locale and appearance for migration', () => {
    const payload = buildMigrationPayload(GUEST);
    expect(payload.profile).toEqual({
      displayName: 'Invitada',
      locale: 'en',
      wallView: 'half',
    });
    expect(payload.character.appearance).toEqual({
      ...DEFAULT_APPEARANCE,
      skinTone: 3,
      topColor: 4,
    });
  });

  it('falls back to the shipped name when the guest name cannot satisfy the DB rule', () => {
    const payload = buildMigrationPayload({ ...GUEST, playerName: ' A ' });
    expect(payload.profile.displayName).toBe(DEFAULT_PLAYER_NAME);
  });

  it('rejects an invalid name on save instead of writing it', () => {
    expect(buildSavePayload({ ...GUEST, playerName: 'A' })).toBeNull();
    expect(buildSavePayload({ ...GUEST, playerName: 'Ana' })?.profile).toEqual({
      displayName: 'Ana',
      locale: 'en',
      wallView: 'half',
    });
  });
});

describe('AccountPersistence', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('migrates guest state on the first sign-in and creates both rows', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    expect(harness.pauses[0]).toBe(true);
    expect(harness.repo.load).toHaveBeenCalledWith('user-a');
    expect(harness.repo.createProfile).toHaveBeenCalledWith('user-a', {
      displayName: 'Invitada',
      locale: 'en',
      wallView: 'half',
    });
    expect(harness.repo.createCharacter).toHaveBeenCalledWith('user-a', {
      appearance: { ...DEFAULT_APPEARANCE, skinTone: 3, topColor: 4 },
    });
    expect(harness.applied).toHaveLength(0);
  });

  it('hydrates account values when rows already exist and skips the migration', async () => {
    const harness = createHarness({
      snapshot: snapshot('Cuenta', 'es', { characterModel: 'kate', hairColor: 4 }),
    });
    await harness.controller.signIn('user-a');

    expect(harness.applied).toHaveLength(1);
    expect(harness.applied[0]).toMatchObject({
      displayName: 'Cuenta',
      locale: 'es',
      wallView: 'full',
    });
    expect(harness.applied[0]?.appearance.characterModel).toBe('kate');
    expect(harness.repo.createProfile).not.toHaveBeenCalled();
    expect(harness.repo.createCharacter).not.toHaveBeenCalled();
  });

  it('creates a missing character row from local appearance when the profile exists', async () => {
    const harness = createHarness({
      snapshot: {
        profile: { displayName: 'Cuenta', locale: 'es', wallView: 'half' },
        character: null,
        wallet: null,
      },
    });
    await harness.controller.signIn('user-a');

    expect(harness.repo.createCharacter).toHaveBeenCalledWith('user-a', {
      appearance: { ...DEFAULT_APPEARANCE, skinTone: 3, topColor: 4 },
    });
    expect(harness.applied[0]?.displayName).toBe('Cuenta');
  });

  it('saves a facial hair change on its own (TASK-060)', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    harness.local.appearance = { ...harness.local.appearance, facialHair: 3 };
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);
    expect(harness.repo.updateCharacter).toHaveBeenCalledWith('user-a', {
      appearance: { ...DEFAULT_APPEARANCE, skinTone: 3, topColor: 4, facialHair: 3 },
    });
  });

  it('saves a wall view change on its own (TASK-074)', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    harness.local.wallView = 'full';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);
    expect(harness.repo.updateProfile).toHaveBeenCalledWith('user-a', {
      displayName: 'Invitada',
      locale: 'en',
      wallView: 'full',
    });
  });

  it('shows half walls when the stored view is unknown', async () => {
    const harness = createHarness({
      snapshot: {
        profile: { displayName: 'Cuenta', locale: 'es', wallView: 'none' },
        character: { appearance: {} },
        wallet: null,
      },
    });
    await harness.controller.signIn('user-a');
    expect(harness.applied[0]?.wallView).toBe('half');
  });

  it('saves once after the 1.5 s debounce, not on every change', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    harness.local.playerName = 'Ana';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1000);
    harness.local.locale = 'es';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1400);
    expect(harness.repo.updateProfile).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(100);
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);
    expect(harness.repo.updateProfile).toHaveBeenCalledWith('user-a', {
      displayName: 'Ana',
      locale: 'es',
      wallView: 'half',
    });
  });

  it('keeps one save in flight and follows with the latest pending value', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    let release: () => void = () => undefined;
    const firstSave = new Promise<void>((resolve) => {
      release = resolve;
    });
    harness.repo.updateProfile.mockImplementationOnce(async () => firstSave);

    harness.local.playerName = 'First';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);

    harness.local.playerName = 'Second';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);

    release();
    await harness.controller.flush();
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(2);
    expect(harness.repo.updateProfile).toHaveBeenLastCalledWith('user-a', {
      displayName: 'Second',
      locale: 'en',
      wallView: 'half',
    });
  });

  it('does not re-save after an unrelated store change follows a completed save', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    harness.local.playerName = 'Ana';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);

    // A toast, panel close or chat toggle can fire the store subscription with
    // the same character. It must not look like a new save.
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);
    expect(harness.repo.updateCharacter).toHaveBeenCalledTimes(1);
  });

  it('re-baselines after a flush that saved a value the subscription did not observe', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    harness.local.playerName = 'Ana';
    harness.controller.gameChanged();
    // Model a missed store notification while a save is already pending: the
    // flush writes the newer value, so its observed key must move with it.
    harness.local.playerName = 'Bea';
    await harness.controller.flush();
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);
    expect(harness.repo.updateProfile).toHaveBeenLastCalledWith('user-a', {
      displayName: 'Bea',
      locale: 'en',
      wallView: 'half',
    });

    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);
  });

  it('saves a genuine edit after a completed save exactly once', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');

    harness.local.playerName = 'Ana';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(1);

    harness.local.playerName = 'Bea';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);

    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(2);
    expect(harness.repo.updateProfile).toHaveBeenLastCalledWith('user-a', {
      displayName: 'Bea',
      locale: 'en',
      wallView: 'half',
    });

    await vi.advanceTimersByTimeAsync(5000);
    expect(harness.repo.updateProfile).toHaveBeenCalledTimes(2);
  });

  it('flushes pending changes before a user-initiated sign-out and restores guest values', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');
    harness.local.playerName = 'Pendiente';
    harness.controller.gameChanged();

    await harness.controller.signOut();

    expect(harness.repo.updateProfile).toHaveBeenCalledWith('user-a', {
      displayName: 'Pendiente',
      locale: 'en',
      wallView: 'half',
    });
    expect(harness.guestRestores).toBe(1);
    expect(harness.pauses.at(-1)).toBe(false);
    expect(harness.local.playerName).toBe(GUEST.playerName);
  });

  it('drops a pending save on an external sign-out but keeps the local value', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');
    harness.local.playerName = 'Sin token';
    harness.controller.gameChanged();

    await harness.controller.signOut({ flush: false });

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.guestRestores).toBe(1);
  });

  it('shows the save error and keeps the local value when the write fails', async () => {
    const harness = createHarness();
    await harness.controller.signIn('user-a');
    harness.repo.updateProfile.mockRejectedValueOnce(new Error('offline'));

    harness.local.playerName = 'Guardada localmente';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(1500);

    expect(harness.saveErrors).toBe(1);
    expect(harness.local.playerName).toBe('Guardada localmente');
    expect(harness.controller.userId).toBe('user-a');
  });

  it('falls back to local values when restore fails', async () => {
    const harness = createHarness();
    harness.repo.load.mockRejectedValueOnce(new Error('offline'));

    await harness.controller.signIn('user-a');

    expect(harness.applied).toHaveLength(0);
    expect(harness.local.playerName).toBe(GUEST.playerName);
    expect(harness.pauses[0]).toBe(true);
  });

  it('never carries account A values into account B or guest state', async () => {
    const harness = createHarness({
      snapshot: snapshot('Cuenta A', 'es', { topColor: 5 }),
    });
    await harness.controller.signIn('user-a');
    expect(harness.local.playerName).toBe('Cuenta A');

    harness.repo.load.mockResolvedValueOnce(snapshot('Cuenta B', 'en', { topColor: 2 }));
    await harness.controller.signOut();
    expect(harness.local.playerName).toBe(GUEST.playerName);

    await harness.controller.signIn('user-b');
    expect(harness.local.playerName).toBe('Cuenta B');
    expect(harness.local.appearance.topColor).toBe(2);
    expect(harness.applied.map((entry) => entry.displayName)).toEqual(['Cuenta A', 'Cuenta B']);
  });

  it('hydrates the wallet from the signed-in account row', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        wallet: { coins: 4321, gems: 17 },
      },
    });
    await harness.controller.signIn('user-a');

    expect(harness.wallets).toEqual([{ coins: 4321, gems: 17 }]);
  });

  it('falls back to the starting balances when the wallet row is missing', async () => {
    const harness = createHarness({
      snapshot: snapshot('Cuenta', 'es', { topColor: 2 }),
    });
    await harness.controller.signIn('user-a');

    expect(harness.wallets).toEqual([{ coins: STARTING_COINS, gems: STARTING_GEMS }]);
  });

  it('rejects malformed wallet values instead of writing or clamping them', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        wallet: { coins: -5, gems: 'not-a-number' },
      },
    });
    await harness.controller.signIn('user-a');

    expect(harness.wallets).toEqual([{ coins: STARTING_COINS, gems: STARTING_GEMS }]);
  });

  it('resets the wallet to starting balances on sign-out', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        wallet: { coins: 900, gems: 4 },
      },
    });
    await harness.controller.signIn('user-a');
    await harness.controller.signOut();

    expect(harness.walletResets).toBe(1);
  });

  it('loads an existing wallet without writing any account rows', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        wallet: { coins: 2500, gems: 1 },
      },
    });
    await harness.controller.signIn('user-a');
    await harness.controller.signOut();

    expect(harness.repo.createProfile).not.toHaveBeenCalled();
    expect(harness.repo.createCharacter).not.toHaveBeenCalled();
    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
  });

  it('does not arm a character save when wallet hydration fires the store', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        wallet: { coins: 2500, gems: 1 },
      },
    });
    await harness.controller.signIn('user-a');
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
  });

  it('does not patch migrated guest values when first-sign-in wallet hydration fires the store', async () => {
    const harness = createHarness({
      snapshot: { profile: null, character: null, wallet: { coins: 2000, gems: 0 } },
    });
    await harness.controller.signIn('user-a');
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.createProfile).toHaveBeenCalledTimes(1);
    expect(harness.repo.createCharacter).toHaveBeenCalledTimes(1);
    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
  });

  it('does not write character rows when a wallet-only change lands mid-session', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        wallet: { coins: 2500, gems: 1 },
      },
    });
    await harness.controller.signIn('user-a');

    // A wallet-only store update fires the subscription without changing the
    // character snapshot. It must not arm a save.
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
  });

  it('does not arm a save when an unrelated store change lands during the account load', async () => {
    const harness = createHarness();
    let release: () => void = () => undefined;
    harness.repo.load.mockImplementationOnce(
      () =>
        new Promise<AccountSnapshot>((resolve) => {
          release = () => resolve(snapshot('Cuenta', 'es', { topColor: 2 }));
        }),
    );

    const signingIn = harness.controller.signIn('user-a');
    // The game loop writes local position many times a second. It is not part
    // of the character key, but it used to arm a save while the load was in
    // flight and lastObserved was still empty.
    harness.controller.gameChanged();
    release();
    await signingIn;
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
    expect(harness.applied[0]?.displayName).toBe('Cuenta');
  });

  it('does not arm a character save when a failed restore resets the wallet', async () => {
    const harness = createHarness();
    harness.repo.load.mockRejectedValueOnce(new Error('offline'));

    await harness.controller.signIn('user-a');
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
    expect(harness.walletResets).toBe(1);
  });

  it('hydrates owned items and equipment from the account', async () => {
    const cosmetics = {
      ownedItems: ['top.kinetik.track-tee'],
      equipment: { top: 'top.kinetik.track-tee' },
    };
    const harness = createHarness({
      snapshot: { ...snapshot('Cuenta', 'es', { topColor: 2 }), cosmetics },
    });
    await harness.controller.signIn('user-a');

    expect(harness.cosmetics).toEqual([cosmetics]);
  });

  it('applies an empty wardrobe when the shop tables could not be read', async () => {
    const harness = createHarness({
      snapshot: { ...snapshot('Cuenta', 'es', { topColor: 2 }), cosmetics: null },
    });
    await harness.controller.signIn('user-a');

    expect(harness.cosmetics).toEqual([{ ownedItems: [], equipment: null }]);
    expect(harness.applied).toHaveLength(1);
  });

  it('clears the wardrobe on sign-out and after a failed restore', async () => {
    const harness = createHarness({ snapshot: snapshot('Cuenta', 'es', { topColor: 2 }) });
    await harness.controller.signIn('user-a');
    await harness.controller.signOut();
    expect(harness.cosmeticResets).toBe(1);

    const failing = createHarness();
    failing.repo.load.mockRejectedValueOnce(new Error('offline'));
    await failing.controller.signIn('user-a');
    expect(failing.cosmeticResets).toBe(1);
  });

  it('does not arm a character save when the wardrobe hydrates', async () => {
    const harness = createHarness({
      snapshot: {
        ...snapshot('Cuenta', 'es', { topColor: 2 }),
        cosmetics: { ownedItems: ['top.kinetik.track-tee'], equipment: {} },
      },
    });
    await harness.controller.signIn('user-a');
    await vi.advanceTimersByTimeAsync(5000);

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
  });

  it('writes nothing in guest mode', async () => {
    const harness = createHarness();
    harness.local.playerName = 'Solo invitada';
    harness.controller.gameChanged();
    await vi.advanceTimersByTimeAsync(5000);
    await harness.controller.flush();

    expect(harness.repo.updateProfile).not.toHaveBeenCalled();
    expect(harness.repo.updateCharacter).not.toHaveBeenCalled();
    expect(harness.repo.createProfile).not.toHaveBeenCalled();
    expect(harness.pauses).toHaveLength(0);
  });

  it('uses the default locale when the stored locale is unknown', async () => {
    const payload = buildSavePayload({ ...GUEST, locale: 'fr' as Locale });
    expect(payload?.profile.locale).toBe(DEFAULT_LOCALE);
  });
});
