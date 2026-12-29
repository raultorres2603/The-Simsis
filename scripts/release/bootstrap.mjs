#!/usr/bin/env node
/**
 * Prepares GitHub, Cloudflare and Supabase once. The owner runs it in their computer, never CI.
 * Every step can run again: it only adds what is missing. Without `--apply` it says what it would do.
 *
 *   node scripts/release/bootstrap.mjs status
 *   node scripts/release/bootstrap.mjs <step> [--apply]
 *
 * Steps, in order: environment, checks, tags, cloudflare, supabase, accounts, backups, daily. Each one
 * says which variables it needs. Secrets come from the environment and go straight to `gh secret set`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { createCloudflare } from './cloudflare.mjs';
import { REPO_ROOT, WORKERS } from './paths.mjs';
import {
  DAILY_SECRETS,
  DAILY_VARIABLES,
  ENVIRONMENT_SECRETS,
  ENVIRONMENT_VARIABLES,
  REPOSITORY_VARIABLES,
  requireEnv,
} from './requirements.mjs';
import { ensureTestAccount, randomPassword } from './supabaseAdmin.mjs';
import { createSupabaseManagement, expectedAuthConfig } from './supabaseManagement.mjs';

/** Jobs of `ci.yml`. A test compares this list with the workflow. */
export const REQUIRED_CHECKS = [
  'Quality gates',
  'Vulnerability scan',
  'Container build validation',
  'Benchmark smoke (Low, SwiftShader)',
  'Production bundle, database and accounts',
];
const GITHUB_ACTIONS_APP = 15368;
const ADMIN_ROLE = { actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' };
const TAG_PATTERN = 'v*';
const RELEASE_POLICY = { name: TAG_PATTERN, type: 'tag' };
/** A schedule always runs on the default branch. */
const DAILY_POLICY = { name: 'main', type: 'branch' };
const TAG_RULESET = 'Release tags';
const PAGES_PROJECT = 'the-simsis';
const TEST_EMAILS = {
  SMOKE_EMAIL_A: 'smoke-a@the-simsis.invalid',
  SMOKE_EMAIL_B: 'smoke-b@the-simsis.invalid',
};

let isApplying = false;

const run = (program, args, input) =>
  execFileSync(program, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'inherit'],
  }).trim();
const gh = (args, input) => run('gh', args, input);
const ghJson = (path) => JSON.parse(gh(['api', path]));
const repository = () => gh(['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner']);

/** Does it, or only says it. */
async function change(description, action) {
  console.log(`${isApplying ? 'DO  ' : 'PLAN'} ${description}`);
  return isApplying ? action() : undefined;
}

const sendJson = (method, path, body) =>
  gh(['api', '--method', method, path, '--input', '-', '--silent'], JSON.stringify(body));

const setVariable = (name, value, scope = []) =>
  change(`variable ${name}`, () => gh(['variable', 'set', name, ...scope], value));
const setEnvironmentVariable = (name, value, environmentName = 'production') =>
  setVariable(name, value, ['--env', environmentName]);
const setSecret = (name, value, environmentName = 'production') =>
  change(`secret ${name}`, () => gh(['secret', 'set', name, '--env', environmentName], value));

const namesOf = (kind, scope = []) => {
  try {
    return JSON.parse(gh([kind, 'list', ...scope, '--json', 'name'])).map(({ name }) => name);
  } catch {
    // The environment does not exist yet.
    return [];
  }
};

/** An environment whose secrets only one kind of branch or tag can use. */
async function prepareEnvironment(environmentName, policy) {
  const base = `repos/${repository()}/environments`;
  const path = `${base}/${environmentName}`;
  await change(`environment ${environmentName}, only for the ${policy.type} ${policy.name}`, () =>
    sendJson('PUT', path, {
      deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
    }),
  );
  const exists = ghJson(base).environments.some(({ name }) => name === environmentName);
  if (exists && hasOnlyPolicy(path, policy)) return;
  await change(`its rule: ${policy.type} ${policy.name}`, () =>
    sendJson('POST', `${path}/deployment-branch-policies`, policy),
  );
}

const environment = () => prepareEnvironment('production', RELEASE_POLICY);

/** The existing rules stay as they are; only the list of checks is ours. */
export function withRequiredChecks(ruleset) {
  const { name, target, enforcement, conditions, bypass_actors, rules } = ruleset;
  const rule = {
    type: 'required_status_checks',
    parameters: {
      strict_required_status_checks_policy: false,
      do_not_enforce_on_create: false,
      required_status_checks: REQUIRED_CHECKS.map((context) => ({
        context,
        integration_id: GITHUB_ACTIONS_APP,
      })),
    },
  };
  const others = rules.filter(({ type }) => type !== rule.type);
  return { name, target, enforcement, conditions, bypass_actors, rules: [...others, rule] };
}

async function checks() {
  const base = `repos/${repository()}/rulesets`;
  const branchRulesets = ghJson(base).filter(({ target }) => target === 'branch');
  if (branchRulesets.length !== 1) throw new Error('Expected one ruleset for the default branch');
  const [{ id }] = branchRulesets;
  await change(`required checks of main: ${REQUIRED_CHECKS.join(', ')}`, () =>
    sendJson('PUT', `${base}/${id}`, withRequiredChecks(ghJson(`${base}/${id}`))),
  );
}

async function tags() {
  const base = `repos/${repository()}/rulesets`;
  if (ghJson(base).some(({ name }) => name === TAG_RULESET)) {
    console.log(`OK   ruleset ${TAG_RULESET}`);
    return;
  }
  await change(`only the owner creates, moves or deletes tags ${TAG_PATTERN}`, () =>
    sendJson('POST', base, {
      name: TAG_RULESET,
      target: 'tag',
      enforcement: 'active',
      bypass_actors: [ADMIN_ROLE],
      conditions: { ref_name: { include: [`refs/tags/${TAG_PATTERN}`], exclude: [] } },
      rules: [{ type: 'creation' }, { type: 'update' }, { type: 'deletion' }],
    }),
  );
}

async function cloudflare() {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: accountId } = requireEnv(
    process.env,
    ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
  );
  const pagesProject = process.env.CLOUDFLARE_PAGES_PROJECT?.trim() || PAGES_PROJECT;
  const client = createCloudflare({ token, accountId, pagesProject });
  const subdomain = await client.workersSubdomain();
  if (!subdomain) {
    throw new Error('Choose the workers.dev subdomain in the dashboard: it is public and lasting');
  }
  let project = await client.pagesProject();
  if (project) console.log(`OK   Pages project ${pagesProject}`);
  else {
    project = await change(`Pages project ${pagesProject}`, () => client.createPagesProject());
  }
  // Pages adds letters to the address when somebody else has the name.
  const host = project?.subdomain ?? `${pagesProject}.pages.dev`;
  const [api, gameServer] = WORKERS.map((name) => `the-simsis-${name}.${subdomain}.workers.dev`);
  await setVariable('PRODUCTION_WEB_ORIGIN', `https://${host}`);
  await setVariable('PRODUCTION_API_URL', `https://${api}`);
  await setVariable('PRODUCTION_GAME_SERVER_URL', `wss://${gameServer}`);
  await setEnvironmentVariable('CLOUDFLARE_ACCOUNT_ID', accountId);
  await setEnvironmentVariable('CLOUDFLARE_PAGES_PROJECT', pagesProject);
  await setSecret('CLOUDFLARE_API_TOKEN', token);
}

const readVariable = (name) => gh(['variable', 'get', name]);

async function supabase() {
  const values = requireEnv(process.env, [
    'SUPABASE_ACCESS_TOKEN',
    'SUPABASE_PROJECT_REF',
    'SUPABASE_DB_PASSWORD',
    'SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'BREVO_SMTP_LOGIN',
    'BREVO_SMTP_KEY',
    'BREVO_SENDER',
  ]);
  const projectRef = values.SUPABASE_PROJECT_REF;
  const client = createSupabaseManagement({ token: values.SUPABASE_ACCESS_TOKEN, projectRef });
  const { status, organization_slug: slug } = await client.project();
  const { plan } = await client.organization(slug);
  if (status !== 'ACTIVE_HEALTHY' || plan !== 'free') {
    throw new Error(`The project is ${status} and its organization has the plan ${plan}`);
  }
  await change('accounts: addresses, mails, limits and Brevo', () =>
    client.updateAuthConfig({
      ...expectedAuthConfig(readVariable('PRODUCTION_WEB_ORIGIN')),
      smtp_user: values.BREVO_SMTP_LOGIN,
      smtp_pass: values.BREVO_SMTP_KEY,
      smtp_admin_email: values.BREVO_SENDER,
      smtp_sender_name: 'The Simsis',
    }),
  );
  await setVariable('PRODUCTION_SUPABASE_URL', `https://${projectRef}.supabase.co`);
  await setVariable('PRODUCTION_SUPABASE_PUBLISHABLE_KEY', values.SUPABASE_PUBLISHABLE_KEY);
  await setEnvironmentVariable('SUPABASE_PROJECT_REF', projectRef);
  await setSecret('SUPABASE_ACCESS_TOKEN', values.SUPABASE_ACCESS_TOKEN);
  await setSecret('SUPABASE_DB_PASSWORD', values.SUPABASE_DB_PASSWORD);
  await setSecret('SUPABASE_SERVICE_ROLE_KEY', values.SUPABASE_SERVICE_ROLE_KEY);
}

async function accounts() {
  if (namesOf('secret', ['--env', 'production']).includes('SMOKE_PASSWORD')) {
    console.log('OK   test accounts');
    return;
  }
  const { SUPABASE_SERVICE_ROLE_KEY: serviceKey } = requireEnv(process.env, [
    'SUPABASE_SERVICE_ROLE_KEY',
  ]);
  const supabaseUrl = readVariable('PRODUCTION_SUPABASE_URL');
  const password = randomPassword();
  for (const [name, email] of Object.entries(TEST_EMAILS)) {
    await change(`account ${email}`, () =>
      ensureTestAccount({ supabaseUrl, serviceKey, email, password }),
    );
    await setSecret(name, email);
  }
  await setSecret('SMOKE_PASSWORD', password);
}

/** The private key opens the backups, so it stays with the owner and out of the repository. */
function createCertificate(keyFile) {
  // A key that is there may open older backups: it gets a certificate and is not replaced.
  const key = existsSync(keyFile)
    ? ['-key', keyFile]
    : ['-newkey', 'rsa:4096', '-nodes', '-keyout', keyFile];
  const options = ['-x509', '-sha256', '-days', '3650', '-subj', '/CN=the-simsis-backups'];
  return run('openssl', ['req', ...options, ...key]);
}

function repositoryExists(name) {
  try {
    execFileSync('gh', ['repo', 'view', name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** A key for one environment that writes in the repository of the backups and nowhere else. */
async function addDeployKey(target, environmentName) {
  const scratch = mkdtempSync(join(tmpdir(), 'simsis-key-'));
  const file = join(scratch, 'key');
  const title = `the-simsis ${environmentName}`;
  try {
    await change(`deploy key ${title}, which writes only in ${target}`, () => {
      run('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-C', title, '-f', file]);
      gh(['repo', 'deploy-key', 'add', `${file}.pub`, '-R', target, '-w', '-t', title]);
    });
    const key = isApplying ? readFileSync(file, 'utf8') : '';
    await setSecret('BACKUP_DEPLOY_KEY', key, environmentName);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function backups() {
  const { BACKUP_KEY_FILE } = requireEnv(process.env, ['BACKUP_KEY_FILE']);
  const keyFile = resolve(BACKUP_KEY_FILE);
  if (`${keyFile}${sep}`.startsWith(`${REPO_ROOT}${sep}`)) {
    throw new Error('BACKUP_KEY_FILE must be outside the repository');
  }
  const target = `${repository()}-backups`;
  if (!repositoryExists(target)) {
    // The README makes a default branch. Without it the first backup would be the default one, and
    // GitHub would refuse to delete it when it is old.
    const description = ['--description', 'Encrypted database backups'];
    await change(`private repository ${target}`, () =>
      gh(['repo', 'create', target, '--private', '--add-readme', ...description]),
    );
  }
  await addDeployKey(target, 'production');
  await setEnvironmentVariable('BACKUP_REPOSITORY', target);
  const certificate = await change(`certificate; its private key in ${keyFile}`, () =>
    createCertificate(keyFile),
  );
  await setEnvironmentVariable('BACKUP_CERTIFICATE', certificate);
}

/** Copies every day, with what they need and nothing that can deploy. */
async function daily() {
  const { SUPABASE_POOLER_HOST } = requireEnv(process.env, ['SUPABASE_POOLER_HOST']);
  await prepareEnvironment('backups', DAILY_POLICY);
  await setEnvironmentVariable('SUPABASE_POOLER_HOST', SUPABASE_POOLER_HOST, 'backups');
  const shared = DAILY_VARIABLES.filter((name) => name !== 'SUPABASE_POOLER_HOST');
  for (const name of shared) {
    const value = gh(['variable', 'get', name, '--env', 'production']);
    await setEnvironmentVariable(name, value, 'backups');
  }
  await addDeployKey(`${repository()}-backups`, 'backups');
  console.log('Now give it the password: gh secret set SUPABASE_DB_PASSWORD --env backups');
}

/** Without them the secrets are less protected than the documentation says. */
function missingProtections() {
  const base = `repos/${repository()}`;
  const rulesets = ghJson(`${base}/rulesets`).map(({ id }) => ghJson(`${base}/rulesets/${id}`));
  const required = rulesets.flatMap(({ rules }) =>
    rules
      .filter(({ type }) => type === 'required_status_checks')
      .flatMap(({ parameters }) => parameters.required_status_checks.map(({ context }) => context)),
  );
  const { environments } = ghJson(`${base}/environments`);
  const isPrepared = (environmentName, policy) =>
    environments.some(({ name }) => name === environmentName) &&
    hasOnlyPolicy(`${base}/environments/${environmentName}`, policy);
  const checks = [
    [
      isPrepared('production', RELEASE_POLICY),
      'environment production, only for release tags (step environment)',
    ],
    [isPrepared('backups', DAILY_POLICY), 'environment backups, only for main (step daily)'],
    [REQUIRED_CHECKS.every((name) => required.includes(name)), 'required checks (step checks)'],
    [
      rulesets.some(({ name, enforcement }) => name === TAG_RULESET && enforcement === 'active'),
      'protection of the release tags (step tags)',
    ],
  ];
  return checks.filter(([isThere]) => !isThere).map(([, what]) => what);
}

function hasOnlyPolicy(path, { name, type }) {
  if (!ghJson(path).deployment_branch_policy?.custom_branch_policies) return false;
  const policies = ghJson(`${path}/deployment-branch-policies`).branch_policies;
  return policies.length === 1 && policies[0].name === name && policies[0].type === type;
}

function status() {
  const scope = ['--env', 'production'];
  const dailyScope = ['--env', 'backups'];
  const groups = [
    ['repository variable', REPOSITORY_VARIABLES, namesOf('variable')],
    ['production variable', ENVIRONMENT_VARIABLES, namesOf('variable', scope)],
    ['production secret', ENVIRONMENT_SECRETS, namesOf('secret', scope)],
    ['backups variable', DAILY_VARIABLES, namesOf('variable', dailyScope)],
    ['backups secret', DAILY_SECRETS, namesOf('secret', dailyScope)],
  ];
  const missing = groups.flatMap(([kind, wanted, present]) =>
    wanted.filter((name) => !present.includes(name)).map((name) => `${kind} ${name}`),
  );
  missing.push(...missingProtections());
  missing.forEach((item) => console.log(`MISSING ${item}`));
  console.log(missing.length === 0 ? 'Everything is set' : `${missing.length} things are missing`);
}

const STEPS = { status, environment, checks, tags, cloudflare, supabase, accounts, backups, daily };

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { apply: { type: 'boolean', default: false } },
  });
  const step = STEPS[positionals[0]];
  if (!step || process.env.CI) throw new Error(`Steps: ${Object.keys(STEPS).join(', ')}`);
  isApplying = values.apply;
  await step();
}

if (process.argv[1] === import.meta.filename) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
