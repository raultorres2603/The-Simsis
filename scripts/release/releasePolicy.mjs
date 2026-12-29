/** Which releases may reach production. Pure rules, without network. */

const VERSION = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** Only stable versions: `v1.2.3`, without a suffix. */
export function parseVersion(tag) {
  const match = VERSION.exec(tag ?? '');
  if (!match) throw new Error('The tag must be a stable semantic version, such as v1.2.3');
  return { tag, numbers: match.slice(1).map(Number) };
}

export function compareVersions(a, b) {
  const left = parseVersion(a).numbers;
  const right = parseVersion(b).numbers;
  const index = left.findIndex((number, position) => number !== right[position]);
  return index < 0 ? 0 : left[index] - right[index];
}

/** What GitHub says about the release now, not what the event said when it was sent. */
export function releaseProblems({ release, tagCommit, eventCommit, owner, isInMain }) {
  const checks = [
    [release.draft, 'it is a draft'],
    [release.prerelease, 'it is a prerelease'],
    [release.author !== owner, 'it was not published by the owner of the repository'],
    [tagCommit !== eventCommit, 'the tag moved after the release was published'],
    [!isInMain, 'its commit is not in the history of main'],
  ];
  return checks.filter(([isWrong]) => isWrong).map(([, problem]) => problem);
}

/**
 * Records are read newest first (`deploymentRecords.mjs`). An `attempt` is written before anything
 * changes; a `release` or a `rollback` only after production passed its checks.
 */
const isHealthy = ({ kind }) => kind !== 'attempt';

export const lastHealthy = (records) => records.find(isHealthy) ?? null;

/**
 * The highest version that was ever deployed counts, so a rollback does not open the door to an
 * older release. The same version and commit again is a retry.
 */
export function orderProblem(candidate, records) {
  const [highest] = records
    .filter(({ kind }) => kind === 'release')
    .sort((a, b) => compareVersions(b.version, a.version));
  if (!highest) return null;
  const difference = compareVersions(candidate.version, highest.version);
  if (difference > 0) return null;
  if (difference < 0) return `${candidate.version} is older than ${highest.version}`;
  return candidate.commit === highest.commit
    ? null
    : `${candidate.version} was already deployed from another commit`;
}

/** A change of database or of Durable Objects that the older code would not understand. */
function barrierBetween(target, later) {
  const destructive = later.find(({ destructiveMigrations }) => destructiveMigrations.length > 0);
  if (destructive) return `${destructive.version} has destructive migrations`;
  const moved = later.find(({ durableObjectTag }) => durableObjectTag !== target.durableObjectTag);
  return moved ? `${moved.version} changes the Durable Object classes` : null;
}

/** The recorded release to go back to, or an error that says why it is not safe. */
export function findRollbackTarget({ version, commit }, records) {
  const isTarget = (record) => isHealthy(record) && record.version === version;
  const target = records.find(isTarget);
  if (!target) throw new Error(`${version} never reached production successfully`);
  if (target.commit !== commit) throw new Error(`The tag ${version} moved after its deployment`);
  const barrier = barrierBetween(target, records.slice(0, records.findLastIndex(isTarget)));
  if (barrier) throw new Error(`Going back is not safe: ${barrier}. Publish a fix instead`);
  return target;
}

/**
 * After a failed deployment: the healthy record to go back to and the parts that changed, last one
 * first. Without `parts` a person has to decide. The Workers and the web go back together, because
 * one protocol joins them.
 */
export function planRestore(attempted, records) {
  if (attempted.length === 0) return { parts: [], reason: 'nothing was deployed' };
  const previous = lastHealthy(records);
  if (!previous) return { parts: null, reason: 'there is no earlier release to go back to' };
  const barrier = barrierBetween(previous, records.slice(0, records.indexOf(previous)));
  if (barrier) return { parts: null, reason: barrier };
  return { previous, parts: [...attempted].reverse(), reason: null };
}
