import { DEFAULT_WALL_VIEW, STARTING_COINS, STARTING_GEMS } from '@the-simsis/game-config';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from './useGameStore';

describe('game store wallet', () => {
  beforeEach(() => {
    useGameStore.getState().resetWallet();
  });

  it('starts a guest at the shared starting balances', () => {
    const state = useGameStore.getState();
    expect(state.coins).toBe(STARTING_COINS);
    expect(state.gems).toBe(STARTING_GEMS);
  });

  it('applies an account wallet and resets to starting values', () => {
    const state = useGameStore.getState();
    state.setWallet({ coins: 4321, gems: 17 });
    expect(useGameStore.getState().coins).toBe(4321);
    expect(useGameStore.getState().gems).toBe(17);

    useGameStore.getState().resetWallet();
    expect(useGameStore.getState().coins).toBe(STARTING_COINS);
    expect(useGameStore.getState().gems).toBe(STARTING_GEMS);
  });

  it('forgets the wall view of the account that left', () => {
    useGameStore.getState().setWallView('full');
    useGameStore.getState().resetWallet();
    expect(useGameStore.getState().wallView).toBe(DEFAULT_WALL_VIEW);
  });

  it('never persists wallet balances in the guest key', () => {
    const state = useGameStore.getState();
    state.setWallet({ coins: 4321, gems: 17 });
    const partialize = useGameStore.persist.getOptions().partialize;
    expect(partialize).toBeTypeOf('function');
    const persisted = partialize?.(useGameStore.getState()) as Record<string, unknown>;
    expect(persisted).not.toHaveProperty('coins');
    expect(persisted).not.toHaveProperty('gems');
  });
});
