import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const settings = JSON.parse(
  await readFile(new URL('../.pi/settings.json', import.meta.url), 'utf8'),
);

test('inspection profiles have explicit non-mutating tool allowlists', () => {
  const overrides = settings.subagents.agentOverrides;
  assert.deepEqual(overrides.scout.tools, ['read', 'grep', 'find', 'ls', 'contact_supervisor']);
  assert.equal(overrides.scout.output, false);
  assert.deepEqual(overrides.reviewer.tools, [
    'read',
    'grep',
    'find',
    'ls',
    'watchdog_diff',
    'contact_supervisor',
  ]);
  assert.equal(overrides.worker, undefined);
});

test('project settings do not pin subagent models or providers', () => {
  assert.equal(settings.subagents.defaultModel, undefined);
  assert.equal(settings.subagents.defaultProvider, undefined);
  assert.equal(settings.subagents.agentOverridesByProvider, undefined);
  for (const override of Object.values(settings.subagents.agentOverrides)) {
    assert.equal(override.model, undefined);
    assert.equal(override.defaultProvider, undefined);
  }
});
