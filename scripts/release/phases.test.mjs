import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createStateFile } from './deploymentState.mjs';
import { readMigrations } from './migrations.mjs';
import { PHASES } from './phases.mjs';
import { VALIDATION_CONFIG } from './productionConfig.mjs';
import { ENVIRONMENT_SECRETS, ENVIRONMENT_VARIABLES } from './requirements.mjs';

/** The whole pipeline against providers that live in memory. Nothing here leaves the computer. */

const RELEASE_ORDER = [
  'preflight',
  'migrate',
  'deploy-workers',
  'smoke-backend',
  'deploy-web',
  'smoke-all',
];
const LOCAL = readMigrations().map(({ version }) => version);
const SECRET = 'a-secret-that-must-not-be-seen';

const healthyRecord = (version) => ({
  kind: 'release',
  version,
  commit: `commit of ${version}`,
  config: VALIDATION_CONFIG,
  durableObjectTag: 'v1',
  destructiveMigrations: [],
  deployed: { api: `api ${version}`, 'game-server': `game ${version}`, web: `web ${version}` },
});

/** What the providers have, and in which order they were asked to change. */
function createWorld({ records = [], applied = LOCAL, failing = {}, live } = {}) {
  const world = { records: [...records], applied: [...applied], log: [], statuses: [], uploads: 0 };
  world.live = { ...(live ?? records[0]?.deployed) };
  world.pagesDelay = 0;
  const act = (name) => {
    world.log.push(name);
    if (failing[name]) throw new Error(`${name} failed`);
  };
  world.tools = {
    accountProblems: async () => failing.accounts ?? [],
    sleep: async () => {},
    github: () => ({
      records: async () => world.records,
      createRecord: async (entry) => {
        act(`record ${entry.kind}`);
        world.records.unshift(entry);
        return world.records.length;
      },
      setStatus: async (_id, state) => void world.statuses.push(state),
    }),
    cloudflare: () => ({
      workerVersion: async (name) => world.live[name.replace('the-simsis-', '')],
      pagesDeployment: async () => (world.pagesDelay-- > 0 ? 'the previous one' : world.live.web),
      hasWorkerVersion: async (_name, id) => id !== failing.missing,
      hasPagesDeployment: async (id) => id !== failing.missing,
      previewDeployments: async () => failing.previews ?? [],
      restoreWorker: async (_name, id) => act(`restore ${id}`),
      restorePages: async (id) => act(`restore ${id}`),
    }),
    supabase: () => ({ appliedMigrations: async () => world.applied }),
    database: {
      linkProject: () => act('link'),
      checkBackupAccess: async () => act('try backup'),
      backUpDatabase: async () => {
        act('backup');
        return 'backup-1';
      },
      pushMigrations: () => {
        act('push');
        world.applied = failing.partialPush ? [...world.applied, ...failing.partialPush] : LOCAL;
        if (failing.partialPush) throw new Error('push failed halfway');
      },
      checkSecurityPosture: () => act('posture'),
    },
    wrangler: (args) => {
      world.uploads += 1;
      const part = args[0] === 'pages' ? 'web' : /workers\/([\w-]+)/.exec(args.join(' '))[1];
      const secretsFile = args[args.indexOf('--secrets-file') + 1];
      if (part === 'game-server') assert.ok(existsSync(secretsFile));
      assert.ok(!args.join(' ').includes(SECRET), 'a secret is never an argument');
      act(`upload ${part}`);
      world.live[part] = `${part} upload ${world.uploads}`;
      if (part !== 'web') return [{ type: 'deploy', version_id: world.live[part] }];
      const environment = failing.isPreview ? 'preview' : 'production';
      return [{ type: 'pages-deploy-detailed', environment, deployment_id: world.live.web }];
    },
    runSmoke: async ({ scope, version }) => {
      world.log.push(`smoke ${scope} ${version}`);
      return [{ name: 'check', ok: !failing[`smoke ${scope} ${version}`] }];
    },
  };
  return world;
}

function createRelease(world, version) {
  const folder = mkdtempSync(join(tmpdir(), 'simsis-phases-'));
  const bundle = join(folder, 'bundle');
  mkdirSync(bundle);
  const manifest = {
    version,
    commit: `commit of ${version}`,
    config: VALIDATION_CONFIG,
    files: {},
  };
  writeFileSync(join(bundle, 'manifest.json'), JSON.stringify(manifest));
  const env = {
    ...Object.fromEntries(ENVIRONMENT_VARIABLES.map((name) => [name, 'public value'])),
    ...Object.fromEntries(ENVIRONMENT_SECRETS.map((name) => [name, SECRET])),
    BUNDLE_DIR: bundle,
    RUNNER_TEMP: folder,
    GITHUB_RUN_ID: '1',
    GITHUB_TOKEN: SECRET,
    GITHUB_ACTOR: 'owner',
    GITHUB_TRIGGERING_ACTOR: 'owner',
    GITHUB_REPOSITORY_OWNER: 'owner',
    RELEASE_VERSION: version,
    RELEASE_COMMIT: manifest.commit,
  };
  const context = { env, tools: world.tools, state: createStateFile(join(folder, 'state')) };
  return { context, folder };
}

/** As the workflow: stops at the first failure, then restores, records and writes the summary. */
async function runRelease(world, version, { env = {}, phases = RELEASE_ORDER } = {}) {
  const { context, folder } = createRelease(world, version);
  Object.assign(context.env, env);
  const errors = [];
  const attempt = (phase) => PHASES[phase](context).catch((error) => errors.push(error.message));
  try {
    for (const phase of phases) {
      await attempt(phase);
      if (errors.length > 0) break;
    }
    context.env.JOB_STATUS = errors.length > 0 ? 'failure' : 'success';
    if (errors.length > 0 && phases === RELEASE_ORDER) await attempt('restore');
    await attempt('record');
    context.env.GITHUB_STEP_SUMMARY = join(folder, 'summary.md');
    await attempt('summarize');
    const state = context.state.read();
    assert.ok(!JSON.stringify(state).includes(SECRET), 'the evidence holds no secret');
    assert.ok(!existsSync(join(folder, 'worker-secrets.json')), 'the file of the key is gone');
    return { errors, state };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

test('the first release: database, Workers and web, in that order, without a backup', async () => {
  const world = createWorld({ applied: [] });
  const { errors, state } = await runRelease(world, 'v0.1.0');
  assert.deepEqual(errors, []);
  assert.deepEqual(world.log, [
    'try backup',
    'link',
    'record attempt',
    'push',
    'posture',
    'upload api',
    'upload game-server',
    'smoke backend v0.1.0',
    'upload web',
    'smoke all v0.1.0',
    'record release',
  ]);
  assert.deepEqual(state.appliedMigrations, LOCAL);
  assert.equal(world.records[0].kind, 'release');
  assert.ok(world.records[0].deployed.web);
});

test('a later release backs up only when the schema changes', async () => {
  const records = [healthyRecord('v0.1.0')];
  const same = createWorld({ records });
  await runRelease(same, 'v0.2.0');
  assert.ok(!same.log.includes('backup') && !same.log.includes('push'));
  const changed = createWorld({ records, applied: LOCAL.slice(0, -1) });
  const { state } = await runRelease(changed, 'v0.2.0');
  assert.ok(changed.log.indexOf('backup') < changed.log.indexOf('push'));
  assert.equal(state.backup, 'backup-1');
});

test('a failed backup stops everything before the database changes', async () => {
  const world = createWorld({
    records: [healthyRecord('v0.1.0')],
    applied: LOCAL.slice(0, -1),
    failing: { backup: true },
  });
  const { errors, state } = await runRelease(world, 'v0.2.0');
  assert.deepEqual(errors, ['backup failed']);
  assert.ok(!world.log.includes('push'));
  assert.equal(state.restore.status, 'not needed');
});

test('nothing changes when an account is not ready, a value is missing or the release is old', async () => {
  const cases = [
    [{ failing: { accounts: ['the Supabase project is INACTIVE'] } }, {}, /INACTIVE/],
    [{}, { CLOUDFLARE_API_TOKEN: '' }, /Not configured: CLOUDFLARE_API_TOKEN/],
    [{ records: [healthyRecord('v0.3.0')] }, {}, /older than v0.3.0/],
    [{ failing: { 'try backup': true } }, {}, /try backup/],
    [{}, { GITHUB_TRIGGERING_ACTOR: 'somebody' }, /Only the owner/],
  ];
  for (const [options, env, expected] of cases) {
    const world = createWorld(options);
    const { errors } = await runRelease(world, 'v0.2.0', { env });
    assert.match(errors[0], expected);
    assert.ok(world.log.every((entry) => entry === 'try backup'));
  }
});

test('a migration that fails halfway leaves the applications as they were and says what it did', async () => {
  const world = createWorld({
    records: [healthyRecord('v0.1.0')],
    applied: LOCAL.slice(0, -2),
    failing: { partialPush: [LOCAL.at(-2)] },
  });
  const { errors, state } = await runRelease(world, 'v0.2.0');
  assert.deepEqual(errors, ['push failed halfway']);
  assert.deepEqual(state.appliedMigrations, [LOCAL.at(-2)]);
  assert.ok(!world.log.some((entry) => entry.startsWith('upload')));
});

test('a release that fails its checks goes back whole and stays failed', async () => {
  const world = createWorld({
    records: [healthyRecord('v0.1.0')],
    failing: { 'smoke all v0.2.0': true },
  });
  const { errors, state } = await runRelease(world, 'v0.2.0');
  assert.equal(errors.length, 1);
  assert.deepEqual(world.log.slice(-4), [
    'restore web v0.1.0',
    'restore game v0.1.0',
    'restore api v0.1.0',
    'smoke web v0.1.0',
  ]);
  assert.deepEqual(state.restore, { status: 'restored', version: 'v0.1.0' });
  assert.deepEqual(world.statuses, ['in_progress', 'failure']);
  assert.ok(!world.records.some(({ kind, version }) => kind === 'release' && version === 'v0.2.0'));
});

test('only what was touched goes back when a provider fails in the middle', async () => {
  const world = createWorld({
    records: [healthyRecord('v0.1.0')],
    failing: { 'upload game-server': true },
  });
  const { state } = await runRelease(world, 'v0.2.0');
  const restored = world.log.filter((entry) => entry.startsWith('restore'));
  assert.deepEqual(restored, ['restore game v0.1.0', 'restore api v0.1.0']);
  assert.equal(state.restore.status, 'restored');
});

test('says that a person has to decide when it cannot go back', async () => {
  const first = createWorld({ failing: { 'upload web': true } });
  assert.equal((await runRelease(first, 'v0.1.0')).state.restore.status, 'unsafe');
  const broken = createWorld({
    records: [healthyRecord('v0.1.0')],
    failing: { 'upload web': true, 'restore web v0.1.0': true },
  });
  const { errors, state } = await runRelease(broken, 'v0.2.0');
  assert.equal(errors.length, 2);
  assert.equal(state.restore.status, 'failed');
});

test('a preview is a failure: production is the only environment', async () => {
  const world = createWorld({ failing: { previews: [{ id: 'x' }] } });
  assert.match((await runRelease(world, 'v0.1.0')).errors[0], /preview/);
});

test('a failed release can run again', async () => {
  const failing = { 'upload web': true };
  const world = createWorld({ records: [healthyRecord('v0.1.0')], failing });
  await runRelease(world, 'v0.2.0');
  delete failing['upload web'];
  assert.deepEqual((await runRelease(world, 'v0.2.0')).errors, []);
  assert.equal(world.records[0].version, 'v0.2.0');
});

test('a rollback puts back a recorded release and leaves the database alone', async () => {
  const world = createWorld({ records: [healthyRecord('v0.2.0'), healthyRecord('v0.1.0')] });
  const phases = ['rollback', 'smoke-all'];
  const env = { BUNDLE_DIR: '' };
  const { errors } = await runRelease(world, 'v0.1.0', { phases, env });
  assert.deepEqual(errors, []);
  assert.deepEqual(world.log, [
    'restore api v0.1.0',
    'restore game v0.1.0',
    'restore web v0.1.0',
    'smoke all v0.1.0',
    'record rollback',
  ]);
  assert.equal(world.records[0].kind, 'rollback');
});

test('a history that Git does not know stops the release before any change', async () => {
  const world = createWorld({ applied: [...LOCAL, '99990101000000'] });
  assert.match((await runRelease(world, 'v0.2.0')).errors[0], /Drift/);
  assert.deepEqual(world.log, ['try backup']);
});

test('the parts that an earlier run left changed go back too', async () => {
  const records = [healthyRecord('v0.1.0')];
  const live = { ...records[0].deployed, api: 'api of a run that died' };
  const world = createWorld({ records, live, failing: { posture: true } });
  const { state } = await runRelease(world, 'v0.2.0');
  assert.deepEqual(
    world.log.filter((entry) => entry.startsWith('restore')),
    ['restore api v0.1.0'],
  );
  assert.equal(state.restore.status, 'restored');
});

test('waits for the new web deployment and records that one', async () => {
  const world = createWorld({ records: [healthyRecord('v0.1.0')] });
  // The first question is the one of the preflight.
  world.pagesDelay = 4;
  const { errors } = await runRelease(world, 'v0.2.0');
  assert.deepEqual(errors, []);
  assert.equal(world.records[0].deployed.web, world.live.web);
  const preview = createWorld({ failing: { isPreview: true } });
  assert.match((await runRelease(preview, 'v0.1.0')).errors[0], /did not deploy to production/);
});

test('one part that cannot go back does not stop the others', async () => {
  const world = createWorld({
    records: [healthyRecord('v0.1.0')],
    failing: { 'smoke all v0.2.0': true, 'restore web v0.1.0': true },
  });
  const { errors, state } = await runRelease(world, 'v0.2.0');
  assert.match(errors[1], /web: restore web v0.1.0 failed/);
  assert.ok(world.log.includes('restore game v0.1.0') && world.log.includes('restore api v0.1.0'));
  assert.equal(state.restore.status, 'failed');
});

test('a rollback moves nothing when Cloudflare lost one of its parts', async () => {
  const world = createWorld({
    records: [healthyRecord('v0.2.0'), healthyRecord('v0.1.0')],
    failing: { missing: 'web v0.1.0' },
  });
  const options = { phases: ['rollback', 'smoke-all'], env: { BUNDLE_DIR: '' } };
  const { errors } = await runRelease(world, 'v0.1.0', options);
  assert.match(errors[0], /no longer has/);
  assert.deepEqual(world.log, []);
});

test('says when a healthy deployment could not be recorded', async () => {
  const world = createWorld({ failing: { 'record release': true } });
  const { errors } = await runRelease(world, 'v0.1.0');
  assert.match(errors[0], /not recorded/);
});
