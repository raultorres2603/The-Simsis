import { compareVersions, parseVersion } from './releasePolicy.mjs';

const SHA = /^[a-f0-9]{40}$/;
const OWNER = 'raultorres2603';
export const REPOSITORY = `${OWNER}/The-Simsis`;
const REPO_URL = `https://github.com/${REPOSITORY}`;

export function releaseTarget(tag, sha) {
  const { numbers } = parseVersion(tag);
  if (
    !numbers.every(Number.isSafeInteger) ||
    tag !== `v${numbers.join('.')}` ||
    sha?.length !== 40 ||
    !SHA.test(sha)
  ) {
    throw new Error('Use a stable tag and the full 40-character commit SHA.');
  }
  return { tag, sha };
}

export function highestStableTag(refs) {
  const stable = refs.flatMap(({ ref }) => {
    try {
      return [releaseTarget(ref.slice('refs/tags/'.length), '0'.repeat(40)).tag];
    } catch {
      return [];
    }
  });
  return stable.sort(compareVersions).at(-1) ?? null;
}

export async function inspectRelease(github) {
  const [{ sha, ci }, latestTag, highestTag, active] = await Promise.all([
    github.main(),
    github.latestRelease(),
    github.highestTag(),
    github.activeRuns(),
  ]);
  const changes = await github.changes(latestTag, sha);
  return { sha, ci, latestTag, highestTag, active, changes };
}

async function checkPublication(github, checkout, { tag, sha }) {
  const [clean, actor, { sha: main, ci }, highestTag, active] = await Promise.all([
    checkout(sha),
    github.actor(),
    github.main(),
    github.highestTag(),
    github.activeRuns(),
  ]);
  if (!clean || main !== sha)
    throw new Error('The clean local and remote main must match the approved SHA.');
  if (actor !== OWNER)
    throw new Error('Publication requires the repository owner’s GitHub CLI session.');
  if (ci !== 'success') throw new Error(`Push CI for this SHA is not green (${ci}).`);
  if (highestTag && compareVersions(tag, highestTag) <= 0) {
    throw new Error(`${tag} must be higher than existing stable tag ${highestTag}.`);
  }
  if (active.length) throw new Error('A production release or rollback is already active.');
  const latest = await github.latestRelease();
  const { relation, totalCommits } = await github.changes(latest, sha);
  if (relation !== 'ahead' || totalCommits < 1) {
    throw new Error(`The approved SHA must be ahead of the latest stable release (${latest}).`);
  }
  if (!(await github.releaseEnabled()))
    throw new Error('The production release workflow is disabled.');
}

export async function publishRelease({ github, checkout, confirm, signal }, candidate) {
  const target = releaseTarget(candidate.tag, candidate.sha);
  signal?.throwIfAborted();
  await checkPublication(github, checkout, target);
  if (!(await confirm(target))) return { publication: 'declined' };
  signal?.throwIfAborted();
  await checkPublication(github, checkout, target);
  signal?.throwIfAborted();

  // Creating a Git ref has create-only semantics. Do not let release creation reuse a tag
  // someone else created during the approval window or silently choose the latest main.
  const url = `${REPO_URL}/releases/tag/${target.tag}`;
  try {
    await github.createTag(target);
    signal?.throwIfAborted();
    if ((await github.tagSha(target.tag)) !== target.sha) throw new Error('Tag changed.');
    await github.publishTag(target.tag);
  } catch {
    return {
      publication: 'unconfirmed',
      url,
      warning:
        'The tag or release may exist. Inspect GitHub before taking any action; do not retry automatically.',
    };
  }
  return { publication: 'published', url };
}

function runMatches(run, { tag, sha }) {
  return run.event === 'release' && run.head_branch === tag && run.head_sha === sha;
}

export function completedStages(jobs) {
  const summarize = (stage) => {
    const elapsed = Date.parse(stage.completed_at) - Date.parse(stage.started_at);
    return {
      name: stage.name,
      result: stage.conclusion ?? stage.status,
      seconds: Number.isFinite(elapsed) && elapsed >= 0 ? elapsed / 1000 : null,
    };
  };
  return jobs.map((job) => ({
    ...summarize(job),
    warningAnnotations: job.warnings ?? null,
    steps: job.steps?.map(summarize) ?? [],
  }));
}

async function findRun({ github, wait, signal, progress }, target, attempts) {
  let run = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    signal?.throwIfAborted();
    run =
      (await github.releaseRuns(target)).find((candidate) => runMatches(candidate, target)) ?? null;
    progress?.(run ? `Release workflow: ${run.status}` : 'Waiting for the release workflow');
    if (run?.status === 'completed') break;
    if (attempt + 1 < attempts) await wait();
  }
  return run;
}

export async function auditRelease(deps, candidate, attempts = 1) {
  const target = releaseTarget(candidate.tag, candidate.sha);
  const warnings = [];
  const run = await findRun(deps, target, attempts).catch(() => {
    warnings.push('Could not read the release workflow; its outcome is unknown.');
    return null;
  });
  deps.signal?.throwIfAborted();
  if (!run) warnings.push('No matching release run was found.');
  else if (run.status !== 'completed')
    warnings.push('Workflow has not finished; resume audit later.');
  else if (run.conclusion !== 'success')
    warnings.push('Workflow did not succeed. No recovery was requested.');
  const [jobs, publicChecks] = await Promise.all([
    run
      ? deps.github
          .jobs(run.id)
          .then(completedStages)
          .catch(() => null)
      : null,
    deps.probe(target).catch(() => null),
  ]);
  deps.signal?.throwIfAborted();
  if (!jobs?.length) warnings.push('No job timing evidence available.');
  else if (jobs.some(({ warningAnnotations }) => warningAnnotations === null)) {
    warnings.push('Some workflow warning counts could not be read.');
  }
  if (!publicChecks?.length) warnings.push('Public version and latency evidence unavailable.');
  else if (publicChecks.some(({ matches }) => !matches))
    warnings.push('Public version does not match or could not be verified.');
  return {
    ...target,
    workflow: run && {
      url: `${REPO_URL}/actions/runs/${run.id}`,
      status: run.status,
      result: run.conclusion,
      queued: run.created_at,
      started: run.run_started_at,
      updated: run.updated_at,
    },
    jobs,
    publicChecks,
    warnings,
  };
}
