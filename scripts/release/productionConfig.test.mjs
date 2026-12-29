import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { hashProblems, textProblems, webBuildProblems } from './bundleFiles.mjs';
import {
  CONFIG_VARIABLES,
  VALIDATION_CONFIG,
  configProblems,
  readProductionConfig,
  webBuildVariables,
  workerProductionConfig,
} from './productionConfig.mjs';
import { authConfigProblems, expectedAuthConfig } from './supabaseManagement.mjs';

const jwt = (role) =>
  ['{"alg":"HS256"}', JSON.stringify({ role }), 'signature']
    .map((part) => Buffer.from(part).toString('base64url'))
    .join('.');

test('refuses a configuration that is not of production', () => {
  assert.deepEqual(configProblems(VALIDATION_CONFIG), []);
  assert.throws(() => readProductionConfig({}), new RegExp(CONFIG_VARIABLES.webOrigin));
  const wrong = [
    { webOrigin: 'http://localhost:5173' },
    { webOrigin: 'https://localhost' },
    { webOrigin: 'https://a.pages.dev/' },
    { gameServerUrl: 'ws://game.example.com' },
    { gameServerUrl: 'https://game.example.com' },
    { apiUrl: 'https://127.0.0.1' },
    { supabaseUrl: 'https://example.com' },
    { supabasePublishableKey: 'sb_secret_abcdefghijk' },
    { supabasePublishableKey: jwt('service_role') },
  ];
  for (const change of wrong) {
    const problems = configProblems({ ...VALIDATION_CONFIG, ...change });
    assert.equal(problems.length, 1, JSON.stringify(change));
    assert.ok(!problems[0].includes(Object.values(change)[0]), 'the value is not repeated');
  }
  const legacy = { ...VALIDATION_CONFIG, supabasePublishableKey: jwt('anon') };
  assert.deepEqual(configProblems(legacy), []);
});

test('the Workers of production keep their name and rooms and lose what is local', () => {
  const release = { version: 'v1.0.0', commit: 'abc' };
  const game = workerProductionConfig('game-server', VALIDATION_CONFIG, release);
  assert.equal(game.name, 'the-simsis-game-server');
  assert.deepEqual(game.durable_objects.bindings, [
    { name: 'PLAZA_ROOM', class_name: 'PlazaRoom' },
  ]);
  assert.deepEqual(game.migrations[0], { tag: 'v1', new_sqlite_classes: ['PlazaRoom'] });
  assert.equal(game.vars.ALLOWED_ORIGINS, VALIDATION_CONFIG.webOrigin);
  assert.equal(game.vars.RELEASE_VERSION, 'v1.0.0');
  assert.equal(game.preview_urls, false);
  const api = workerProductionConfig('api', VALIDATION_CONFIG, release);
  assert.equal(api.name, 'the-simsis-api');
  for (const config of [game, api]) {
    assert.doesNotMatch(JSON.stringify(config), /localhost|127\.0\.0\.1|ALLOW_GUESTS|SERVICE_ROLE/);
  }
});

test('finds a mistake inside the web client and accepts the words of the libraries', () => {
  const mistakes = [
    'fetch("http://localhost:8787")',
    'new WebSocket("ws://game")',
    'sb_secret_abcdefghijklm',
    jwt('service_role'),
    'postgres://user:pass@host',
  ];
  mistakes.forEach((text) => assert.equal(textProblems(text).length, 1, text));
  const library =
    'e.replace(`ws://`,`http://`);x=`http://localhost:9999`;k.startsWith(`sb_secret_`)';
  assert.deepEqual(textProblems(`${library}${jwt('anon')}`), []);
});

test('the web build must have its values and a hash in the name of what is cached', () => {
  const folder = mkdtempSync(join(tmpdir(), 'simsis-test-'));
  try {
    const variables = webBuildVariables(VALIDATION_CONFIG);
    mkdirSync(join(folder, 'assets'));
    writeFileSync(join(folder, 'assets', 'index-AbCd_123.js'), Object.values(variables).join());
    assert.deepEqual(webBuildProblems(folder, variables), []);
    writeFileSync(join(folder, 'assets', 'plain.js'), '');
    assert.deepEqual(webBuildProblems(folder, variables), ['assets/plain.js has no hash']);
    const other = { ...variables, VITE_SUPABASE_URL: 'https://other.example' };
    assert.match(webBuildProblems(folder, other).join(), /VITE_SUPABASE_URL is not in the code/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('names every file that changed, is missing or was added', () => {
  assert.deepEqual(hashProblems({ a: '1', b: '2' }, { a: '1', b: '3', c: '4' }), ['b', 'c']);
  assert.deepEqual(hashProblems({ a: '1' }, {}), ['a']);
});

test('the accounts of production confirm their email and never send anybody to a local address', () => {
  const expected = expectedAuthConfig('https://game.example');
  assert.equal(expected.mailer_autoconfirm, false);
  assert.equal(expected.external_anonymous_users_enabled, false);
  assert.equal(expected.uri_allow_list, 'https://game.example,https://game.example/');
  assert.doesNotMatch(JSON.stringify(expected), /localhost|127\.0\.0\.1/);
  const actual = { ...expected, smtp_user: 'u', smtp_admin_email: 'e' };
  assert.deepEqual(authConfigProblems(expected, actual), []);
  assert.deepEqual(authConfigProblems(expected, { ...actual, mailer_autoconfirm: true }), [
    'mailer_autoconfirm',
  ]);
  assert.deepEqual(authConfigProblems(expected, expected), ['smtp_user', 'smtp_admin_email']);
});
