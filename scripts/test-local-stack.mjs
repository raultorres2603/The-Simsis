#!/usr/bin/env node
// Offline unit tests for scripts/local-stack.mjs. No CLI, container, or stack is
// started; only the pure derivation helpers and the command sequence are covered.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyPendingMigrations,
  buildComposeEnv,
  COMPOSE_UP_STEPS,
  deriveJwksUrl,
  findStrayStacks,
  localServerKeyEnv,
  parseEnvFile,
  parseStackList,
  serviceUrls,
} from './local-stack.mjs';

test('parseEnvFile reads plain, quoted, exported, and unrelated lines', () => {
  const values = parseEnvFile(
    [
      '# comment',
      'VITE_SUPABASE_URL="http://127.0.0.1:23314"',
      "SUPABASE_JWKS_URL='http://host.containers.internal:23314/jwks'",
      'export A=1',
      'EMPTY=',
    ].join('\n'),
  );

  assert.equal(values.get('VITE_SUPABASE_URL'), 'http://127.0.0.1:23314');
  assert.equal(values.get('SUPABASE_JWKS_URL'), 'http://host.containers.internal:23314/jwks');
  assert.equal(values.get('A'), '1');
  assert.equal(values.get('EMPTY'), '');
  assert.equal(values.has('# comment'), false);
});

test('deriveJwksUrl moves loopback hosts to the container gateway and keeps the port', () => {
  assert.equal(
    deriveJwksUrl('http://127.0.0.1:23314'),
    'http://host.containers.internal:23314/auth/v1/.well-known/jwks.json',
  );
  assert.equal(
    deriveJwksUrl('http://0.0.0.0:54321'),
    'http://host.containers.internal:54321/auth/v1/.well-known/jwks.json',
  );
  assert.equal(
    deriveJwksUrl('http://localhost'),
    'http://host.containers.internal/auth/v1/.well-known/jwks.json',
  );
});

test('deriveJwksUrl keeps a non-loopback API host', () => {
  assert.equal(
    deriveJwksUrl('https://example.supabase.co'),
    'https://example.supabase.co/auth/v1/.well-known/jwks.json',
  );
});

test('buildComposeEnv exports only the public values the apps need', () => {
  const env = buildComposeEnv({
    apiUrl: 'http://127.0.0.1:23314',
    publishableKey: 'sb_publishable_example',
  });

  assert.deepEqual(env, {
    VITE_SUPABASE_URL: 'http://127.0.0.1:23314',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
    SUPABASE_URL: 'http://127.0.0.1:23314',
    SUPABASE_JWKS_URL: 'http://host.containers.internal:23314/auth/v1/.well-known/jwks.json',
    SUPABASE_REST_URL: 'http://host.containers.internal:23314',
  });
  assert.equal(
    Object.keys(env).some((key) => /SERVICE_ROLE|JWT_SECRET|SECRET_KEY/.test(key)),
    false,
  );
});

test('serviceUrls always lists the web app and optional stack endpoints', () => {
  assert.deepEqual(serviceUrls({}), [['Web', 'http://localhost:5173/']]);
  assert.deepEqual(
    serviceUrls({
      MAILPIT_URL: 'http://127.0.0.1:28110',
      API_URL: 'http://127.0.0.1:23314',
    }),
    [
      ['Web', 'http://localhost:5173/'],
      ['Mailpit', 'http://127.0.0.1:28110'],
      ['Supabase API', 'http://127.0.0.1:23314'],
    ],
  );
});

test('up builds fresh images before starting Compose, with retry hints', () => {
  assert.deepEqual(
    COMPOSE_UP_STEPS.map((step) => step.args),
    [
      ['compose', 'build'],
      ['compose', 'up', '-d'],
    ],
  );
  for (const step of COMPOSE_UP_STEPS) assert.match(step.failure, /failed\./);
  assert.match(COMPOSE_UP_STEPS[0].failure, /pnpm local:up/);
});

test('findStrayStacks selects only running stacks of the same directory other than the current one', () => {
  const root = '/work/The Simsis';
  const stacks = [
    { id: 'cur', project_root: root, branch_context: 'refs/heads/main', owner: 'reachable' },
    { id: 'old', project_root: root, branch_context: 'refs/heads/feat/a', owner: 'reachable' },
    { id: 'off', project_root: root, branch_context: 'refs/heads/feat/b', owner: 'unavailable' },
    { id: 'wt', project_root: '/work/other-worktree', owner: 'reachable' },
  ];

  assert.deepEqual(
    findStrayStacks(stacks, root, 'cur').map((stack) => stack.id),
    ['old'],
  );
  // On `down` the current stack is already stopped, so no id is excluded.
  assert.deepEqual(
    findStrayStacks(stacks, root).map((stack) => stack.id),
    ['cur', 'old'],
  );
  assert.deepEqual(findStrayStacks([], root, 'cur'), []);
});

test('parseStackList tolerates malformed output so the guard never blocks up or down', () => {
  assert.deepEqual(parseStackList('{"stacks":[{"id":"a"}]}'), [{ id: 'a' }]);
  assert.deepEqual(parseStackList('not json'), []);
  assert.deepEqual(parseStackList('{"stacks":"x"}'), []);
  assert.deepEqual(parseStackList(undefined), []);
});

test('localServerKeyEnv passes the loopback stack key to the game server only when the shell has none', () => {
  const local = { API_URL: 'http://127.0.0.1:23314', SECRET_KEY: 'sb_secret_local' };
  assert.deepEqual(localServerKeyEnv(local, {}), { SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_local' });
  // Legacy CLIs only report the service_role JWT.
  assert.deepEqual(
    localServerKeyEnv({ API_URL: 'http://localhost:54321', SERVICE_ROLE_KEY: 'eyJlegacy' }, {}),
    { SUPABASE_SERVICE_ROLE_KEY: 'eyJlegacy' },
  );
  // A developer-exported key wins; a non-loopback or missing stack yields nothing.
  assert.deepEqual(localServerKeyEnv(local, { SUPABASE_SERVICE_ROLE_KEY: 'mine' }), {});
  assert.deepEqual(
    localServerKeyEnv({ API_URL: 'https://abc.supabase.co', SECRET_KEY: 'sb_secret_hosted' }, {}),
    {},
  );
  assert.deepEqual(localServerKeyEnv({}, {}), {});
  assert.deepEqual(localServerKeyEnv({ API_URL: 'http://127.0.0.1:1' }, {}), {});
});

// TASK-055 fix: `supabase start` never applies new migrations to an existing
// database, so a long-lived branch stack kept an old schema (needs unavailable).
test('applyPendingMigrations runs `supabase migration up`, never a reset, and lists what ran', () => {
  const calls = [];
  const result = applyPendingMigrations((command, args) => {
    calls.push([command, ...args]);
    return {
      stdout: 'Local database is up to date.',
      stderr: 'Connecting...\nApplying migration 20261216000100_needs.sql...\n',
    };
  });

  assert.deepEqual(calls, [['supabase', 'migration', 'up']]);
  assert.deepEqual(result, { ok: true, applied: ['20261216000100_needs.sql'] });
  assert.deepEqual(
    applyPendingMigrations(() => ({ stdout: '', stderr: '' })),
    { ok: true, applied: [] },
  );
});

test('applyPendingMigrations reports a failed migration instead of starting on an old schema', () => {
  const result = applyPendingMigrations(() => {
    throw new Error('ERROR: relation already exists');
  });

  assert.deepEqual(result, { ok: false, detail: 'ERROR: relation already exists' });
});
