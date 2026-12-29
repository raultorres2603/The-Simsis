#!/usr/bin/env node
/**
 * The copy of every day (`.github/workflows/daily-backup.yml`). It only reads the database, with an
 * environment of its own that cannot deploy.
 */
import process from 'node:process';
import { backUpDatabase } from './database.mjs';
import { databaseUrl } from './databaseUrl.mjs';
import { DAILY_SECRETS, DAILY_VARIABLES, requireEnv } from './requirements.mjs';

async function main() {
  const names = [...DAILY_VARIABLES, ...DAILY_SECRETS, 'GITHUB_TOKEN'];
  const values = requireEnv(process.env, names);
  const url = databaseUrl({
    host: values.SUPABASE_POOLER_HOST,
    projectRef: values.SUPABASE_PROJECT_REF,
    password: values.SUPABASE_DB_PASSWORD,
  });
  // GitHub hides the password in the log, but not the way it is written inside an address.
  console.log(`::add-mask::${encodeURIComponent(values.SUPABASE_DB_PASSWORD)}`);
  const name = await backUpDatabase({
    certificate: values.BACKUP_CERTIFICATE,
    repository: values.BACKUP_REPOSITORY,
    deployKey: values.BACKUP_DEPLOY_KEY,
    githubToken: values.GITHUB_TOKEN,
    kind: 'daily',
    target: [`--remote=${url}`],
  });
  console.log(`Saved as ${name}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
