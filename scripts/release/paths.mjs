import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const MIGRATIONS_DIR = join(REPO_ROOT, 'supabase', 'migrations');
/** Workers of the game, in the order they are deployed. The folder of each one inside `apps/`. */
export const WORKERS = ['api', 'game-server'];
/** The Wrangler of the lockfile. */
export const WRANGLER = join(REPO_ROOT, 'apps', 'api', 'node_modules', '.bin', 'wrangler');
/** Files of a release bundle. */
export const BUNDLE = { manifest: 'manifest.json', web: 'web', workers: 'workers' };
