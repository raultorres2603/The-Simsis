import { CONFIG_VARIABLES } from './productionConfig.mjs';

/** Everything GitHub must hold before a release. What each one is for: docs/technical/deployment.md */
export const REPOSITORY_VARIABLES = Object.values(CONFIG_VARIABLES);
export const ENVIRONMENT_VARIABLES = [
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_PAGES_PROJECT',
  'SUPABASE_PROJECT_REF',
  'BACKUP_REPOSITORY',
  'BACKUP_CERTIFICATE',
];
export const ENVIRONMENT_SECRETS = [
  'CLOUDFLARE_API_TOKEN',
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_DB_PASSWORD',
  'SUPABASE_SERVICE_ROLE_KEY',
  'BACKUP_DEPLOY_KEY',
  'SMOKE_EMAIL_A',
  'SMOKE_EMAIL_B',
  'SMOKE_PASSWORD',
];

/** The environment `backups`, which only the daily copy uses. */
export const DAILY_VARIABLES = [
  'SUPABASE_PROJECT_REF',
  'SUPABASE_POOLER_HOST',
  'BACKUP_REPOSITORY',
  'BACKUP_CERTIFICATE',
];
export const DAILY_SECRETS = ['SUPABASE_DB_PASSWORD', 'BACKUP_DEPLOY_KEY'];

/** Running a job again keeps the original actor, so both are checked, in every job with secrets. */
export function requireOwner(env) {
  const names = ['GITHUB_ACTOR', 'GITHUB_TRIGGERING_ACTOR', 'GITHUB_REPOSITORY_OWNER'];
  const values = requireEnv(env, names);
  const owner = values.GITHUB_REPOSITORY_OWNER;
  if (values.GITHUB_ACTOR !== owner || values.GITHUB_TRIGGERING_ACTOR !== owner) {
    throw new Error('Only the owner of the repository changes production');
  }
}

export function requireEnv(env, names) {
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length > 0) throw new Error(`Not configured: ${missing.join(', ')}`);
  return Object.fromEntries(names.map((name) => [name, env[name].trim()]));
}
