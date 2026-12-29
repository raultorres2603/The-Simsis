import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashBundle, hashProblems, sha256 } from './bundleFiles.mjs';
import { readMigrations } from './migrations.mjs';
import { BUNDLE, REPO_ROOT } from './paths.mjs';
import { configProblems } from './productionConfig.mjs';

export const readManifest = (bundle) =>
  JSON.parse(readFileSync(join(bundle, BUNDLE.manifest), 'utf8'));

/** The files are the ones that were built from this commit, and they were built for production. */
export function bundleProblems({ bundle, version, commit, manifestSha256, head }) {
  if (sha256(readFileSync(join(bundle, BUNDLE.manifest))) !== manifestSha256) {
    return ['the manifest is not the one that was built'];
  }
  const manifest = readManifest(bundle);
  const changed = hashProblems(manifest.files, hashBundle(bundle));
  const migrations = JSON.stringify(readMigrations());
  const checks = [
    [manifest.purpose !== 'release', 'the bundle is not for production'],
    [manifest.version !== version, 'the bundle is of another version'],
    [manifest.commit !== commit, 'the bundle is of another commit'],
    [head !== commit, 'the checkout is of another commit'],
    [changed.length > 0, `files that differ: ${changed.slice(0, 5).join(', ')}`],
    [JSON.stringify(manifest.migrations) !== migrations, 'the migrations are of another commit'],
  ];
  return [
    ...checks.filter(([isWrong]) => isWrong).map(([, problem]) => problem),
    ...configProblems(manifest.config),
  ];
}

export const currentCommit = () =>
  execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
