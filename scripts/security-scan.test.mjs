import test from 'node:test';
import assert from 'node:assert/strict';
import registerSecurityGate, { opensPullRequest } from '../.agents/pi/securityGate.ts';
import { readCodeReport } from './security-scan.mjs';

const PULL_REQUEST = { toolName: 'github_create_pull_request', input: { head: 'fix' } };

function gate({ scanCode = 0, changes = '', branch = 'fix' } = {}) {
  let handler;
  let scans = 0;
  registerSecurityGate({
    on(_name, fn) {
      handler = fn;
    },
    async exec(program, args) {
      if (program === 'node') {
        scans += 1;
        return { code: scanCode, stdout: 'ERROR a.ts:1 some-rule', stderr: '' };
      }
      const stdout = { 'rev-parse': '/repo\n', branch: `${branch}\n`, status: changes }[args[0]];
      return { code: 0, stdout };
    },
  });
  return { call: (event) => handler(event, { cwd: '/repo' }), scans: () => scans };
}

test('recognises every way of opening a pull request', () => {
  assert.ok(opensPullRequest('github_create_pull_request', {}));
  assert.ok(opensPullRequest('mcp', { tool: 'github_create_pull_request', args: '{}' }));
  assert.ok(opensPullRequest('bash', { command: 'git push && gh pr create --fill' }));
  assert.ok(opensPullRequest('bash', { command: 'GH_TOKEN=x gh -R a/b pr create' }));
  for (const command of [
    'bash -c "gh pr create --fill"',
    'timeout 60 gh pr create',
    'echo "$(gh pr create --fill)"',
    'gh api repos/a/b/pulls -f title=x -f head=y',
    'curl -X POST https://api.github.com/repos/a/b/pulls -d @body.json',
  ]) {
    assert.ok(opensPullRequest('bash', { command }), command);
  }
  assert.ok(!opensPullRequest('bash', { command: 'gh api repos/a/b/pulls' }));
  assert.ok(
    !opensPullRequest('bash', { command: 'curl -s https://api.github.com/repos/a/b/pulls' }),
  );
  assert.ok(!opensPullRequest('bash', { command: 'gh pr list' }));
  assert.ok(!opensPullRequest('bash', { command: 'git commit -m "gh pr create"' }));
  assert.ok(!opensPullRequest('github_get_pull_request', {}));
});

test('a clean scan lets the pull request through', async () => {
  const { call, scans } = gate();
  assert.equal(await call(PULL_REQUEST), undefined);
  assert.equal(scans(), 1);
});

test('a scan with findings, or that cannot run, stops the pull request', async () => {
  for (const scanCode of [1, 127]) {
    const result = await gate({ scanCode }).call(PULL_REQUEST);
    assert.equal(result.block, true);
    assert.match(result.reason, /some-rule/);
  }
});

test('what is scanned must be what the pull request carries', async () => {
  const dirty = gate({ changes: ' M a.ts\n' });
  assert.match((await dirty.call(PULL_REQUEST)).reason, /Commit the changes/);
  const elsewhere = gate({ branch: 'main' });
  assert.match((await elsewhere.call(PULL_REQUEST)).reason, /Switch to fix/);
  assert.equal(dirty.scans() + elsewhere.scans(), 0);
});

test('other operations do not scan', async () => {
  const { call, scans } = gate();
  assert.equal(await call({ toolName: 'bash', input: { command: 'git status' } }), undefined);
  assert.equal(scans(), 0);
});

test('reads the findings and the number of files of a report', () => {
  const finding = {
    check_id: 'rule',
    path: 'a.ts',
    start: { line: 3 },
    extra: { severity: 'ERROR', message: 'Do\n not' },
  };
  const report = readCodeReport(
    JSON.stringify({ results: [finding], paths: { scanned: ['a.ts', 'b.ts'] } }),
  );
  assert.deepEqual(report, { findings: ['ERROR a.ts:3 rule\n    Do not'], scannedFiles: 2 });
});
