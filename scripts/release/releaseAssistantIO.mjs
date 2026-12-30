import { setTimeout as wait } from 'node:timers/promises';
import { highestStableTag, REPOSITORY } from './releaseAssistant.mjs';

const ROUTE = `repos/${REPOSITORY}`;
const RUNS = `${ROUTE}/actions/workflows`;
const GITHUB = 'github.com';
const VARIABLES = [
  ['web', 'PRODUCTION_WEB_ORIGIN', '/version.json'],
  ['api', 'PRODUCTION_API_URL', '/health'],
  ['game server', 'PRODUCTION_GAME_SERVER_URL', '/health'],
];

function runner(exec, cwd, signal) {
  return async (command, args, label) => {
    const result = await exec(command, args, {
      cwd,
      signal,
      timeout: 20_000,
      maxBuffer: 1024 * 1024,
    });
    if (result.code !== 0 || result.killed || result.truncated) {
      throw new Error(`${label} could not be completed. Check local Git and GitHub CLI access.`);
    }
    return result.stdout.trim();
  };
}

function githubClient(run) {
  const api = async (path, label, ...args) => {
    const data = await run('gh', ['api', '--hostname', GITHUB, path, ...args], label);
    return data ? JSON.parse(data) : null;
  };
  const workflow = (file, query) => `${RUNS}/${file}.yml/runs?${query}`;
  return {
    async main() {
      const {
        commit: { sha },
      } = await api(`${ROUTE}/branches/main`, 'Read main');
      const query = `branch=main&event=push&head_sha=${sha}&per_page=1`;
      const {
        workflow_runs: [ci],
      } = await api(workflow('ci', query), 'Read push CI');
      return { sha, ci: ci?.conclusion ?? ci?.status ?? 'missing' };
    },
    actor: async () => (await api('user', 'Read GitHub identity')).login,
    releaseEnabled: async () =>
      (await api(`${RUNS}/release.yml`, 'Check release workflow')).state === 'active',
    highestTag: async () =>
      highestStableTag(await api(`${ROUTE}/git/matching-refs/tags/v`, 'Read stable tags')),
    latestRelease: async () =>
      (await api(`${ROUTE}/releases/latest`, 'Read latest stable release')).tag_name,
    async changes(tag, sha) {
      const { status, total_commits, commits, files } = await api(
        `${ROUTE}/compare/${encodeURIComponent(tag)}...${sha}?per_page=30`,
        'Compare main with last release',
      );
      return {
        relation: status,
        totalCommits: total_commits,
        subjects: commits.map(({ commit }) => commit.message.split('\n')[0].slice(0, 180)),
        relevantPaths: (files ?? [])
          .map(({ filename }) => filename)
          .filter((path) =>
            /^(supabase\/migrations\/|\.github\/workflows\/|apps\/game-server\/wrangler|packages\/game-types\/)/.test(
              path,
            ),
          )
          .slice(0, 30),
      };
    },
    async activeRuns() {
      const query = 'per_page=100';
      const args = [
        '--paginate',
        '--jq',
        '.workflow_runs[] | select(.status != "completed") | .id',
      ];
      const lists = await Promise.all(
        ['release', 'rollback'].map((file) =>
          run(
            'gh',
            ['api', '--hostname', GITHUB, workflow(file, query), ...args],
            `Check active ${file} runs`,
          ),
        ),
      );
      return lists.flatMap((list) => list.split('\n').filter(Boolean));
    },
    async releaseRuns({ tag, sha }) {
      const query = `event=release&branch=${encodeURIComponent(tag)}&head_sha=${sha}&per_page=10`;
      return (await api(workflow('release', query), 'Find release workflow')).workflow_runs;
    },
    async jobs(id) {
      const pages = await api(
        `${ROUTE}/actions/runs/${id}/jobs?per_page=100`,
        'Read job timings',
        '--paginate',
        '--slurp',
      );
      return Promise.all(
        pages
          .flatMap((page) => page.jobs)
          .map(async (job) => {
            const warningIds = await run(
              'gh',
              [
                'api',
                '--hostname',
                GITHUB,
                `${ROUTE}/check-runs/${job.id}/annotations?per_page=100`,
                '--paginate',
                '--jq',
                '.[] | select(.annotation_level == "warning") | .annotation_level',
              ],
              'Read workflow warning counts',
            ).catch(() => null);
            return {
              ...job,
              warnings: warningIds === null ? null : warningIds.split('\n').filter(Boolean).length,
            };
          }),
      );
    },
    createTag: ({ tag, sha }) =>
      api(
        `${ROUTE}/git/refs`,
        'Create approved tag',
        '--method',
        'POST',
        '-f',
        `ref=refs/tags/${tag}`,
        '-f',
        `sha=${sha}`,
      ),
    tagSha: async (tag) =>
      (await api(`${ROUTE}/git/ref/tags/${tag}`, 'Read approved tag')).object.sha,
    publishTag: (tag) =>
      run(
        'gh',
        [
          'release',
          'create',
          tag,
          '--repo',
          `${GITHUB}/${REPOSITORY}`,
          '--verify-tag',
          '--generate-notes',
          '--fail-on-no-commits',
        ],
        'Publish approved release',
      ),
    endpoint: async (name) =>
      (await api(`${ROUTE}/actions/variables/${name}`, 'Read public endpoint')).value,
  };
}

function publicUrl(value, path) {
  const url = new URL(value.replace(/^wss:/, 'https:'));
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('Production endpoint is not a plain HTTPS origin.');
  }
  return new URL(path, url.origin);
}

async function sample(url, target, signal) {
  const started = performance.now();
  try {
    const timeout = AbortSignal.timeout(6000);
    const response = await fetch(url, {
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: 'no-store',
    });
    const payload = response.ok ? await response.json() : null;
    return {
      ms: Math.round(performance.now() - started),
      status: response.status,
      matches: payload?.version === target.tag && payload?.commit === target.sha,
      observedVersion:
        typeof payload?.version === 'string' && /^v\d+\.\d+\.\d+$/.test(payload.version)
          ? payload.version
          : null,
    };
  } catch {
    return {
      ms: Math.round(performance.now() - started),
      status: null,
      matches: false,
      observedVersion: null,
    };
  }
}

async function probeEndpoints(github, target, signal) {
  return Promise.all(
    VARIABLES.map(async ([name, variable, path]) => {
      try {
        const url = publicUrl(await github.endpoint(variable), path);
        const samples = [];
        for (let index = 0; index < 3; index++) {
          signal?.throwIfAborted();
          samples.push(await sample(url, target, signal));
        }
        return {
          name,
          matches: samples.every(({ matches }) => matches),
          medianMs: samples.map(({ ms }) => ms).sort((a, b) => a - b)[1],
          samples,
        };
      } catch {
        return { name, matches: false, medianMs: null, samples: [] };
      }
    }),
  );
}

export async function connectReleaseAssistant(exec, cwd, signal) {
  const run = runner(exec, cwd, signal);
  const git = (...args) => run('git', args, 'Read local checkout');
  const origin = await git('remote', 'get-url', 'origin');
  const canonical = new Set([
    `https://${GITHUB}/${REPOSITORY}`,
    `https://${GITHUB}/${REPOSITORY}.git`,
    `git@${GITHUB}:${REPOSITORY}.git`,
    `ssh://git@${GITHUB}/${REPOSITORY}.git`,
  ]);
  if (!canonical.has(origin))
    throw new Error('Run this tool in the canonical The Simsis checkout.');
  const github = githubClient(run);
  return {
    github,
    signal,
    wait: () => wait(10_000, undefined, { signal }),
    probe: (target) => probeEndpoints(github, target, signal),
    async checkout(sha) {
      const [branch, head, changes] = await Promise.all([
        git('branch', '--show-current'),
        git('rev-parse', 'HEAD'),
        git('--no-optional-locks', 'status', '--porcelain'),
      ]);
      return branch === 'main' && head === sha && !changes;
    },
  };
}
