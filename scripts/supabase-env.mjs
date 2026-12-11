#!/usr/bin/env node
// Generate local Supabase environment values from the running stack (TASK-028 Slice B).
//
// The local stack allocates dynamic host ports per run, so .env.local and
// apps/game-server/.dev.vars must be regenerated after a restart. This script reads
// `supabase status`, updates only the keys the app consumes, keeps every unrelated
// line, and never prints or writes a secret or service-role value.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = resolve(SCRIPT_DIR, '..');
export const ENV_LOCAL_PATH = join(REPO_ROOT, '.env.local');
export const DEV_VARS_PATH = join(REPO_ROOT, 'apps', 'game-server', '.dev.vars');
export const START_COMMAND = 'supabase start --runtime podman --eager';

const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/;

export function unquote(value) {
  if (value.length < 2) {
    return value;
  }
  const quoted =
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"));
  return quoted ? value.slice(1, -1) : value;
}

export function readEnvLines(text) {
  if (text === '') {
    return [];
  }
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

export function parseEnvLines(lines) {
  const entries = new Map();
  lines.forEach((line, index) => {
    const match = line.match(ENV_LINE);
    if (match) {
      entries.set(match[1], { index, value: unquote(match[2].trim()) });
    }
  });
  return entries;
}

// Replace the given keys in place and append the missing ones, keeping comments and
// unrelated keys untouched. Returns the new lines plus a per-key change record.
export function applyEnvValues(lines, values) {
  const next = [...lines];
  const entries = parseEnvLines(next);
  const changes = [];
  for (const [key, value] of Object.entries(values)) {
    const existing = entries.get(key);
    if (existing) {
      changes.push({ key, from: existing.value, to: value, changed: existing.value !== value });
      next[existing.index] = `${key}=${value}`;
    } else {
      changes.push({ key, from: null, to: value, changed: true });
      entries.set(key, { index: next.length, value });
      next.push(`${key}=${value}`);
    }
  }
  return { lines: next, changes };
}

export function maskValue(key, value) {
  if (/KEY|SECRET|TOKEN|PASSWORD/i.test(key)) {
    if (value.length <= 12) {
      return `${value.slice(0, 4)}…`;
    }
    return `${value.slice(0, 12)}…${value.slice(-4)}`;
  }
  return value;
}

export function readStatus(run = execFileSync) {
  let raw;
  try {
    raw = run('supabase', ['status', '--output-format', 'json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    throw new Error(`local Supabase stack is not running. Start it with: ${START_COMMAND}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`could not parse supabase status output. Start it with: ${START_COMMAND}`);
  }
  const env = parsed?.env;
  if (!env || parsed.error || parsed.readiness === 'unavailable') {
    throw new Error(`local Supabase stack is not running. Start it with: ${START_COMMAND}`);
  }
  const apiUrl = env.API_URL;
  const publishableKey = env.PUBLISHABLE_KEY;
  if (!apiUrl || !publishableKey) {
    throw new Error(
      `supabase status reported no API_URL or PUBLISHABLE_KEY. Start it with: ${START_COMMAND}`,
    );
  }
  // Only these two values leave this function; secret and service-role keys are ignored.
  return { apiUrl, publishableKey };
}

export function updateEnvFile(path, values) {
  const existing = existsSync(path) ? readEnvLines(readFileSync(path, 'utf8')) : [];
  const { lines, changes } = applyEnvValues(existing, values);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${lines.join('\n')}\n`);
  return changes;
}

export function summarize(path, changes) {
  const rows = changes.map((change) => {
    const state = change.from === null ? 'added' : change.changed ? 'updated' : 'unchanged';
    return `  ${change.key}=${maskValue(change.key, change.to)} (${state})`;
  });
  return `${path}\n${rows.join('\n')}`;
}

function main() {
  let status;
  try {
    status = readStatus();
  } catch (error) {
    console.error(`supabase-env: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const envChanges = updateEnvFile(ENV_LOCAL_PATH, {
    VITE_SUPABASE_URL: status.apiUrl,
    VITE_SUPABASE_PUBLISHABLE_KEY: status.publishableKey,
  });
  const devVarsChanges = updateEnvFile(DEV_VARS_PATH, {
    SUPABASE_URL: status.apiUrl,
  });

  console.log(summarize('.env.local', envChanges));
  console.log(summarize('apps/game-server/.dev.vars', devVarsChanges));
  console.log('Supabase env files are current.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
