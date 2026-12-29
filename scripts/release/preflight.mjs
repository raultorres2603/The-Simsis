import { requestJson } from './http.mjs';
import { planMigrations } from './migrations.mjs';
import { WORKERS } from './paths.mjs';
import { keyHeaders } from './supabaseAdmin.mjs';
import { authConfigProblems, expectedAuthConfig } from './supabaseManagement.mjs';

/**
 * Checks of the accounts before a release changes anything. Each one answers with its problems, so
 * the owner sees all of them at once.
 */

const workerUrl = (name, subdomain) => `https://${name}.${subdomain}.workers.dev`;
const nameOf = (worker) => `the-simsis-${worker}`;

async function cloudflareProblems({ cloudflare, config, pagesProject }) {
  await cloudflare.account();
  const subdomain = await cloudflare.workersSubdomain();
  if (!subdomain) return ['the Cloudflare account has no workers.dev subdomain'];
  const project = await cloudflare.pagesProject();
  if (!project) return [`the Pages project ${pagesProject} does not exist`];
  const [api, gameServer] = WORKERS.map((worker) => workerUrl(nameOf(worker), subdomain));
  const checks = [
    [config.apiUrl !== api, 'PRODUCTION_API_URL is not the address of the API Worker'],
    [
      config.gameServerUrl !== gameServer.replace('https:', 'wss:'),
      'PRODUCTION_GAME_SERVER_URL is not the address of the game server',
    ],
    [
      config.webOrigin !== `https://${project.subdomain}` &&
        !project.domains?.includes(new URL(config.webOrigin).host),
      'PRODUCTION_WEB_ORIGIN is not an address of the Pages project',
    ],
    [Boolean(project.source), 'the Pages project deploys from Git by itself'],
    [
      project.production_branch !== 'main',
      'the production branch of the Pages project is not main',
    ],
    [(await cloudflare.previewDeployments()).length > 0, 'the Pages project has previews'],
  ];
  return checks.filter(([isWrong]) => isWrong).map(([, problem]) => problem);
}

async function supabaseProblems({ supabase, config, projectRef }) {
  const project = await supabase.project();
  if (project.status !== 'ACTIVE_HEALTHY') {
    return [
      `the Supabase project is ${project.status}; the free plan pauses it after a quiet week`,
    ];
  }
  const { plan } = await supabase.organization(project.organization_slug);
  const auth = authConfigProblems(
    expectedAuthConfig(config.webOrigin),
    await supabase.authConfig(),
  );
  return [
    ...(config.supabaseUrl === `https://${projectRef}.supabase.co`
      ? []
      : ['PRODUCTION_SUPABASE_URL is not the project SUPABASE_PROJECT_REF']),
    ...(plan === 'free' ? [] : ['the Supabase organization is not on the free plan']),
    ...(auth.length > 0 ? [`Supabase Auth differs from the repository: ${auth.join(', ')}`] : []),
  ];
}

/** Both keys are tried where only the right kind of key may enter. Nothing is written. */
async function keyProblems({ config, serviceKey }) {
  const tryKey = async (path, key) => {
    const options = { headers: keyHeaders(key), allow: [401, 403] };
    return (await requestJson(`${config.supabaseUrl}/auth/v1${path}`, options)).status;
  };
  const publishable = await tryKey('/settings', config.supabasePublishableKey);
  const service = await tryKey('/admin/users?per_page=1', serviceKey);
  return [
    ...(publishable === 200 ? [] : ['PRODUCTION_SUPABASE_PUBLISHABLE_KEY is refused']),
    ...(service === 200 ? [] : ['SUPABASE_SERVICE_ROLE_KEY is refused']),
  ];
}

const problemOf = (error) => [error instanceof Error ? error.message : String(error)];

export async function accountProblems(context) {
  const checks = [cloudflareProblems, supabaseProblems, keyProblems];
  return (await Promise.all(checks.map((check) => check(context).catch(problemOf)))).flat();
}

/** What runs now and what this release would change in the database. */
export async function inspectProduction({ cloudflare, supabase, localMigrations }) {
  const [api, gameServer, pages, applied] = await Promise.all([
    ...WORKERS.map((worker) => cloudflare.workerVersion(nameOf(worker))),
    cloudflare.pagesDeployment(),
    supabase.appliedMigrations(),
  ]);
  const pending = planMigrations(localMigrations, applied);
  return { live: { api, 'game-server': gameServer, web: pages }, applied, pending };
}
