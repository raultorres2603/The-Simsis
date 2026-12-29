/**
 * Checks that production works, with two test accounts and an empty room. It writes only the
 * profiles of those accounts. `production.mjs` runs it; `rehearsal.mjs` runs the same
 * checks against a stack in this computer.
 */
import { requestJson } from './http.mjs';
import { checkChat, checkMovement, joinRoom, upgradeStatus } from './smokeRoom.mjs';
import {
  checkAuthSettings,
  checkPermissions,
  checkPersistence,
  createPlayerApi,
} from './smokeAccounts.mjs';
import { checkCacheRules, checkWebFiles } from './smokeWeb.mjs';

/**
 * A version takes a while to reach every place of Cloudflare, and a new address answers 5xx until its
 * network is ready. The limit is of time and not of attempts: when everything is down each attempt
 * is slow, and the job still needs time to restore the last release.
 */
const PATIENCE_MS = 60_000;
const RETRY_DELAY_MS = 3_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the server decided. Asking again would hide it: letting somebody in once is a failure. */
class FinalAnswer extends Error {}

export async function eventually(task, { now = Date.now, wait = sleep } = {}) {
  const deadline = now() + PATIENCE_MS;
  for (;;) {
    try {
      return await task();
    } catch (error) {
      if (error instanceof FinalAnswer || now() >= deadline) throw error;
      await wait(RETRY_DELAY_MS);
    }
  }
}

async function assertVersion(url, { version, commit }) {
  const { json } = await requestJson(url);
  if (json?.version !== version || json?.commit !== commit) {
    throw new Error(`${new URL(url).host} serves ${json?.version ?? 'an unknown version'}`);
  }
  return version;
}

export function assertStatus(status, expected) {
  if (status === expected) return;
  const message = `the answer is ${status} and not ${expected}`;
  throw status >= 500 ? new Error(message) : new FinalAnswer(message);
}

const assertRefused = (gameServerUrl, headers, expected) =>
  eventually(async () => assertStatus(await upgradeStatus(gameServerUrl, headers), expected));

function backendChecks({ config, ...release }) {
  const { apiUrl, gameServerUrl, webOrigin } = config;
  const gameHealth = `${gameServerUrl.replace(/^ws/, 'http')}/health`;
  const badToken = 'access-token, not-a-token';
  return [
    ['API version', () => eventually(() => assertVersion(`${apiUrl}/health`, release))],
    ['game server version', () => eventually(() => assertVersion(gameHealth, release))],
    [
      'another origin is refused',
      () => assertRefused(gameServerUrl, { origin: 'https://example.com' }, 403),
    ],
    [
      'local origin is refused',
      () => assertRefused(gameServerUrl, { origin: 'http://localhost:5173' }, 403),
    ],
    ['no account is refused', () => assertRefused(gameServerUrl, { origin: webOrigin }, 401)],
    [
      'a false token is refused',
      () => {
        const headers = { origin: webOrigin, 'sec-websocket-protocol': badToken };
        return assertRefused(gameServerUrl, headers, 401);
      },
    ],
  ];
}

function webChecks({ config, files, ...release }) {
  const { webOrigin } = config;
  return [
    ['web version', () => eventually(() => assertVersion(`${webOrigin}/version.json`, release))],
    ['web files', () => eventually(() => checkWebFiles(webOrigin, files))],
    ['web cache', () => eventually(() => checkCacheRules(webOrigin))],
  ];
}

async function checkRoom({ gameServerUrl, webOrigin }, sessions) {
  const players = [];
  try {
    for (const [index, session] of sessions.entries()) {
      const accessToken = session.access_token;
      const name = `Prueba ${index + 1}`;
      players.push(await joinRoom({ gameServerUrl, origin: webOrigin, accessToken, name }));
    }
    const [walker, observer] = players;
    // The needs come from the database, so this also proves the key of the server.
    await walker.waitFor('its needs', ({ type, needs }) => type === 'needs' && needs !== null);
    await checkMovement(walker, observer);
    await checkChat(players);
  } finally {
    players.forEach((player) => player.close());
  }
}

function accountChecks({ config, accounts }) {
  const api = createPlayerApi(config);
  const [first, second] = accounts;
  const sessions = [];
  return [
    ['account settings', () => checkAuthSettings(api)],
    ['a profile is saved', async () => void sessions.push(await checkPersistence(api, first))],
    ['second account', async () => void sessions.push(await checkPersistence(api, second))],
    ['permissions', () => checkPermissions(api, ...sessions)],
    ['movement, chat and needs', () => checkRoom(config, sessions)],
    ['sign out', () => Promise.all(sessions.map((session) => api.signOut(session.access_token)))],
  ];
}

const CHECKS_OF = {
  backend: [backendChecks],
  web: [backendChecks, webChecks],
  all: [backendChecks, webChecks, accountChecks],
};

/** Runs every check, also after one fails: the owner needs the whole picture. */
export async function runSmoke({ scope, ...context }) {
  const results = [];
  for (const [name, check] of CHECKS_OF[scope].flatMap((checksOf) => checksOf(context))) {
    try {
      const detail = await check();
      results.push({ name, ok: true, ...(typeof detail === 'string' ? { detail } : {}) });
    } catch (error) {
      results.push({ name, ok: false, detail: error instanceof Error ? error.message : 'failed' });
    }
    const { ok, detail = '' } = results.at(-1);
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`.trim());
  }
  return results;
}
