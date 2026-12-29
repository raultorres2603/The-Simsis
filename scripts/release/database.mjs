import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { requestJson } from './http.mjs';
import { REPO_ROOT } from './paths.mjs';

const POSTURE_CHECK = join('supabase', 'checks', 'security_posture.sql');
const COMMAND_TIMEOUT_MS = 10 * 60_000;
/** Backups that are kept. Each one is a branch of the private repository. */
const KEPT_BACKUPS = 10;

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
const supabase = (args) => run('supabase', args, { stdio: ['ignore', 'inherit', 'inherit'] });

export const linkProject = (projectRef) => supabase(['link', '--project-ref', projectRef]);

export function pushMigrations() {
  supabase(['db', 'push', '--remote', '--skip-vault', '--dry-run']);
  supabase(['db', 'push', '--remote', '--skip-vault', '--yes']);
}

/** Fails when a table has no RLS or somebody got a permission they should not have. */
export function checkSecurityPosture(target = ['--remote']) {
  const format = ['--output-format', 'json', '--file', POSTURE_CHECK];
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

async function gitHubHostKeys() {
  const { json } = await requestJson('https://api.github.com/meta');
  return json.ssh_keys.map((key) => `github.com ${key}\n`).join('');
}

/** A repository that anybody can see must never receive the data of the players. */
async function assertPrivate(repository) {
  const url = `https://api.github.com/repos/${repository}`;
  const { status } = await requestJson(url, { allow: [404] });
  if (status !== 404) throw new Error('The repository of the backups is public');
}

async function uploadBackup({ file, name, repository, deployKey, scratch }) {
  await assertPrivate(repository);
  const keyFile = join(scratch, 'deploy-key');
  const hostsFile = join(scratch, 'known-hosts');
  writeFileSync(keyFile, `${deployKey.trim()}\n`, { mode: 0o600 });
  writeFileSync(hostsFile, await gitHubHostKeys());
  const options = `-o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=${hostsFile}`;
  const env = {
    ...process.env,
    GIT_SSH_COMMAND: `ssh -i ${keyFile} ${options}`,
    GIT_CONFIG_GLOBAL: '/dev/null',
  };
  const checkout = join(scratch, 'repository');
  mkdirSync(checkout);
  const git = (...args) => run('git', args, { cwd: checkout, env });
  git('init', '--quiet', '--initial-branch', name);
  git('remote', 'add', 'origin', `git@github.com:${repository}.git`);
  run('cp', [file, join(checkout, 'backup.tar.gz.cms')]);
  git('add', '.');
  const author = ['-c', 'user.name=the-simsis-release', '-c', 'user.email=release@invalid'];
  git(...author, 'commit', '--quiet', '-m', name);
  git('push', '--quiet', 'origin', `HEAD:refs/heads/${name}`);

  const listed = git('ls-remote', '--heads', 'origin', 'refs/heads/backup-*');
  const names = [...listed.matchAll(/refs\/heads\/(backup-\S+)/g)].map(([, branch]) => branch);
  const expired = names.sort().slice(0, -KEPT_BACKUPS);
  if (expired.length > 0) git('push', '--quiet', 'origin', '--delete', ...expired);
}

/** Encrypted copy in a private repository. The free plan of Supabase makes no backup. */
export async function backUpDatabase({ certificate, repository, deployKey, version }) {
  const scratch = mkdtempSync(join(tmpdir(), 'simsis-backup-'));
  try {
    chmodSync(scratch, 0o700);
    const dump = join(scratch, 'dump');
    mkdirSync(dump);
    dumpDatabase(dump);
    const certificateFile = join(scratch, 'certificate.pem');
    writeFileSync(certificateFile, certificate);
    const file = join(scratch, 'backup.cms');
    encryptBackup(dump, certificateFile, file);
    // The date goes first, so that the names sort from the oldest to the newest.
    const name = `backup-${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${version}`;
    await uploadBackup({ file, name, repository, deployKey, scratch });
    return name;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
