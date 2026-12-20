import test from 'node:test';
import assert from 'node:assert/strict';
import registerHooks from '../.agents/pi/guardrails.ts';

function harness({ ui = true, confirmed = false, statuses = ['## fix\n', '## fix\n'] } = {}) {
  const handlers = new Map();
  const messages = [];
  let calls = 0;
  const pi = {
    on(name, fn) {
      handlers.set(name, fn);
    },
    async exec() {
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
