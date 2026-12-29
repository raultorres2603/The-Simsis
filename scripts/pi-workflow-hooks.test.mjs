import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { githubRisk, shellRisk } from '../.agents/pi/commandRisk.ts';
import registerHooks from '../.agents/pi/guardrails.ts';
import { ROUTES, missingSkills, skillsIn } from '../.agents/pi/skillRouting.ts';

function harness({
  ui = true,
  confirmed = false,
  statuses = ['## fix\n', '## fix\n'],
  changed = [],
  branch = 'fix',
} = {}) {
  const handlers = new Map();
  const messages = [];
  let calls = 0;
  const pi = {
    on(name, fn) {
      handlers.set(name, fn);
    },
    async exec(_program, args) {
      if (args.includes('diff')) return { code: 0, stdout: changed.join('\0') };
      if (args.includes('ls-files')) return { code: 0, stdout: '' };
      if (args.includes('branch')) return { code: 0, stdout: `${branch}\n` };
      return { code: 0, stdout: statuses[Math.min(calls++, statuses.length - 1)] };
    },
    sendMessage(...args) {
      messages.push(args);
    },
  };
  const ctx = {
    cwd: '/repo',
    hasUI: ui,
    ui: {
      async confirm() {
        return confirmed;
      },
    },
  };
  registerHooks(pi);
  return { handlers, ctx, messages };
}

test('protects sensitive writes and obvious risky commands without blocking ordinary work', async () => {
  const { handlers, ctx } = harness();
  const call = handlers.get('tool_call');
  assert.equal(
    (await call({ toolName: 'write', input: { path: '/repo/.env.local' } }, ctx)).block,
    true,
  );
  assert.equal(
    (await call({ toolName: 'bash', input: { command: 'wrangler deploy' } }, ctx)).block,
    true,
  );
  assert.equal(
    await call({ toolName: 'bash', input: { command: 'wrangler deploy --dry-run' } }, ctx),
    undefined,
  );
  assert.equal(
    await call({ toolName: 'write', input: { path: '/repo/.env.example' } }, ctx),
    undefined,
  );
  assert.equal(
    await call({ toolName: 'bash', input: { command: 'git status --short' } }, ctx),
    undefined,
  );
  for (const command of [
    'git push --dry-run origin main',
    'git clean -nfd',
    'pnpm --filter @the-simsis/api deploy --dry-run',
    'pnpm --filter @the-simsis/api run deploy --dry-run',
    'pnpm run deploy:api --dry-run',
    'npm run deploy:api -- --dry-run',
  ]) {
    assert.equal(await call({ toolName: 'bash', input: { command } }, ctx), undefined);
  }
  assert.equal(
    (
      await call(
        { toolName: 'bash', input: { command: 'wrangler deploy --dry-run && wrangler deploy' } },
        ctx,
      )
    ).block,
    true,
  );
  const allowed = harness({ confirmed: true });
  assert.equal(
    await allowed.handlers.get('tool_call')(
      { toolName: 'edit', input: { path: '.dev.vars' } },
      allowed.ctx,
    ),
    undefined,
  );
  const headless = harness({ ui: false });
  for (const command of [
    'pnpm --filter @the-simsis/api deploy',
    'pnpm --filter @the-simsis/api run deploy',
    'pnpm -F @the-simsis/game-server deploy',
  ]) {
    assert.equal(
      (
        await headless.handlers.get('tool_call')(
          { toolName: 'bash', input: { command } },
          headless.ctx,
        )
      ).block,
      true,
    );
    assert.equal(
      await allowed.handlers.get('tool_call')(
        { toolName: 'bash', input: { command } },
        allowed.ctx,
      ),
      undefined,
    );
  }
  assert.equal(
    (
      await headless.handlers.get('tool_call')(
        { toolName: 'edit', input: { path: '.env' } },
        headless.ctx,
      )
    ).block,
    true,
  );
});

test('requests at most one verification reminder when the worktree changes', async () => {
  const { handlers, ctx } = harness({ statuses: ['## fix\n', '## fix\n M src/x.ts\n'] });
  await handlers.get('before_agent_start')({}, ctx);
  const first = await handlers.get('agent_before_settle')({ entries: [] }, ctx);
  assert.equal(first.continue, true);
  assert.match(first.entries[0].content, /verification/i);
  assert.equal(await handlers.get('agent_before_settle')({ entries: [] }, ctx), undefined);
});

test('does not request a reminder when nothing changed', async () => {
  const { handlers, ctx } = harness();
  await handlers.get('before_agent_start')({}, ctx);
  assert.equal(await handlers.get('agent_before_settle')({ entries: [] }, ctx), undefined);
});

test('reminds after a shell operation in an already dirty worktree', async () => {
  const dirty = '## fix\n M src/x.ts\n';
  const { handlers, ctx } = harness({ statuses: [dirty, dirty] });
  await handlers.get('before_agent_start')({}, ctx);
  handlers.get('tool_execution_end')({ toolName: 'bash', isError: true });
  assert.equal((await handlers.get('agent_before_settle')({ entries: [] }, ctx)).continue, true);
});

test('reminds after a direct edit even when Git status is unchanged', async () => {
  const { handlers, ctx } = harness();
  await handlers.get('before_agent_start')({}, ctx);
  handlers.get('tool_execution_end')({ toolName: 'edit', isError: false });
  assert.equal((await handlers.get('agent_before_settle')({ entries: [] }, ctx)).continue, true);
});

test('adds bounded git context after compaction without replacing the default summary', async () => {
  const { handlers, ctx, messages } = harness({ statuses: ['## fix\n M src/x.ts\n'] });
  assert.equal(await handlers.get('session_compact')({}, ctx), undefined);
  assert.equal(messages.length, 1);
  assert.match(messages[0][0].content, /## fix/);
  assert.match(messages[0][0].content, /summary/i);
  assert.match(messages[0][0].content, /1 changed paths/);
  assert.equal(messages[0][1].triggerTurn, false);
});

test('asks before shell commands that lose work, write to main, deploy or read secrets', () => {
  for (const command of [
    'git push origin main',
    'git push origin HEAD:main',
    'git push origin HEAD:refs/heads/main',
    'git push --force origin feature/x',
    'git push -f',
    'git push origin +feature/x',
    'git -C . push origin main',
    'git -C "/a b" reset --hard',
    'cd x && git reset --hard HEAD~1',
    'bash -lc "git reset --hard"',
    "bash <<'EOF'\ngit reset --hard\nEOF",
    'git clean -fd',
    'git checkout -- .',
    'git restore .',
    'git restore --staged --worktree .',
    'rm -rf /',
    'rm -rf ~',
    'rm -rf "$HOME"',
    'rm -rf ./',
    'rm -rf *',
    'rm -r -f .git',
    'rm -rf ./apps/',
    'rm --recursive --force docs',
    'npx wrangler deploy',
    'npx pnpm deploy:api',
    'npx wrangler pages deploy dist --branch main',
    'wrangler rollback abc --name the-simsis-api',
    'wrangler versions deploy abc@100%',
    'wrangler secret put KEY',
    'gh release create v0.1.0 --generate-notes',
    'gh release edit v0.1.0 --draft=false',
    'gh workflow run rollback.yml --ref v0.1.0',
    'gh api -X POST repos/a/b/releases',
    'gh api repos/a/b/releases -f tag_name=v1.0.0',
    'gh run rerun 123 --failed',
    'npx pnpm release:bootstrap cloudflare --apply',
    'node scripts/release/production.mjs deploy-web',
    'node scripts/release/bootstrap.mjs checks --apply',
    'CI=1 npx --yes wrangler deploy',
    'podman compose down -v',
    'podman compose -f compose.yaml down --volumes',
    'supabase db reset',
    'supabase db push',
    'supabase stop --no-backup',
    'cat .env',
    'cat apps/game-server/.dev.vars',
    'echo $(cat .env)',
    'echo A=1 > .env.local',
    "sed -i 's/a/b/' .env.local",
    'rg KEY apps/game-server/.dev.vars',
    'rm .env.local',
    'cat x | tee .env.local',
    'echo "$(cat .env)"',
    'timeout 60 git reset --hard',
    'timeout -k 5 60s npx wrangler deploy',
    'echo apps | xargs rm -rf apps',
    'if true; then git reset --hard; fi',
    'for x in 1; do git clean -fd; done',
    '{ git reset --hard; }',
    '! git reset --hard',
    'git stash clear',
    'gh pr merge 77 --squash',
    'gh api -X PUT repos/a/b/pulls/1/merge',
    'curl -X PUT https://api.github.com/repos/a/b/pulls/1/merge',
    'cp .env.example .env',
  ]) {
    assert.ok(shellRisk(command, 'fix'), command);
  }
});

test('does not ask before ordinary shell commands', () => {
  for (const command of [
    'git push',
    'git push -u origin feature/main-menu',
    'git push --force-with-lease origin feature/x',
    'git push --dry-run origin main',
    'git restore --staged .',
    'gh pr view 77',
    'timeout 60 git status',
    "echo 'git reset --hard'",
    'git commit -m "docs: \\`git reset --hard\\` asks"',
    'git checkout main',
    'git branch -D merged',
    'git commit -m "docs: rm -rf / and git reset --hard; .env.local"',
    'rm -rf apps/web/dist /tmp/probe',
    'rm notes.md',
    'podman compose down',
    'podman compose --profile test run --rm smoke',
    'supabase db push --dry-run',
    'pnpm --filter @the-simsis/api deploy --dry-run',
    'wrangler pages dev dist',
    'gh release list',
    'pnpm release:bootstrap cloudflare',
    'gh run view 123',
    'gh release view v0.1.0',
    'gh api repos/a/b/releases',
    'gh workflow view release.yml',
    'node scripts/release/bootstrap.mjs status',
    'node scripts/release/bundle.mjs --out /tmp/b --validation',
    'cat .env.example',
    'ls -la .env.local',
    'KEY=$(grep -h "VITE_KEY" .env.local | cut -d= -f2)',
    "rg '.env.local' docs",
    "cat > notes.md <<'EOF'\ngit reset --hard\ncat .env.local\nEOF\necho done",
    "# don't deploy\ngit status",
  ]) {
    assert.equal(shellRisk(command, 'fix'), null, command);
  }
});

test('a push without a branch depends on the current one', async () => {
  const push = { toolName: 'bash', input: { command: 'git push' } };
  const onMain = harness({ branch: 'main' });
  assert.equal((await onMain.handlers.get('tool_call')(push, onMain.ctx)).block, true);
  const onFeature = harness();
  assert.equal(await onFeature.handlers.get('tool_call')(push, onFeature.ctx), undefined);
});

test('asks before merging or writing to main through the GitHub MCP', () => {
  assert.ok(githubRisk('github_merge_pull_request', { pull_number: 1 }));
  assert.ok(githubRisk('github_push_files', { branch: 'main' }));
  assert.ok(githubRisk('github_create_or_update_file', { branch: 'refs/heads/main' }));
  assert.ok(githubRisk('mcp', { tool: 'github_merge_pull_request' }));
  assert.ok(githubRisk('mcp', { tool: 'github_push_files', args: '{"branch":"main"}' }));
  assert.equal(githubRisk('github_push_files', { branch: 'feature/x' }), null);
  assert.equal(
    githubRisk('mcp', { tool: 'github_push_files', args: { branch: 'feature/x' } }),
    null,
  );
  assert.equal(githubRisk('github_create_pull_request', { base: 'main' }), null);
  assert.equal(githubRisk('mcp', { search: 'merge' }), null);
});

test('asks before reading a file with secrets', async () => {
  const { handlers, ctx } = harness();
  const read = (path) => handlers.get('tool_call')({ toolName: 'read', input: { path } }, ctx);
  assert.equal((await read('apps/game-server/.dev.vars')).block, true);
  assert.equal(await read('.env.example'), undefined);
  assert.equal(await read('.env.local'), undefined);
});

test('routes changed files to the skills they call for', () => {
  const none = new Set();
  const general = ['safe-code-change', 'maintainable-code'];
  assert.deepEqual(missingSkills(['docs/README.md', 'AGENTS.md'], none), []);
  assert.deepEqual(missingSkills(['apps/api/src/index.ts'], none), general);
  assert.deepEqual(missingSkills(['apps/web/src/game/scene/Mall.tsx'], none), [
    ...general,
    'threejs-rendering',
    'browser-fps-benchmarks',
  ]);
  assert.deepEqual(missingSkills(['apps/web/src/game/scene/armRig.test.ts'], none), general);
  assert.deepEqual(missingSkills(['apps/web/src/styles/hud.css'], none), ['frontend-design']);
  assert.deepEqual(missingSkills(['supabase/migrations/1.sql'], new Set(general)), [
    'supabase-postgres',
  ]);
  assert.deepEqual(skillsIn('cat .agents/skills/animate/SKILL.md'), ['animate']);
  assert.deepEqual(skillsIn('<skill name="feature-plan" location="x">'), ['feature-plan']);
});

test('AGENTS.md names every skill that the hook asks for', async () => {
  const instructions = await readFile(new URL('../AGENTS.md', import.meta.url), 'utf8');
  for (const { skill } of ROUTES) assert.ok(instructions.includes(`\`${skill}\``), skill);
});

test('the reminder names each unread skill once in a session', async () => {
  const { handlers, ctx } = harness({ changed: ['supabase/migrations/1.sql'] });
  const run = async (prompt) => {
    await handlers.get('before_agent_start')({ messageType: 'user', prompt }, ctx);
    handlers.get('tool_execution_end')({ toolName: 'edit', isError: false });
    return (await handlers.get('agent_before_settle')({ entries: [] }, ctx)).entries[0].content;
  };
  await handlers.get('tool_call')(
    { toolName: 'read', input: { path: '/repo/.agents/skills/safe-code-change/SKILL.md' } },
    ctx,
  );
  const first = await run('<skill name="maintainable-code" location="x">');
  assert.match(first, /not read in this session: supabase-postgres\./);
  assert.doesNotMatch(await run('again'), /not read in this session/);
});
