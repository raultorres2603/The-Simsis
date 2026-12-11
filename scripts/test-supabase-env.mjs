// Offline unit tests for scripts/supabase-env.mjs (TASK-028 Slice B).
// Run with: node --test scripts/test-supabase-env.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyEnvValues,
  maskValue,
  parseEnvLines,
  readEnvLines,
  readStatus,
} from './supabase-env.mjs';

const START_HINT = 'supabase start --runtime podman --eager';

test('parseEnvLines reads plain, exported, quoted, and commented lines', () => {
  const entries = parseEnvLines([
    '# comment',
    'VITE_SUPABASE_URL=http://127.0.0.1:54321',
    'export SUPABASE_URL="http://127.0.0.1:54321"',
    '',
    "QUOTED='value'",
  ]);
  assert.equal(entries.get('VITE_SUPABASE_URL').value, 'http://127.0.0.1:54321');
  assert.equal(entries.get('SUPABASE_URL').value, 'http://127.0.0.1:54321');
  assert.equal(entries.get('QUOTED').value, 'value');
  assert.equal(entries.get('COMMENT'), undefined);
});

test('applyEnvValues updates known keys in place and appends missing ones', () => {
  const { lines, changes } = applyEnvValues(
    ['# keep me', 'VITE_GAME_SERVER_URL=ws://localhost:8788', 'VITE_SUPABASE_URL=http://old'],
    { VITE_SUPABASE_URL: 'http://new', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' },
  );
  assert.deepEqual(lines, [
    '# keep me',
    'VITE_GAME_SERVER_URL=ws://localhost:8788',
    'VITE_SUPABASE_URL=http://new',
    'VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test',
  ]);
  assert.deepEqual(
    changes.map((change) => [change.key, change.changed]),
    [
      ['VITE_SUPABASE_URL', true],
      ['VITE_SUPABASE_PUBLISHABLE_KEY', true],
    ],
  );
});

test('applyEnvValues reports unchanged values without rewriting them', () => {
  const { lines, changes } = applyEnvValues(['SUPABASE_URL=http://127.0.0.1:54321'], {
    SUPABASE_URL: 'http://127.0.0.1:54321',
  });
  assert.deepEqual(lines, ['SUPABASE_URL=http://127.0.0.1:54321']);
  assert.equal(changes[0].changed, false);
});

test('readEnvLines handles empty files, CRLF, and a trailing newline', () => {
  assert.deepEqual(readEnvLines(''), []);
  assert.deepEqual(readEnvLines('A=1\r\nB=2\r\n'), ['A=1', 'B=2']);
});

test('maskValue never prints a full key-like value', () => {
  assert.equal(
    maskValue('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_abcdefghijklmnop'),
    'sb_publishab…mnop',
  );
  assert.equal(maskValue('VITE_SUPABASE_URL', 'http://127.0.0.1:54321'), 'http://127.0.0.1:54321');
});

test('readStatus returns only the API URL and publishable key', () => {
  const status = readStatus(() =>
    JSON.stringify({
      env: {
        API_URL: 'http://127.0.0.1:54321',
        PUBLISHABLE_KEY: 'sb_publishable_test',
        SECRET_KEY: 'sb_secret_do_not_select',
        SERVICE_ROLE_KEY: 'service_role_do_not_select',
      },
    }),
  );
  assert.deepEqual(status, {
    apiUrl: 'http://127.0.0.1:54321',
    publishableKey: 'sb_publishable_test',
  });
});

test('readStatus fails loudly with the start command when the stack is down', () => {
  assert.throws(
    () =>
      readStatus(() => {
        throw new Error('no such container');
      }),
    (error) => error.message.includes(START_HINT),
  );
  assert.throws(
    () =>
      readStatus(() =>
        JSON.stringify({ error: { code: 'StatusDbInspectError', message: 'not running' } }),
      ),
    (error) => error.message.includes(START_HINT),
  );
  assert.throws(
    () => readStatus(() => JSON.stringify({ readiness: 'unavailable', env: {} })),
    (error) => error.message.includes(START_HINT),
  );
});

test('readStatus rejects a status payload without the publishable key', () => {
  assert.throws(
    () => readStatus(() => JSON.stringify({ env: { API_URL: 'http://127.0.0.1:54321' } })),
    (error) => error.message.includes(START_HINT),
  );
});
