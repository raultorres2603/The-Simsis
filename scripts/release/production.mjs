#!/usr/bin/env node
/**
 * Changes production, one phase for each step of `.github/workflows/release.yml` and
 * `rollback.yml`. It only runs there: the credentials are in the `production` environment.
 *
 *   node scripts/release/production.mjs <phase>
 *
 * `state.json`, in DEPLOYMENT_DIR, carries what one phase tells the next one. It has no secrets and
 * is kept as evidence of the deployment.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { createCloudflare } from './cloudflare.mjs';
import * as database from './database.mjs';
import { createStateFile } from './deploymentState.mjs';
import { createGitHub } from './github.mjs';
import { REPO_ROOT, WRANGLER } from './paths.mjs';
import { PHASES } from './phases.mjs';
import { accountProblems } from './preflight.mjs';
import { requireEnv } from './requirements.mjs';
import { runSmoke } from './smoke.mjs';
import { createSupabaseManagement } from './supabaseManagement.mjs';

const { env } = process;

/** Made when a phase asks for them: each step of the workflow has only the credentials it uses. */
const tools = {
  accountProblems,
  database,
  runSmoke,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  github() {
    const values = requireEnv(env, ['GITHUB_TOKEN', 'GITHUB_REPOSITORY']);
    return createGitHub({ token: values.GITHUB_TOKEN, repository: values.GITHUB_REPOSITORY });
  },
  cloudflare() {
    const names = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_PAGES_PROJECT'];
    const values = requireEnv(env, names);
    return createCloudflare({
      token: values.CLOUDFLARE_API_TOKEN,
      accountId: values.CLOUDFLARE_ACCOUNT_ID,
      pagesProject: values.CLOUDFLARE_PAGES_PROJECT,
    });
  },
  supabase() {
    const values = requireEnv(env, ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF']);
    return createSupabaseManagement({
      token: values.SUPABASE_ACCESS_TOKEN,
      projectRef: values.SUPABASE_PROJECT_REF,
    });
  },
  /** Runs Wrangler and returns what it says that it did, one entry for each result. */
  wrangler(args) {
    const folder = mkdtempSync(join(tmpdir(), 'simsis-wrangler-'));
    const output = join(folder, 'output.jsonl');
    try {
      execFileSync(WRANGLER, args, {
        cwd: REPO_ROOT,
        stdio: 'inherit',
        env: { ...env, WRANGLER_SEND_METRICS: 'false', WRANGLER_OUTPUT_FILE_PATH: output },
      });
      return readFileSync(output, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
};

async function main() {
  const phase = PHASES[process.argv[2]];
  if (!phase) throw new Error(`Phases: ${Object.keys(PHASES).join(', ')}`);
  const { DEPLOYMENT_DIR } = requireEnv(env, ['DEPLOYMENT_DIR']);
  await phase({ env, tools, state: createStateFile(DEPLOYMENT_DIR) });
}

main().catch((error) => {
  // Without the stack: the message is written for the owner and holds no value.
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
