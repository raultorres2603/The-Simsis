import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { REPO_ROOT } from './paths.mjs';

/**
 * The public configuration of production: addresses and the publishable key. Nothing here is a
 * secret, so the job that builds needs no access to the `production` environment.
 */

/** Repository variable of each value. */
export const CONFIG_VARIABLES = {
  webOrigin: 'PRODUCTION_WEB_ORIGIN',
  apiUrl: 'PRODUCTION_API_URL',
  gameServerUrl: 'PRODUCTION_GAME_SERVER_URL',
  supabaseUrl: 'PRODUCTION_SUPABASE_URL',
  supabasePublishableKey: 'PRODUCTION_SUPABASE_PUBLISHABLE_KEY',
};

/** Well-formed values that lead nowhere, for the builds of CI that are never deployed. */
export const VALIDATION_CONFIG = {
  webOrigin: 'https://web.simsis-validation.invalid',
  apiUrl: 'https://api.simsis-validation.invalid',
  gameServerUrl: 'wss://game.simsis-validation.invalid',
  supabaseUrl: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',
  supabasePublishableKey: 'sb_publishable_validation',
};

const LOCAL_HOST = /^(?:localhost|.*\.localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|\[)/;

/** An address without path, query or credentials, on a public host. */
function originProblem(value, protocol) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return 'is not a URL';
  }
  if (url.protocol !== protocol) return `must use ${protocol}//`;
  if (LOCAL_HOST.test(url.hostname)) return 'points to a local address';
  const isBare = `${url.protocol}//${url.host}` === value;
  return isBare ? null : 'must be only scheme and host, without a path or a final slash';
}

/** Role inside a legacy Supabase key, which is a JWT. Null when the text is not one. */
export function jwtRole(token) {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role ?? null;
  } catch {
    return null;
  }
}

function publishableKeyProblem(key) {
  if (/^sb_publishable_[\w-]+$/.test(key) || jwtRole(key) === 'anon') return null;
  return 'is not a publishable key; a privileged key must never reach the browser';
}

const PROBLEM_OF = {
  webOrigin: (value) => originProblem(value, 'https:'),
  apiUrl: (value) => originProblem(value, 'https:'),
  gameServerUrl: (value) => originProblem(value, 'wss:'),
  supabaseUrl: (value) =>
    originProblem(value, 'https:') ??
    (/^https:\/\/[a-z]{20}\.supabase\.co$/.test(value) ? null : 'is not the URL of a project'),
  supabasePublishableKey: publishableKeyProblem,
};

/** Every reason why the configuration cannot go to production. Values are never repeated. */
export function configProblems(config) {
  return Object.entries(CONFIG_VARIABLES).flatMap(([field, variable]) => {
    const value = config[field];
    if (!value) return [`${variable} is not set`];
    const problem = PROBLEM_OF[field](value);
    return problem ? [`${variable} ${problem}`] : [];
  });
}

export function readProductionConfig(env) {
  const config = Object.fromEntries(
    Object.entries(CONFIG_VARIABLES).map(([field, variable]) => [field, env[variable]?.trim()]),
  );
  const problems = configProblems(config);
  if (problems.length > 0) {
    throw new Error(`Production is not configured:\n- ${problems.join('\n- ')}`);
  }
  return config;
}

/** Build variables of the web client. */
export const webBuildVariables = (config) => ({
  VITE_GAME_SERVER_URL: config.gameServerUrl,
  VITE_MULTIPLAYER: 'on',
  VITE_SUPABASE_URL: config.supabaseUrl,
  VITE_SUPABASE_PUBLISHABLE_KEY: config.supabasePublishableKey,
});

export function readJsonc(path) {
  const { config, error } = ts.parseConfigFileTextToJson(path, readFileSync(path, 'utf8'));
  if (error) throw new Error(`${path}: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`);
  return config;
}

/**
 * Configuration to deploy a Worker already bundled. The name, the bindings and the history of the
 * Durable Objects are those of the repository; the variables replace the local ones.
 */
export function workerProductionConfig(worker, config, { version, commit }) {
  const base = readJsonc(join(REPO_ROOT, 'apps', worker, 'wrangler.jsonc'));
  const { $schema: _schema, dev: _dev, main: _main, vars: _vars, ...kept } = base;
  return {
    ...kept,
    main: 'index.js',
    no_bundle: true,
    workers_dev: true,
    // A version that is uploaded has no address of its own: production is the only environment.
    preview_urls: false,
    vars: {
      ALLOWED_ORIGINS: config.webOrigin,
      RELEASE_VERSION: version,
      RELEASE_COMMIT: commit,
      ...(worker === 'game-server' ? { SUPABASE_URL: config.supabaseUrl } : {}),
    },
  };
}

/** The last change of the Durable Object classes. Cloudflare cannot go back across one. */
export function durableObjectTag() {
  const { migrations } = readJsonc(join(REPO_ROOT, 'apps', 'game-server', 'wrangler.jsonc'));
  return migrations.at(-1).tag;
}
