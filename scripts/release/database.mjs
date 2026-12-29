import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { requestJson } from './http.mjs';
import { REPO_ROOT } from './paths.mjs';

const POSTURE_CHECK = join('supabase', 'checks', 'security_posture.sql');
const COMMAND_TIMEOUT_MS = 10 * 60_000;
/**
 * How many backups of each kind stay. Each one is a branch of the private repository and its name
 * begins with the kind, so the daily ones never push out the one before a migration.
 */
const KEPT_BACKUPS = { backup: 10, daily: 14 };
/** A copy without them is not a copy, whatever the CLI answers. */
const REQUIRED_IN_BACKUP = {
  'schema.sql': ['CREATE TABLE IF NOT EXISTS "public"."profiles"'],
  'data.sql': ['COPY "auth"."users"', 'COPY "public"."profiles"', 'COPY "public"."wallets"'],
  'history_data.sql': ['COPY "supabase_migrations"."schema_migrations"'],
};

const run = (program, args, options = {}) =>
  execFileSync(program, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: COMMAND_TIMEOUT_MS,
    ...options,
  });

/**
 * The CLI reads SUPABASE_ACCESS_TOKEN and SUPABASE_DB_PASSWORD from the environment, so neither is
 * an argument that another process could read. It connects through the pooler, which has IPv4.
 */
function supabase(args) {
  try {
    run('supabase', args, { stdio: ['ignore', 'inherit', 'inherit'] });
  } catch {
    // The original error repeats every argument, and one can be an address with its password.
    throw new Error(`supabase ${args.slice(0, 2).join(' ')} failed`);
  }
}

export const linkProject = (projectRef) => supabase(['link', '--project-ref', projectRef]);

export function pushMigrations() {
  supabase(['db', 'push', '--remote', '--skip-vault', '--dry-run']);
  supabase(['db', 'push', '--remote', '--skip-vault', '--yes']);
}

/** Fails when a table has no RLS or somebody got a permission they should not have. */
export function checkSecurityPosture(target = ['--remote']) {
  // Without `--agent` the shape of the JSON depends on whether an AI agent runs the command.
  const format = ['--agent', 'yes', '--output-format', 'json', '--file', POSTURE_CHECK];
  const output = run('supabase', ['db', 'query', ...target, '--read-only', ...format]);
  // The CLI writes the name of the target before the JSON.
  const { posture } = JSON.parse(output.slice(output.indexOf('{'))).rows[0];
  if (posture !== 'ok') throw new Error(`Security posture:\n${posture}`);
}

/** Everything that is needed to build the database again somewhere else. */
export function dumpDatabase(directory, target = ['--remote']) {
  const dump = (file, options) =>
    supabase(['db', 'dump', ...target, ...options, '--file', join(directory, file)]);
  dump('roles.sql', ['--role-only']);
  dump('schema.sql', []);
  dump('data.sql', ['--data-only', '--use-copy']);
  // Without the history, a restored database would get every migration a second time.
  const history = ['--schema', 'supabase_migrations'];
  dump('history_schema.sql', history);
  dump('history_data.sql', ['--data-only', '--use-copy', ...history]);
}

export function missingInBackup(directory) {
  return Object.entries(REQUIRED_IN_BACKUP).flatMap(([file, texts]) => {
    const content = readFileSync(join(directory, file), 'utf8');
    return texts.filter((text) => !content.includes(text)).map((text) => `${file}: ${text}`);
  });
}

/** Only the owner has the private key of the certificate, so GitHub cannot read the backup. */
export function encryptBackup(directory, certificateFile, output) {
  const archive = `${output}.tar.gz`;
  try {
    run('tar', ['-czf', archive, '-C', directory, '.']);
    run('openssl', [
      ...['cms', '-encrypt', '-binary', '-stream', '-aes-256-gcm', '-outform', 'DER'],
      ...['-in', archive, '-out', output, certificateFile],
    ]);
  } finally {
    rmSync(archive, { force: true });
  }
}

const gitHubOptions = (token, extra) => ({
  headers: { authorization: `Bearer ${token}` },
  ...extra,
});

async function gitHubHostKeys(token) {
  const { json } = await requestJson('https://api.github.com/meta', gitHubOptions(token));
  return json.ssh_keys.map((key) => `github.com ${key}\n`).join('');
}

/** A repository that anybody can see must never receive the data of the players. */
async function assertPrivate(repository, token) {
  // The token only sees this repository and the public ones, so a private one does not exist for it.
  const url = `https://api.github.com/repos/${repository}`;
  const { status } = await requestJson(url, gitHubOptions(token, { allow: [404] }));
  if (status !== 404) throw new Error('The repository of the backups is public');
}

/** Git in an empty checkout of the repository of the backups, with a key that only opens that one. */
async function openBackupRepository({ repository, deployKey, githubToken, scratch }) {
  await assertPrivate(repository, githubToken);
  const keyFile = join(scratch, 'deploy-key');
  const hostsFile = join(scratch, 'known-hosts');
  writeFileSync(keyFile, `${deployKey.trim()}\n`, { mode: 0o600 });
  writeFileSync(hostsFile, await gitHubHostKeys(githubToken));
  const options = `-o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${hostsFile}`;
  const env = {
    ...process.env,
    GIT_SSH_COMMAND: `ssh -i ${keyFile} ${options}`,
    GIT_CONFIG_GLOBAL: '/dev/null',
  };
  const checkout = join(scratch, 'repository');
  mkdirSync(checkout);
  const git = (...args) => run('git', args, { cwd: checkout, env });
  git('init', '--quiet');
  git('remote', 'add', 'origin', `git@github.com:${repository}.git`);
  return { checkout, git };
}

function commitFile({ checkout, git }, file, message) {
  run('cp', [file, join(checkout, 'backup.tar.gz.cms')]);
  git('add', '.');
  const author = ['-c', 'user.name=the-simsis-release', '-c', 'user.email=release@invalid'];
  git(...author, 'commit', '--quiet', '-m', message);
}

/** Names begin with the date after the kind, so they sort from the oldest to the newest. */
export const expiredBackups = (names, kind) =>
  names
    .filter((name) => name.startsWith(`${kind}-`))
    .sort()
    .slice(0, -KEPT_BACKUPS[kind]);

/** The new backup is already safe, so old ones that stay are a warning and not a failure. */
function removeOldBackups(git, kind) {
  try {
    const listed = git('ls-remote', '--heads', 'origin', `refs/heads/${kind}-*`);
    const names = [...listed.matchAll(/refs\/heads\/(\S+)/g)].map(([, branch]) => branch);
    const expired = expiredBackups(names, kind);
    if (expired.length > 0) git('push', '--quiet', 'origin', '--delete', ...expired);
  } catch {
    console.log('::warning::Old backups could not be deleted');
  }
}

async function withScratchFolder(task) {
  const scratch = mkdtempSync(join(tmpdir(), 'simsis-backup-'));
  try {
    chmodSync(scratch, 0o700);
    return await task(scratch);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function encryptFolder(folder, certificate, scratch) {
  const certificateFile = join(scratch, 'certificate.pem');
  writeFileSync(certificateFile, certificate);
  const file = join(scratch, 'backup.cms');
  encryptBackup(folder, certificateFile, file);
  return file;
}

/** Encrypts and offers something without data, and sends nothing. */
export const checkBackupAccess = ({ certificate, ...access }) =>
  withScratchFolder(async (scratch) => {
    const folder = join(scratch, 'dump');
    mkdirSync(folder);
    const repository = await openBackupRepository({ ...access, scratch });
    commitFile(repository, encryptFolder(folder, certificate, scratch), 'check');
    repository.git('push', '--quiet', '--dry-run', 'origin', 'HEAD:refs/heads/backup-check');
  });

/**
 * Encrypted copy in a private repository. The free plan of Supabase makes no backup. `kind` is one of
 * `KEPT_BACKUPS`, `label` ends the name and `target` says to the CLI which database to read.
 */
export const backUpDatabase = ({ certificate, kind, label, target, ...access }) =>
  withScratchFolder(async (scratch) => {
    const dump = join(scratch, 'dump');
    mkdirSync(dump);
    dumpDatabase(dump, target);
    const missing = missingInBackup(dump);
    if (missing.length > 0)
      throw new Error(`The backup is not complete:\n- ${missing.join('\n- ')}`);
    const file = encryptFolder(dump, certificate, scratch);
    const repository = await openBackupRepository({ ...access, scratch });
    const date = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const name = [kind, date, label].filter(Boolean).join('-');
    commitFile(repository, file, name);
    repository.git('push', '--quiet', 'origin', `HEAD:refs/heads/${name}`);
    removeOldBackups(repository.git, kind);
    return name;
  });
