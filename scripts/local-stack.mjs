#!/usr/bin/env node
// One local start path for TASK-029: the Supabase CLI stack plus the Compose app
// stack. `pnpm local:up` starts both and exports the generated publishable values
// for Compose interpolation (building fresh images first); `pnpm local:down` stops both. No secrets are printed.
import { execFileSync, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readStatus } from './supabase-env.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = resolve(SCRIPT_DIR, '..');
export const SUPABASE_START = 'supabase start --runtime podman --eager';
export const SELINUX_HINT = 'chcon -R -t container_file_t "$HOME/.supabase/stacks"';
const SUPABASE_ENV_SCRIPT = join(SCRIPT_DIR, 'supabase-env.mjs');

// `up` always rebuilds first so a stale image is never reused. VITE_SUPABASE_* are
// build-time values, so both steps receive the same generated Compose env.
export const COMPOSE_UP_STEPS = [
  {
    args: ['compose', 'build'],
    failure: 'podman compose build failed. Fix the build error above, then retry:\n  pnpm local:up',
  },
  {
    args: ['compose', 'up', '-d'],
    failure:
      'podman compose up failed. Check the compose provider and logs:\n  podman compose logs',
  },
];

export function parseEnvFile(text) {
  const values = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[2].trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values.set(match[1], value);
  }
  return values;
}

// The token issuer must stay the browser-facing loopback URL, but a container
// cannot reach the host loopback. Only the JWKS fetch moves to the host gateway.
export function deriveJwksUrl(apiUrl) {
  const url = new URL(apiUrl);
  const loopback = new Set(['127.0.0.1', '0.0.0.0', 'localhost', '::1']);
  const host = loopback.has(url.hostname) ? 'host.containers.internal' : url.hostname;
  const port = url.port ? `:${url.port}` : '';
  return `${url.protocol}//${host}${port}/auth/v1/.well-known/jwks.json`;
}

// TASK-055: the needs RPCs also run from inside the game-server container.
export function deriveRestUrl(apiUrl) {
  const url = new URL(apiUrl);
  const loopback = new Set(['127.0.0.1', '0.0.0.0', 'localhost', '::1']);
  const host = loopback.has(url.hostname) ? 'host.containers.internal' : url.hostname;
  const port = url.port ? `:${url.port}` : '';
  return `${url.protocol}//${host}${port}`;
}

// Public values only. The needs server key travels separately (localServerKeyEnv).
export function buildComposeEnv(status) {
  return {
    VITE_SUPABASE_URL: status.apiUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: status.publishableKey,
    SUPABASE_URL: status.apiUrl,
    SUPABASE_JWKS_URL: deriveJwksUrl(status.apiUrl),
    SUPABASE_REST_URL: deriveRestUrl(status.apiUrl),
  };
}

// TASK-055 fix: without a server key the game server reports needs as
// "unavailable", so `pnpm local:up` hands the local stack's own secret key to the
// game-server container. Only for a loopback (this machine's) stack; a key the
// developer exported in the shell wins. The key is never printed or written to a
// file; Compose passes it to the game-server service only, never the web image.
const LOOPBACK_HOSTS = new Set(['127.0.0.1', '0.0.0.0', 'localhost', '::1', '[::1]']);

export function localServerKeyEnv(statusEnv = {}, shellEnv = {}) {
  if (shellEnv.SUPABASE_SERVICE_ROLE_KEY) return {};
  let hostname;
  try {
    hostname = new URL(statusEnv.API_URL ?? '').hostname;
  } catch {
    return {};
  }
  if (!LOOPBACK_HOSTS.has(hostname)) return {};
  const key = statusEnv.SECRET_KEY || statusEnv.SERVICE_ROLE_KEY;
  return key ? { SUPABASE_SERVICE_ROLE_KEY: key } : {};
}

function readLocalServerKeyEnv() {
  try {
    const raw = execFileSync('supabase', ['status', '--output-format', 'json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return localServerKeyEnv(JSON.parse(raw)?.env ?? {}, process.env);
  } catch {
    return {};
  }
}

// The Supabase CLI keys a stack by project directory AND git branch, so switching
// branches in one checkout creates a second stack and leaves the first one running.
// `supabase stack list` is JSON: {"stacks":[{id, project_root, branch_context, owner}]}.
// Returns [] on any unexpected output so the guard can never block `up` or `down`.
export function parseStackList(text) {
  try {
    const stacks = JSON.parse(String(text ?? '')).stacks;
    return Array.isArray(stacks) ? stacks : [];
  } catch {
    return [];
  }
}

// Running stacks of the same project directory other than the current one. Stopped
// stacks report owner "unavailable". Other directories (worktrees) are never touched.
export function findStrayStacks(stacks, projectRoot, currentId = null) {
  return stacks.filter(
    (stack) =>
      stack?.project_root === projectRoot &&
      stack.id !== currentId &&
      stack.owner !== 'unavailable',
  );
}

// TASK-055 fix: `supabase start` only migrates a brand-new database. A stack that
// already exists keeps its old schema after `git pull` (needs, wallet and shop then
// fail), so `up` applies the pending migrations. It only adds; it never resets data.
export function applyPendingMigrations(runner) {
  try {
    const { stdout, stderr } = runner('supabase', ['migration', 'up']);
    const applied = [...`${stdout}\n${stderr}`.matchAll(/Applying migration (\S+\.sql)/g)];
    return { ok: true, applied: applied.map((match) => match[1]) };
  } catch (error) {
    return { ok: false, detail: String(error?.message ?? error) };
  }
}

export function serviceUrls(statusEnv = {}) {
  const rows = [['Web', 'http://localhost:5173/']];
  if (statusEnv.MAILPIT_URL) rows.push(['Mailpit', statusEnv.MAILPIT_URL]);
  if (statusEnv.API_URL) rows.push(['Supabase API', statusEnv.API_URL]);
  if (statusEnv.STUDIO_URL) rows.push(['Studio', statusEnv.STUDIO_URL]);
  return rows;
}

function fail(message) {
  console.error(`local-stack: ${message}`);
  process.exitCode = 1;
}

function ensureCommand(command, installHint) {
  const probe = spawnSync(command, ['--version'], { encoding: 'utf8' });
  if (probe.error?.code === 'ENOENT') {
    fail(`${command} is not installed. ${installHint}`);
    return false;
  }
  return true;
}

function run(command, args, options = {}) {
  execFileSync(command, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    ...options,
  });
}

const SECRET_LINE = /SECRET|SERVICE_ROLE|JWT_SECRET|ANON_KEY/i;

function sanitizeOutput(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .filter((line) => !SECRET_LINE.test(line))
    .join('\n')
    .trim();
}

// The CLI prints a machine-readable status payload on success that includes
// local-only secret keys. Capture it, keep only sanitized diagnostics, and never
// forward the success payload to the terminal.
function runCaptured(command, args) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  if (result.error) {
    throw result.error;
  }
  const stdout = sanitizeOutput(result.stdout);
  const stderr = sanitizeOutput(result.stderr);
  if (result.status !== 0) {
    const detail = `${stdout}\n${stderr}`.trim().split('\n').filter(Boolean).slice(-15).join('\n');
    const error = new Error(detail || `${command} exited with status ${result.status}`);
    error.stdout = stdout;
    error.stderr = stderr;
    throw error;
  }
  return { stdout, stderr };
}

function startCommandHint() {
  return `${SUPABASE_START}\nOn Fedora/SELinux, label the CLI data directory once:\n  ${SELINUX_HINT}`;
}

function statusOrStart() {
  try {
    return { status: readStatus(), started: false };
  } catch {
    console.log(`local-stack: starting the Supabase CLI stack (${SUPABASE_START})`);
    try {
      runCaptured('supabase', ['start', '--runtime', 'podman', '--eager']);
    } catch (error) {
      const output = `${error?.stdout ?? ''}\n${error?.stderr ?? ''}\n${error?.message ?? ''}`;
      if (/Permission denied|chown:/i.test(output)) {
        fail(`the Supabase CLI could not write its data directory.\nRun once:\n  ${SELINUX_HINT}`);
      } else {
        const detail = sanitizeOutput(error?.message ?? '');
        if (detail) console.error(detail);
        fail(`Supabase stack did not start. Retry with:\n  ${SUPABASE_START}`);
      }
      throw error;
    }
    return { status: readStatus(), started: true };
  }
}

function serviceUrlsFromStatus() {
  try {
    const raw = execFileSync('supabase', ['status', '--output-format', 'json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const env = JSON.parse(raw)?.env ?? {};
    // serviceUrls only selects display URLs and never exposes keys.
    return serviceUrls(env);
  } catch {
    return serviceUrls({});
  }
}

function readStackIdentity() {
  try {
    const raw = execFileSync('supabase', ['status', '--output-format', 'json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const identity = JSON.parse(raw)?.identity;
    if (identity?.id && identity.project_root) {
      return { id: identity.id, projectRoot: identity.project_root };
    }
  } catch {
    // Fall through: the guard is best effort.
  }
  return null;
}

// Stop (not destroy) stacks that an earlier branch of this checkout left running, so
// one checkout keeps exactly one Supabase stack. Data is preserved.
function stopStrayStacks({ id, projectRoot }) {
  let stacks;
  try {
    const raw = execFileSync('supabase', ['stack', 'list'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    stacks = parseStackList(raw);
  } catch {
    return;
  }
  for (const stray of findStrayStacks(stacks, projectRoot, id)) {
    const command = `supabase stop --stack ${stray.id}`;
    console.log(
      `local-stack: stopping the stack left running by ${stray.branch_context ?? 'another branch'}`,
    );
    try {
      runCaptured('supabase', ['stop', '--stack', stray.id]);
    } catch {
      console.error(`local-stack: could not stop it. Stop it manually with:\n  ${command}`);
    }
  }
}

function up() {
  if (!ensureCommand('supabase', 'Install it with: brew install supabase/tap/supabase')) return;
  if (!ensureCommand('podman', 'Install Podman and a Compose provider.')) return;

  let status;
  try {
    ({ status } = statusOrStart());
  } catch {
    return;
  }

  // A branch switch in this checkout makes the CLI open a new stack; stop the old one.
  const identity = readStackIdentity();
  if (identity) stopStrayStacks(identity);

  const migrations = applyPendingMigrations(runCaptured);
  if (!migrations.ok) {
    console.error(migrations.detail);
    fail(
      'could not apply the pending database migrations. Inspect them with:\n  supabase migration list',
    );
    return;
  }
  for (const name of migrations.applied) console.log(`local-stack: applied migration ${name}`);

  // Regenerate both gitignored env files from the live stack before Compose
  // starts, so a restarted stack never keeps stale ports.
  try {
    run(process.execPath, [SUPABASE_ENV_SCRIPT]);
  } catch {
    fail(`could not write the generated env files. Start the stack with:\n  ${startCommandHint()}`);
    return;
  }

  const serverKeyEnv = readLocalServerKeyEnv();
  const env = { ...process.env, ...buildComposeEnv(status), ...serverKeyEnv };
  for (const step of COMPOSE_UP_STEPS) {
    try {
      run('podman', step.args, { env });
    } catch {
      fail(step.failure);
      return;
    }
  }

  console.log('local-stack: up');
  for (const [label, url] of serviceUrlsFromStatus()) {
    console.log(`  ${label}: ${url}`);
  }
  console.log('  The account panel uses the generated publishable Supabase values.');
  console.log(
    process.env.SUPABASE_SERVICE_ROLE_KEY || serverKeyEnv.SUPABASE_SERVICE_ROLE_KEY
      ? '  Needs: enabled (the game server has a server key).'
      : '  Needs: unavailable (no server key in supabase status or the shell).',
  );
  console.log('  Stop everything with: pnpm local:down');
}

function down() {
  if (!ensureCommand('podman', 'Install Podman and a Compose provider.')) return;
  try {
    run('podman', ['compose', 'down']);
  } catch {
    console.error(
      'local-stack: podman compose down reported a failure; continuing to stop Supabase.',
    );
  }
  if (ensureCommand('supabase', 'Install it with: brew install supabase/tap/supabase')) {
    try {
      run('supabase', ['stop']);
    } catch {
      console.error(
        'local-stack: supabase stop reported a failure; the stack may already be stopped.',
      );
    }
  }
  // Also stop stacks that other branches of this checkout left running.
  try {
    stopStrayStacks({ id: null, projectRoot: realpathSync(REPO_ROOT) });
  } catch {
    // The guard is best effort.
  }
  console.log('local-stack: down');
}

function printHelp() {
  console.log(`Usage: node scripts/local-stack.mjs <up|down>

  up    Start the Supabase CLI stack if needed, apply pending database
        migrations (data is kept), regenerate .env.local and
        apps/game-server/.dev.vars, rebuild the Compose images, then start the
        Compose app stack. Both steps receive the generated publishable values.
  down  Stop the Compose app stack, then the Supabase CLI stack.
        The named database volume is preserved.

The Supabase CLI keeps one stack per checkout directory and git branch. Both
commands stop running stacks that another branch of this checkout left behind
(supabase stop --stack <id>); stacks of other worktrees are left alone.`);
}

export function main(argv = process.argv.slice(2)) {
  const command = argv[0];
  if (command === 'up') {
    up();
    return;
  }
  if (command === 'down') {
    down();
    return;
  }
  if (command === '--help' || command === '-h' || command === 'help') {
    printHelp();
    return;
  }
  console.error(`local-stack: unknown command "${command ?? ''}"`);
  printHelp();
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
