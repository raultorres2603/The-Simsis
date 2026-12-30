import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  auditRelease,
  highestStableTag,
  inspectRelease,
  publishRelease,
  releaseTarget,
} from './releaseAssistant.mjs';
import { connectReleaseAssistant } from './releaseAssistantIO.mjs';

const SHA = '1'.repeat(40);
const OTHER_SHA = '2'.repeat(40);
const TARGET = { tag: 'v0.2.0', sha: SHA };

function fakeDependencies() {
  const writes = [];
  const deps = {
    checkout: async () => true,
    confirm: async (target) => {
      assert.deepEqual(target, TARGET);
      return true;
    },
    github: {
      actor: async () => 'raultorres2603',
      main: async () => ({ sha: SHA, ci: 'success' }),
      latestRelease: async () => 'v0.1.0',
      highestTag: async () => 'v0.1.0',
      activeRuns: async () => [],
      changes: async () => ({ relation: 'ahead', totalCommits: 1, subjects: ['Fix tool'] }),
      releaseEnabled: async () => true,
      createTag: async (target) => writes.push(['createTag', target]),
      tagSha: async () => SHA,
      publishTag: async (tag) => writes.push(['publishTag', tag]),
    },
  };
  return { deps, writes };
}

test('inspection returns release decision evidence without asking for approval or writing', async () => {
  const { deps, writes } = fakeDependencies();
  assert.deepEqual(await inspectRelease(deps.github), {
    sha: SHA,
    ci: 'success',
    latestTag: 'v0.1.0',
    highestTag: 'v0.1.0',
    active: [],
    changes: { relation: 'ahead', totalCommits: 1, subjects: ['Fix tool'] },
  });
  assert.deepEqual(writes, []);
});

test('malformed targets are refused and sorting is numeric', () => {
  for (const tag of ['--draft', 'v1.0.0-rc.1', 'v01.0.0', 'v99999999999999999.0.0', 'v1.0.0\n']) {
    assert.throws(() => releaseTarget(tag, SHA));
  }
  assert.throws(() => releaseTarget('v1.0.0', 'main'));
  assert.throws(() => releaseTarget('v1.0.0', `${SHA}\n`));
  const refs = ['v1.3.0', 'v1.10.0', 'v2.0.0-beta.1'].map((tag) => ({ ref: `refs/tags/${tag}` }));
  assert.equal(highestStableTag(refs), 'v1.10.0');
});

test('publication writes the exact approved ref before publishing', async () => {
  const { deps, writes } = fakeDependencies();
  assert.equal((await publishRelease(deps, TARGET)).publication, 'published');
  assert.deepEqual(writes, [
    ['createTag', TARGET],
    ['publishTag', TARGET.tag],
  ]);
});

test('decline and abort during dialog are non-mutating', async () => {
  const { deps, writes } = fakeDependencies();
  deps.confirm = async () => false;
  assert.equal((await publishRelease(deps, TARGET)).publication, 'declined');
  const abort = new AbortController();
  deps.signal = abort.signal;
  deps.confirm = async () => {
    abort.abort();
    return true;
  };
  await assert.rejects(publishRelease(deps, TARGET), { name: 'AbortError' });
  assert.deepEqual(writes, []);
});

test('preflight refuses bad credentials, CI, versions, competing operations and unchanged source', async (t) => {
  const scenarios = [
    ['checkout', async () => false, /clean local/],
    ['actor', async () => 'another-user', /repository owner/],
    ['main', async () => ({ sha: SHA, ci: 'failure' }), /CI .*not green/],
    ['highestTag', async () => TARGET.tag, /higher than/],
    ['activeRuns', async () => [1], /already active/],
    ['changes', async () => ({ relation: 'identical', totalCommits: 0 }), /must be ahead/],
    ['releaseEnabled', async () => false, /workflow is disabled/],
  ];
  for (const [field, override, reason] of scenarios) {
    await t.test(field, async () => {
      const { deps, writes } = fakeDependencies();
      deps.confirm = async () => assert.fail('Preflight must fail before asking the owner');
      (field === 'checkout' ? deps : deps.github)[field] = override;
      await assert.rejects(publishRelease(deps, TARGET), reason);
      assert.deepEqual(writes, []);
    });
  }
});

test('a head change during approval is rejected on recheck', async () => {
  const { deps, writes } = fakeDependencies();
  deps.confirm = async () => {
    deps.github.main = async () => ({ sha: OTHER_SHA, ci: 'success' });
    return true;
  };
  await assert.rejects(publishRelease(deps, TARGET), /clean local and remote main/);
  assert.deepEqual(writes, []);
});

test('an ambiguous or moved tag is never retried, overwritten, or published', async () => {
  const { deps, writes } = fakeDependencies();
  deps.github.tagSha = async () => OTHER_SHA;
  assert.equal((await publishRelease(deps, TARGET)).publication, 'unconfirmed');
  assert.deepEqual(writes, [['createTag', TARGET]]);
  deps.github.createTag = async () => {
    throw new Error('Already exists or network unavailable');
  };
  assert.equal((await publishRelease(deps, TARGET)).publication, 'unconfirmed');
  assert.deepEqual(writes, [['createTag', TARGET]]);
});

const run = {
  id: 1,
  event: 'release',
  head_sha: SHA,
  head_branch: TARGET.tag,
  status: 'completed',
};
const publicResult = [{ name: 'web', matches: true, medianMs: 42 }];

function fakeAudit(conclusion) {
  return {
    github: {
      releaseRuns: async () => [
        { ...run, id: 2, head_branch: 'v1.7.0' },
        { ...run, id: 3, head_sha: OTHER_SHA },
        { ...run, id: 4, event: 'workflow_dispatch' },
        { ...run, conclusion },
      ],
      jobs: async (id) => {
        assert.equal(id, 1);
        return [
          {
            name: 'Deploy',
            conclusion,
            started_at: '2026-01-01T00:00:00Z',
            completed_at: '2026-01-01T00:00:12Z',
            warnings: 1,
          },
        ];
      },
    },
    probe: async () => publicResult,
  };
}

test('audit pins tag, SHA and event, retaining evidence on success or failure', async () => {
  for (const conclusion of ['success', 'failure']) {
    const result = await auditRelease(fakeAudit(conclusion), TARGET);
    assert.match(result.workflow.url, /runs\/1$/);
    assert.equal(result.workflow.result, conclusion);
    assert.equal(result.jobs[0].seconds, 12);
    assert.equal(result.jobs[0].warningAnnotations, 1);
    assert.deepEqual(result.publicChecks, publicResult);
    assert.equal(
      result.warnings.some((warning) => warning.includes('No recovery')),
      conclusion === 'failure',
    );
  }
});

test('audit bounds polling and still reports public evidence when no run appears', async () => {
  const deps = fakeAudit('success');
  let waits = 0;
  deps.github.releaseRuns = async () => [];
  deps.wait = async () => {
    waits++;
  };
  const result = await auditRelease(deps, TARGET, 3);
  assert.equal(waits, 2);
  assert.equal(result.workflow, null);
  assert.ok(result.warnings.includes('No matching release run was found.'));
  assert.deepEqual(result.publicChecks, publicResult);
});

test('transport pins GitHub host, uses create-only refs and verifies the tag on publication', async () => {
  const calls = [];
  const exec = async (command, args) => {
    calls.push([command, ...args]);
    return {
      code: 0,
      stdout: command === 'git' ? 'https://github.com/raultorres2603/The-Simsis.git' : '{}',
    };
  };
  const { github } = await connectReleaseAssistant(exec, '/project');
  await github.createTag(TARGET);
  await github.publishTag(TARGET.tag);
  assert.deepEqual(calls, [
    ['git', 'remote', 'get-url', 'origin'],
    [
      'gh',
      'api',
      '--hostname',
      'github.com',
      'repos/raultorres2603/The-Simsis/git/refs',
      '--method',
      'POST',
      '-f',
      'ref=refs/tags/v0.2.0',
      '-f',
      `sha=${SHA}`,
    ],
    [
      'gh',
      'release',
      'create',
      'v0.2.0',
      '--repo',
      'github.com/raultorres2603/The-Simsis',
      '--verify-tag',
      '--generate-notes',
      '--fail-on-no-commits',
    ],
  ]);
});
