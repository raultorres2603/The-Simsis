import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareVersions,
  findRollbackTarget,
  orderProblem,
  parseVersion,
  planRestore,
  releaseProblems,
} from './releasePolicy.mjs';

const record = (kind, version, extra = {}) => ({
  kind,
  version,
  commit: `commit of ${version}`,
  durableObjectTag: 'v1',
  destructiveMigrations: [],
  ...extra,
});
const release = (version, extra) => record('release', version, extra);
const attempt = (version, extra) => record('attempt', version, extra);
/** Newest first, as GitHub gives them. */
const HISTORY = [release('v0.2.0'), attempt('v0.2.0'), release('v0.1.0'), attempt('v0.1.0')];

test('only stable semantic versions', () => {
  assert.deepEqual(parseVersion('v1.20.3').numbers, [1, 20, 3]);
  for (const tag of [
    '1.0.0',
    'v1.0',
    'v1.0.0-rc.1',
    'v01.0.0',
    'v1.0.0\n',
    'v1.0.0; ls',
    '',
    null,
  ]) {
    assert.throws(() => parseVersion(tag), /stable semantic version/, String(tag));
  }
  assert.ok(compareVersions('v0.10.0', 'v0.9.9') > 0);
});

test('a release must be published, stable, of the owner, unmoved and in main', () => {
  const good = {
    release: { draft: false, prerelease: false, author: 'owner' },
    tagCommit: 'a',
    eventCommit: 'a',
    owner: 'owner',
    isInMain: true,
  };
  assert.deepEqual(releaseProblems(good), []);
  assert.equal(releaseProblems({ ...good, release: { ...good.release, draft: true } }).length, 1);
  assert.equal(
    releaseProblems({ ...good, release: { ...good.release, prerelease: true } }).length,
    1,
  );
  assert.equal(releaseProblems({ ...good, owner: 'another' }).length, 1);
  assert.equal(releaseProblems({ ...good, tagCommit: 'b' }).length, 1);
  assert.equal(releaseProblems({ ...good, isInMain: false }).length, 1);
});

test('older versions and reused versions are refused, a retry is not', () => {
  const candidate = (version, commit = `commit of ${version}`) => ({ version, commit });
  assert.equal(orderProblem(candidate('v0.1.0'), []), null);
  assert.equal(orderProblem(candidate('v0.3.0'), HISTORY), null);
  assert.equal(orderProblem(candidate('v0.2.0'), HISTORY), null);
  assert.match(orderProblem(candidate('v0.1.5'), HISTORY), /older/);
  assert.match(orderProblem(candidate('v0.2.0', 'other'), HISTORY), /another commit/);
  const rolledBack = [record('rollback', 'v0.1.0'), ...HISTORY];
  assert.match(orderProblem(candidate('v0.1.1'), rolledBack), /older than v0.2.0/);
  assert.equal(orderProblem(candidate('v0.2.0'), [attempt('v0.4.0'), ...HISTORY]), null);
});

test('a rollback goes only to a healthy release that the data still allows', () => {
  const target = { version: 'v0.1.0', commit: 'commit of v0.1.0' };
  assert.equal(findRollbackTarget(target, HISTORY).kind, 'release');
  assert.throws(() => findRollbackTarget({ ...target, commit: 'x' }, HISTORY), /moved/);
  assert.throws(() => findRollbackTarget({ version: 'v0.0.9' }, HISTORY), /never reached/);
  assert.throws(
    () => findRollbackTarget({ version: 'v0.3.0' }, [attempt('v0.3.0'), ...HISTORY]),
    /never reached/,
  );
  // Also when the release that changed the data failed: the change may be there.
  const destructive = attempt('v0.3.0', { destructiveMigrations: ['20270101000000'] });
  assert.throws(() => findRollbackTarget(target, [destructive, ...HISTORY]), /destructive/);
  const moved = release('v0.3.0', { durableObjectTag: 'v2' });
  assert.throws(() => findRollbackTarget(target, [moved, ...HISTORY]), /Durable Object/);
  // Its own destructive migration does not matter: it understands the result.
  const changed = attempt('v0.2.0', { destructiveMigrations: ['1'] });
  const own = [release('v0.2.0'), changed, ...HISTORY.slice(2)];
  assert.equal(findRollbackTarget({ version: 'v0.2.0', commit: 'commit of v0.2.0' }, own), own[0]);
});

test('after a failure the parts go back in the opposite order, unless it is not safe', () => {
  const records = [attempt('v0.3.0'), ...HISTORY];
  const plan = planRestore(['api', 'game-server', 'web'], records);
  assert.deepEqual(plan.parts, ['web', 'game-server', 'api']);
  assert.equal(plan.previous.version, 'v0.2.0');
  assert.deepEqual(planRestore([], records).parts, []);
  assert.equal(planRestore(['api'], [attempt('v0.1.0')]).parts, null);
  const destructive = attempt('v0.3.0', { destructiveMigrations: ['1'] });
  assert.match(planRestore(['api'], [destructive, ...HISTORY]).reason, /destructive/);
});
