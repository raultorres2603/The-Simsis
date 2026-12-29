#!/usr/bin/env node
/**
 * Decides whether a release, or a rollback to one, may go on. It runs before any job that can see
 * the credentials of production.
 *
 *   node scripts/release/validate-release.mjs (release | rollback)
 *
 * The tag comes in the environment and never inside a command: it is text that a person wrote.
 */
import { appendFileSync } from 'node:fs';
import process from 'node:process';
import { createGitHub } from './github.mjs';
import {
  findRollbackTarget,
  lastHealthy,
  orderProblem,
  parseVersion,
  releaseProblems,
} from './releasePolicy.mjs';
import { requireEnv } from './requirements.mjs';

async function historyProblem(github, commit, records) {
  const previous = lastHealthy(records);
  if (!previous || (await github.isAncestor(previous.commit, commit))) return null;
  return `it does not contain ${previous.version}, which is in production`;
}

async function main() {
  const operation = process.argv[2];
  if (!['release', 'rollback'].includes(operation)) throw new Error('Use release or rollback');
  const env = requireEnv(process.env, [
    'RELEASE_TAG',
    'GITHUB_SHA',
    'GITHUB_ACTOR',
    'GITHUB_TOKEN',
    'GITHUB_REPOSITORY',
    'GITHUB_REPOSITORY_OWNER',
    'GITHUB_OUTPUT',
  ]);
  const { tag } = parseVersion(env.RELEASE_TAG);
  const owner = env.GITHUB_REPOSITORY_OWNER;
  const commit = env.GITHUB_SHA;
  const github = createGitHub({ token: env.GITHUB_TOKEN, repository: env.GITHUB_REPOSITORY });
  const [release, tagCommit, isInMain, records] = await Promise.all([
    github.release(tag),
    github.tagCommit(tag),
    github.isAncestor(commit, 'main'),
    github.records(),
  ]);

  const problems = releaseProblems({ release, tagCommit, eventCommit: commit, owner, isInMain });
  if (env.GITHUB_ACTOR !== owner) problems.push('it was not started by the owner');
  if (operation === 'rollback') {
    findRollbackTarget({ version: tag, commit }, records);
  } else {
    problems.push(orderProblem({ version: tag, commit }, records));
    problems.push(await historyProblem(github, commit, records));
  }
  const found = problems.filter(Boolean);
  if (found.length > 0) throw new Error(`${tag} cannot be deployed:\n- ${found.join('\n- ')}`);

  const verified = await github.passedCi(commit);
  const outputs = { version: tag, commit, ci_verified: verified };
  const lines = Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`);
  appendFileSync(env.GITHUB_OUTPUT, lines.join(''));
  console.log(`${tag} is commit ${commit}. CI of main: ${verified ? 'passed' : 'runs again here'}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
