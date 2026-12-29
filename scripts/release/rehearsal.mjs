#!/usr/bin/env node
/**
 * Runs the checks of production against this computer: the files of a validation bundle, served by
 * the tools of Cloudflare, and the local Supabase stack. It never reaches a hosted service.
 *
 *   supabase start --eager
 *   node scripts/release/bundle.mjs --out <folder> --validation
 *   node scripts/release/rehearsal.mjs --bundle <folder>
 */
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { checkSecurityPosture } from './database.mjs';
import { BUNDLE, REPO_ROOT, WRANGLER } from './paths.mjs';
import { runSmoke } from './smoke.mjs';
import { createTestAccount, randomPassword } from './supabaseAdmin.mjs';

const PORTS = { web: 4183, api: 4187, 'game-server': 4188 };
const localUrl = (part, protocol = 'http') => `${protocol}://127.0.0.1:${PORTS[part]}`;
const STOP_TIMEOUT_MS = 5_000;

/** In its own group, because Wrangler starts other processes that must end with it. */
function startWrangler(args) {
  return spawn(WRANGLER, args, {
    cwd: REPO_ROOT,
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' },
  });
}

function startWorker(bundle, worker, variables) {
  return startWrangler([
    ...['dev', '--config', join(bundle, BUNDLE.workers, worker, 'wrangler.json')],
    ...['--port', String(PORTS[worker]), '--ip', '127.0.0.1', '--inspector-port', '0'],
    ...Object.entries(variables).flatMap(([name, value]) => ['--var', `${name}:${value}`]),
  ]);
}

const startWeb = (bundle) =>
  startWrangler([
    ...['pages', 'dev', join(bundle, BUNDLE.web), '--ip', '127.0.0.1'],
    ...['--port', String(PORTS.web), '--inspector-port', '0'],
  ]);

function stop(child) {
  const signal = (name) => {
    try {
      process.kill(-child.pid, name);
    } catch {
      // It already ended.
    }
  };
  return new Promise((resolveStop) => {
    if (child.exitCode !== null) return resolveStop();
    const timer = setTimeout(() => signal('SIGKILL'), STOP_TIMEOUT_MS);
    child.once('exit', () => {
      clearTimeout(timer);
      resolveStop();
    });
    signal('SIGTERM');
  });
}

function localSupabase() {
  const raw = execFileSync('supabase', ['status', '--output-format', 'json'], { encoding: 'utf8' });
  const { env } = JSON.parse(raw);
  return { url: env.API_URL, publishableKey: env.PUBLISHABLE_KEY, serviceKey: env.SECRET_KEY };
}

async function createAccount({ url, serviceKey }) {
  const email = `smoke.${randomBytes(6).toString('hex')}@example.test`;
  const password = randomPassword();
  await createTestAccount({ supabaseUrl: url, serviceKey, email, password });
  return { email, password };
}

async function main() {
  const { values } = parseArgs({ options: { bundle: { type: 'string' } } });
  if (!values.bundle) throw new Error('Usage: rehearsal.mjs --bundle <folder>');
  const bundle = resolve(values.bundle);
  const { version, commit, files } = JSON.parse(
    readFileSync(join(bundle, BUNDLE.manifest), 'utf8'),
  );
  const { url, publishableKey, serviceKey } = localSupabase();
  const config = {
    webOrigin: localUrl('web'),
    apiUrl: localUrl('api'),
    gameServerUrl: localUrl('game-server', 'ws'),
    supabaseUrl: url,
    supabasePublishableKey: publishableKey,
  };
  const origins = { ALLOWED_ORIGINS: config.webOrigin };
  const children = [
    startWeb(bundle),
    startWorker(bundle, 'api', origins),
    startWorker(bundle, 'game-server', {
      ...origins,
      SUPABASE_URL: url,
      SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    }),
  ];
  try {
    checkSecurityPosture([]);
    const accounts = [
      await createAccount({ url, serviceKey }),
      await createAccount({ url, serviceKey }),
    ];
    const results = await runSmoke({ scope: 'all', version, commit, config, accounts, files });
    if (results.some(({ ok }) => !ok)) throw new Error('The rehearsal failed');
    console.log('Rehearsal passed: local stack only, nothing was deployed');
  } finally {
    await Promise.all(children.map(stop));
  }
}

await main();
