import type { AuthStatus } from '../auth/useAuthStore';

export type BootView = 'loading' | 'login' | 'plaza';

export interface BootViewInput {
  /** True once the scene has compiled and the boot assets are cached. */
  ready: boolean;
  authStatus: AuthStatus;
}

/**
 * Single source of truth for what the entry screen shows.
 *
 * The boot sequence owns the first paint: the plaza canvas and the boot screen
 * are the only things mounted until the stored session has been read. A valid
 * session then waits for the world and goes straight to the plaza with no login
 * screen in between. A missing, expired, revoked, or rejected session shows the
 * login panel immediately: the world keeps preloading behind the blurred
 * backdrop instead of making the player wait on a loading bar to type. `pending`
 * stays on the login panel because it is a sign-in attempt started there.
 */
export function bootViewFor({ ready, authStatus }: BootViewInput): BootView {
  if (authStatus === 'booting') return 'loading';
  if (authStatus === 'signed-in') return ready ? 'plaza' : 'loading';
  return 'login';
}
