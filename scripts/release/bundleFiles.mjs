import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { BUNDLE } from './paths.mjs';
import { jwtRole } from './productionConfig.mjs';

/** Limits of the free plans, checked on 2026-12-29. Sources in docs/technical/deployment.md. */
const PAGES_MAX_FILES = 20_000;
const PAGES_MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Vite adds a hash to what it builds. Only those files may be cached for ever (`_headers`). */
const HASHED_FILE = /^assets\/[^/]+-[\w-]{8}\.\w+$/;
const BUILT_FILE = /^assets\/[^/]+$/;

/**
 * What must never be in a public file. Libraries carry harmless words such as `localhost` or the
 * prefix `sb_secret_`, so each pattern asks for the whole of what would be a mistake of ours.
 */
const FORBIDDEN_TEXT = [
  ['a local address of the game', /(?:localhost|127\.0\.0\.1):(?:5173|5432|8787|8788|54321)\b/],
  ['a WebSocket without TLS', /["'`]ws:\/\/[\w[]/],
  ['a secret key of Supabase', /sb_secret_\w{10}/],
  ['an access token of Supabase', /\bsbp_[0-9a-f]{20}/],
  ['the address of a database', /postgres(?:ql)?:\/\/\w+:/],
  ['a password of the local database', /simsis_local_dev/],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const TEXT_FILE = /\.(?:js|css|html|json|map|txt|svg)$/;
const JWT = /\beyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g;

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

function filesIn(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/** Path with `/` and SHA-256 of every file of the bundle, in a fixed order. */
export function hashBundle(root) {
  const paths = filesIn(root).map((file) => relative(root, file).split(sep).join('/'));
  const listed = paths.filter((path) => path !== BUNDLE.manifest).sort();
  return Object.fromEntries(listed.map((path) => [path, sha256(readFileSync(join(root, path)))]));
}

/** Files that changed, are missing or are not listed. */
export function hashProblems(expected, actual) {
  const paths = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  return [...paths].filter((path) => expected[path] !== actual[path]).sort();
}

export function textProblems(text) {
  const found = FORBIDDEN_TEXT.filter(([, pattern]) => pattern.test(text)).map(([what]) => what);
  const isPrivileged = (text.match(JWT) ?? []).some((token) => jwtRole(token) === 'service_role');
  return isPrivileged ? [...found, 'a service_role key'] : found;
}

/** Every reason why the web build cannot be uploaded to Cloudflare Pages. */
export function webBuildProblems(directory, requiredValues) {
  const files = filesIn(directory).map((file) => ({
    file,
    path: relative(directory, file).split(sep).join('/'),
  }));
  const problems = files.length > PAGES_MAX_FILES ? [`${files.length} files`] : [];
  let code = '';
  for (const { file, path } of files) {
    if (statSync(file).size > PAGES_MAX_FILE_BYTES) problems.push(`${path} is over 25 MiB`);
    if (BUILT_FILE.test(path) && !HASHED_FILE.test(path)) problems.push(`${path} has no hash`);
    if (!TEXT_FILE.test(path)) continue;
    const text = readFileSync(file, 'utf8');
    problems.push(...textProblems(text).map((what) => `${path} contains ${what}`));
    if (path.endsWith('.js')) code += text;
  }
  const absent = Object.entries(requiredValues).filter(([, value]) => !code.includes(value));
  return [...problems, ...absent.map(([name]) => `the value of ${name} is not in the code`)];
}
