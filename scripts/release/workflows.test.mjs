import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { REQUIRED_CHECKS, withRequiredChecks } from './bootstrap.mjs';
import { REPO_ROOT } from './paths.mjs';
import {
  DAILY_SECRETS,
  DAILY_VARIABLES,
  ENVIRONMENT_SECRETS,
  REPOSITORY_VARIABLES,
} from './requirements.mjs';

/** The policy of releases, read from the workflows: only a published release changes production. */

const folder = join(REPO_ROOT, '.github', 'workflows');
const workflows = Object.fromEntries(
  readdirSync(folder).map((file) => [file, readFileSync(join(folder, file), 'utf8')]),
);
const {
  'ci.yml': ci,
  'release.yml': release,
  'rollback.yml': rollback,
  'daily-backup.yml': daily,
} = workflows;
const triggers = (text) => /\non:\n([\s\S]*?)\n(?=\S)/.exec(text)[1].replace(/\s+/g, ' ').trim();

test('only a published release starts a deployment', () => {
  assert.equal(triggers(release), 'release: types: [published]');
  assert.equal(triggers(rollback), 'workflow_dispatch:');
  assert.match(
    release,
    /if: \$\{\{ !github\.event\.release\.draft && !github\.event\.release\.prerelease \}\}/,
  );
  assert.match(rollback, /if: \$\{\{ github\.ref_type == 'tag' \}\}/);
});

test('no other workflow can see production', () => {
  for (const [file, text] of Object.entries(workflows)) {
    assert.doesNotMatch(text, /pull_request_target|workflow_run|secrets: inherit/, file);
    if (['release.yml', 'rollback.yml', 'daily-backup.yml'].includes(file)) continue;
    assert.doesNotMatch(text, /secrets\.|environment:|: write|wrangler deploy|pages deploy/, file);
  }
  // Only the last jobs have the environment, never the one that builds.
  for (const text of [release, rollback]) assert.equal(text.match(/name: production\n/g).length, 1);
  const bundleJob = /\n {2}bundle:\n([\s\S]*?)\n {2}deploy:\n/.exec(release)[1];
  assert.doesNotMatch(bundleJob, /secrets\./);
});

test('one change of production at a time, and none is cancelled', () => {
  for (const text of [release, rollback, daily]) {
    assert.match(text, /\nconcurrency:\n {2}group: production\n {2}cancel-in-progress: false\n/);
    assert.match(text, /\npermissions: \{\}\n/);
  }
});

test('every action is pinned to a commit and no text of a person enters a command', () => {
  for (const [file, text] of Object.entries(workflows)) {
    for (const [, action] of text.matchAll(/uses: (\S+)/g)) {
      assert.match(action, /^\.\/|@[0-9a-f]{40}$/, `${file}: ${action}`);
    }
    for (const [command] of text.matchAll(/run: (?:\|\n(?: {10,}.*\n|\n)+|.*\n)/g)) {
      assert.doesNotMatch(command, /\$\{\{/, `${file}: ${command}`);
    }
  }
});

test('the release passes every value that the preflight asks for', () => {
  ENVIRONMENT_SECRETS.forEach((name) => assert.ok(release.includes(`secrets.${name} }}`), name));
  REPOSITORY_VARIABLES.forEach((name) => assert.ok(release.includes(`vars.${name} }}`), name));
});

test('the daily copy only reads, with its own environment and nothing that deploys', () => {
  assert.match(triggers(daily), /^schedule: .*cron: '[\d ]+\* \* \*' workflow_dispatch:$/);
  assert.match(daily, /\n {4}environment:\n {6}name: backups\n/);
  assert.doesNotMatch(
    daily,
    /name: production\n|CLOUDFLARE|ACCESS_TOKEN|SERVICE_ROLE|contents: write/,
  );
  const used = [...daily.matchAll(/secrets\.(\w+)/g)].map(([, name]) => name);
  assert.deepEqual(used.sort(), [...DAILY_SECRETS].sort());
  DAILY_VARIABLES.forEach((name) => assert.ok(daily.includes(`vars.${name} }}`), name));
});

test('the checks that a pull request needs are the jobs of CI', () => {
  const names = [...ci.matchAll(/\n {4}name: (.+)\n/g)].map(([, name]) => name);
  assert.deepEqual([...REQUIRED_CHECKS].sort(), names.sort());
});

test('adding the required checks keeps the other rules of the owner', () => {
  const rules = [{ type: 'deletion' }, { type: 'required_status_checks', parameters: {} }];
  const updated = withRequiredChecks({ id: 1, name: 'Default', bypass_actors: ['x'], rules });
  assert.deepEqual(
    updated.rules.map(({ type }) => type),
    ['deletion', 'required_status_checks'],
  );
  assert.deepEqual(updated.bypass_actors, ['x']);
  assert.equal(updated.rules[1].parameters.required_status_checks.length, REQUIRED_CHECKS.length);
});
