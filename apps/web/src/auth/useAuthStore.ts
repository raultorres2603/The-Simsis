import type { MessageKey } from '@the-simsis/game-config';
import { create } from 'zustand';

// Session/account domain state only. Appearance, name, and locale stay in
// useGameStore; this store never persists and never touches localStorage.
export type AuthStatus = 'guest' | 'signed-out' | 'pending' | 'signed-in';

export interface AuthUser {
  id: string;
  email: string | null;
}

interface AuthState {
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  error: MessageKey | null;
  notice: MessageKey | null;

  setGuest: () => void;
  setPending: () => void;
  setSignedIn: (user: AuthUser) => void;
  setSignedOut: (options?: { notice?: MessageKey }) => void;
  setError: (error: MessageKey) => void;
  setNotice: (notice: MessageKey) => void;
  clearFeedback: () => void;
  reset: () => void;
}

const initial = {
  status: 'guest' as AuthStatus,
  userId: null,
  email: null,
  error: null,
  notice: null,
};

export const useAuthStore = create<AuthState>()((set) => ({
  ...initial,

  setGuest: () => set({ ...initial }),
  setPending: () => set({ status: 'pending', error: null, notice: null }),
  setSignedIn: (user) =>
    set({
      status: 'signed-in',
      userId: user.id,
      email: user.email,
      error: null,
      notice: null,
    }),
  setSignedOut: (options) =>
    set({
      status: 'signed-out',
      userId: null,
      email: null,
      error: null,
      notice: options?.notice ?? null,
    }),
  setError: (error) => set({ error }),
  setNotice: (notice) => set({ error: null, notice }),
  clearFeedback: () => set({ error: null, notice: null }),
  reset: () => set({ ...initial }),
}));
