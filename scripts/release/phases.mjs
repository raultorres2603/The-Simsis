import { appendFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readMigrations } from './migrations.mjs';
import { BUNDLE, WORKERS } from './paths.mjs';
import { inspectProduction } from './preflight.mjs';
import { durableObjectTag } from './productionConfig.mjs';
import { findRollbackTarget, lastHealthy, orderProblem, planRestore } from './releasePolicy.mjs';
import {
  ENVIRONMENT_SECRETS,
  ENVIRONMENT_VARIABLES,
  requireEnv,
  requireOwner,
} from './requirements.mjs';
import { createSummary } from './summary.mjs';
import { bundleProblems, currentCommit, readManifest } from './verifyBundle.mjs';

/**
 * The phases of a release and of a rollback. Each one receives a context with the environment, the
 * state of this deployment and the tools that reach the providers, so the tests can replace them.
 */

const PAGES_ATTEMPTS = 40;
const PAGES_DELAY_MS = 3_000;
const RECORD_ATTEMPTS = 4;
const RECORD_DELAY_MS = 5_000;

const workerName = (worker) => `the-simsis-${worker}`;

const runUrl = ({ env }) =>
  `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;

function rejectIf(problems, title) {
  if (problems.length > 0) throw new Error(`${title}:\n- ${problems.join('\n- ')}`);
}

async function verifyBundle({ env }) {
  const names = ['RELEASE_VERSION', 'RELEASE_COMMIT', 'MANIFEST_SHA256', 'BUNDLE_DIR'];
  const values = requireEnv(env, names);
  const problems = bundleProblems({
    bundle: values.BUNDLE_DIR,
    version: values.RELEASE_VERSION,
    commit: values.RELEASE_COMMIT,
    manifestSha256: values.MANIFEST_SHA256,
    head: currentCommit(),
  });
  rejectIf(problems, 'Bundle rejected');
}

/**
 * Parts that a run that died, or that could not restore, left with another version. If this run
 * fails, they must go back too, even when it did not touch them.
 */
function leftByEarlierRuns(live, healthy) {
  if (!healthy) return [];
  return [...WORKERS, 'web'].filter((part) => live[part] !== healthy.deployed[part]);
}

async function preflight(context) {
  const { env, tools, state } = context;
  requireOwner(env);
  const values = requireEnv(env, [...ENVIRONMENT_VARIABLES, ...ENVIRONMENT_SECRETS]);
  const { version, commit, config } = readManifest(env.BUNDLE_DIR);
  const github = tools.github();
  const cloudflare = tools.cloudflare();
  const supabase = tools.supabase();

  const problems = await tools.accountProblems({
    cloudflare,
    supabase,
    config,
    pagesProject: values.CLOUDFLARE_PAGES_PROJECT,
    projectRef: values.SUPABASE_PROJECT_REF,
    serviceKey: values.SUPABASE_SERVICE_ROLE_KEY,
  });
  // Another release may have ended while this one waited, so the order is checked again here.
  const records = await github.records();
  const order = orderProblem({ version, commit }, records);
  rejectIf(order ? [...problems, order] : problems, 'Not ready');
  // The first release has nothing to copy, so its backup is tried here.
  await tools.database.checkBackupAccess(backupOptions(env));

  const localMigrations = readMigrations();
  const inspected = await inspectProduction({ cloudflare, supabase, localMigrations });
  tools.database.linkProject(values.SUPABASE_PROJECT_REF);
  const { live, applied, pending } = inspected;
  const attempt = {
    kind: 'attempt',
    version,
    commit,
    runId: env.GITHUB_RUN_ID,
    durableObjectTag: durableObjectTag(),
    destructiveMigrations: pending
      .filter(({ destructive }) => destructive.length > 0)
      .map((migration) => migration.version),
  };
  // Written before anything changes: a later rollback has to know about it even if this run dies.
  const attemptId = await github.createRecord(attempt);
  state.update({
    ...attempt,
    attemptId,
    startedAt: new Date().toISOString(),
    config,
    live,
    attempted: leftByEarlierRuns(live, lastHealthy(records)),
    appliedBefore: applied,
    pendingMigrations: pending.map((migration) => migration.version),
  });
  await github.setStatus(attemptId, 'in_progress', { logUrl: runUrl(context) });
  console.log(`Ready. Migrations to apply: ${pending.length}`);
}

function backupOptions(env) {
  const names = ['BACKUP_CERTIFICATE', 'BACKUP_REPOSITORY', 'BACKUP_DEPLOY_KEY', 'GITHUB_TOKEN'];
  const values = requireEnv(env, names);
  return {
    certificate: values.BACKUP_CERTIFICATE,
    repository: values.BACKUP_REPOSITORY,
    deployKey: values.BACKUP_DEPLOY_KEY,
    githubToken: values.GITHUB_TOKEN,
  };
}

/** Nothing to lose on an empty project, and nothing to copy when the schema does not change. */
async function backUp({ env, tools, state }) {
  const { appliedBefore, version } = state.read();
  if (appliedBefore.length === 0) return;
  const backup = await tools.database.backUpDatabase({
    ...backupOptions(env),
    kind: 'backup',
    label: version,
  });
  state.update({ backup });
}

async function migrate(context) {
  const { tools, state } = context;
  const { pendingMigrations, appliedBefore } = state.read();
  if (pendingMigrations.length > 0) {
    await backUp(context);
    try {
      tools.database.pushMigrations();
    } finally {
      // Each migration has its own transaction, so a failure can leave the first ones applied.
      const applied = await tools.supabase().appliedMigrations();
      const appliedMigrations = applied.filter((version) => !appliedBefore.includes(version));
      state.update({ appliedMigrations });
    }
    const { appliedMigrations } = state.read();
    const missing = pendingMigrations.filter((version) => !appliedMigrations.includes(version));
    rejectIf(missing, 'Migrations not applied');
  }
  tools.database.checkSecurityPosture();
}

/** Marked before it starts: a deployment that fails halfway must be restored too. */
const markAttempted = ({ state }, part) =>
  state.update({ attempted: [...new Set([...state.read().attempted, part])] });

const saveDeployed = ({ state }, part, id) =>
  state.update({ deployed: { ...state.read().deployed, [part]: id } });

function uploadWorker({ env, tools }, worker) {
  const { version, commit } = readManifest(env.BUNDLE_DIR);
  const config = join(env.BUNDLE_DIR, BUNDLE.workers, worker, 'wrangler.json');
  const message = `${version} ${commit}`;
  const args = ['deploy', '--config', config, '--tag', version, '--message', message];
  if (worker !== 'game-server') return tools.wrangler(args);
  const names = ['SUPABASE_SERVICE_ROLE_KEY', 'RUNNER_TEMP'];
  const { SUPABASE_SERVICE_ROLE_KEY, RUNNER_TEMP } = requireEnv(env, names);
  // The key goes up with the version, so a version that is restored has its own key.
  const secretsFile = join(RUNNER_TEMP, 'worker-secrets.json');
  try {
    writeFileSync(secretsFile, JSON.stringify({ SUPABASE_SERVICE_ROLE_KEY }), { mode: 0o600 });
    return tools.wrangler([...args, '--secrets-file', secretsFile]);
  } finally {
    rmSync(secretsFile, { force: true });
  }
}

async function deployWorkers(context) {
  for (const worker of WORKERS) {
    markAttempted(context, worker);
    const entry = uploadWorker(context, worker).find(({ type }) => type === 'deploy');
    if (!entry?.version_id)
      throw new Error(`Wrangler did not say which version of ${worker} it made`);
    saveDeployed(context, worker, entry.version_id);
  }
}

async function deployWeb(context) {
  const { env, tools } = context;
  const { commit, version } = readManifest(env.BUNDLE_DIR);
  const { CLOUDFLARE_PAGES_PROJECT } = requireEnv(env, ['CLOUDFLARE_PAGES_PROJECT']);
  markAttempted(context, 'web');
  const entries = tools.wrangler([
    ...['pages', 'deploy', join(env.BUNDLE_DIR, BUNDLE.web)],
    ...['--project-name', CLOUDFLARE_PAGES_PROJECT],
    // The production branch of the project: any other name would create a preview.
    ...['--branch', 'main', '--commit-hash', commit, '--commit-message', version],
  ]);
  // Wrangler can end before Pages does, so the deployment in use may still be the previous one.
  const entry = entries.find(({ type }) => type === 'pages-deploy-detailed');
  if (entry?.environment !== 'production') throw new Error('Pages did not deploy to production');
  await waitForPages(tools, entry.deployment_id);
  saveDeployed(context, 'web', entry.deployment_id);
}

async function waitForPages(tools, deploymentId) {
  const cloudflare = tools.cloudflare();
  for (let attempt = 1; attempt <= PAGES_ATTEMPTS; attempt += 1) {
    if ((await cloudflare.pagesDeployment()) === deploymentId) return;
    await tools.sleep(PAGES_DELAY_MS);
  }
  throw new Error('The new web deployment did not become the one in use');
}

/** `label` is where the results go in the state; the same checks run at several moments. */
async function runChecks({ env, tools, state }, { scope, label, release }) {
  const { version, commit, config, files } = release;
  let accounts = [];
  if (scope === 'all') {
    const values = requireEnv(env, ['SMOKE_EMAIL_A', 'SMOKE_EMAIL_B', 'SMOKE_PASSWORD']);
    const password = values.SMOKE_PASSWORD;
    accounts = [values.SMOKE_EMAIL_A, values.SMOKE_EMAIL_B].map((email) => ({ email, password }));
  }
  const results = await tools.runSmoke({ scope, version, commit, config, accounts, files });
  state.update({ smoke: { ...state.read().smoke, [label]: results } });
  const failed = results.filter(({ ok }) => !ok).map(({ name }) => name);
  rejectIf(failed, `${version} did not pass its checks`);
}

const smokeBackend = (context) =>
  runChecks(context, { scope: 'backend', label: 'backend', release: context.state.read() });

async function smokeAll(context) {
  const { env, tools, state } = context;
  // A rollback has no bundle: its files were compared when they were deployed.
  const files = env.BUNDLE_DIR ? readManifest(env.BUNDLE_DIR).files : undefined;
  await runChecks(context, { scope: 'all', label: 'all', release: { ...state.read(), files } });
  const previews = await tools.cloudflare().previewDeployments();
  rejectIf(previews.length > 0 ? ['there is a preview'] : [], 'Production must be the only one');
}

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

/** Tries every part, also after one fails: fewer parts of the wrong version is always better. */
async function putBack({ tools }, parts, { deployed }, message) {
  const cloudflare = tools.cloudflare();
  const problems = [];
  for (const part of parts) {
    try {
      if (part === 'web') await cloudflare.restorePages(deployed.web);
      else await cloudflare.restoreWorker(workerName(part), deployed[part], message);
    } catch (error) {
      problems.push(`${part}: ${messageOf(error)}`);
    }
  }
  rejectIf(problems, 'Not everything went back');
}

/** Cloudflare deletes old versions. Better to know before the first part moves. */
async function assertAvailable(cloudflare, { deployed }) {
  const found = await Promise.all([
    ...WORKERS.map((name) => cloudflare.hasWorkerVersion(workerName(name), deployed[name])),
    cloudflare.hasPagesDeployment(deployed.web),
  ]);
  const missing = [...WORKERS, 'web'].filter((_part, index) => !found[index]);
  rejectIf(missing, 'Cloudflare no longer has these parts of the release');
}

/** After a failure. The database never goes back: the older code works with its new schema. */
async function restore(context) {
  const { tools, state } = context;
  const { attempted, version } = state.read();
  const plan = planRestore(attempted, attempted.length > 0 ? await tools.github().records() : []);
  if (!plan.parts) {
    state.update({ restore: { status: 'unsafe', reason: plan.reason } });
    throw new Error(`Production was not restored: ${plan.reason}. A person has to decide`);
  }
  if (plan.parts.length === 0) {
    state.update({ restore: { status: 'not needed', reason: plan.reason } });
    return;
  }
  const { previous } = plan;
  state.update({ restore: { status: 'failed', version: previous.version } });
  await putBack(context, plan.parts, previous, `Restore ${previous.version}: ${version} failed`);
  await runChecks(context, { scope: 'web', label: 'restored', release: previous });
  state.update({ restore: { status: 'restored', version: previous.version } });
}

/** To a release that was healthy. The tag of the workflow chooses which one. */
async function rollback(context) {
  const { env, tools, state } = context;
  requireOwner(env);
  const { RELEASE_VERSION, RELEASE_COMMIT } = requireEnv(env, [
    'RELEASE_VERSION',
    'RELEASE_COMMIT',
  ]);
  const release = { version: RELEASE_VERSION, commit: RELEASE_COMMIT };
  const target = findRollbackTarget(release, await tools.github().records());
  await assertAvailable(tools.cloudflare(), target);
  state.update({
    ...release,
    kind: 'rollback',
    config: target.config,
    deployed: target.deployed,
    durableObjectTag: target.durableObjectTag,
    destructiveMigrations: [],
    runId: env.GITHUB_RUN_ID,
    startedAt: new Date().toISOString(),
  });
  await putBack(context, [...WORKERS, 'web'], target, `Rollback to ${release.version}`);
}

/** Only a deployment that passed its checks becomes a place to go back to. */
async function record(context) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await writeRecord(context);
    } catch (error) {
      if (attempt === RECORD_ATTEMPTS) {
        const advice =
          'Run the failed jobs again, or the next failure would restore an older release';
        throw new Error(`The deployment is not recorded: ${messageOf(error)}. ${advice}`, {
          cause: error,
        });
      }
      await context.tools.sleep(RECORD_DELAY_MS);
    }
  }
}

async function writeRecord(context) {
  const { env, tools, state } = context;
  const current = state.read();
  if (!current.version) return;
  const github = tools.github();
  const isHealthy = env.JOB_STATUS === 'success';
  const links = { logUrl: runUrl(context), environmentUrl: current.config.webOrigin };
  if (isHealthy) {
    const { version, commit, config, deployed, runId } = current;
    const id = await github.createRecord({
      ...{ version, commit, config, deployed, runId },
      kind: current.kind === 'rollback' ? 'rollback' : 'release',
      durableObjectTag: current.durableObjectTag,
      destructiveMigrations: current.destructiveMigrations,
      appliedMigrations: current.appliedMigrations ?? [],
      finishedAt: new Date().toISOString(),
    });
    await github.setStatus(id, 'success', links);
  }
  if (current.attemptId) {
    await github.setStatus(current.attemptId, isHealthy ? 'inactive' : 'failure', links);
  }
}

async function summarize(context) {
  const { env, state } = context;
  const text = createSummary(state.read(), { status: env.JOB_STATUS, runUrl: runUrl(context) });
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, text);
}

export const PHASES = {
  'verify-bundle': verifyBundle,
  preflight,
  migrate,
  'deploy-workers': deployWorkers,
  'smoke-backend': smokeBackend,
  'deploy-web': deployWeb,
  'smoke-all': smokeAll,
  restore,
  rollback,
  record,
  summarize,
};
