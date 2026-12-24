import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const skill = (name) => read(`.agents/skills/${name}/SKILL.md`);

test('existing shared and repository skill entry points remain available', async () => {
  const shared = await readdir(new URL('../.agents/skills/', import.meta.url), {
    withFileTypes: true,
  });
  const repo = await readdir(new URL('../.agents/repo-skills/', import.meta.url), {
    withFileTypes: true,
  });
  const names = new Set(
    [...shared, ...repo].filter((entry) => entry.isDirectory()).map((entry) => entry.name),
  );
  for (const name of [
    'animate',
    'brainstorming',
    'design-taste-frontend',
    'emil-design-eng',
    'feature-plan',
    'find-skills',
    'frontend-design',
    'no-orphan-processes',
    'openai-docs',
    'pr-branch-cleanup',
    'project-docs-bootstrap',
    'regression-guard',
    'review-checklist',
    'safe-code-change',
    'security-best-practices',
    'supabase-postgres',
    'systematic-debugging',
    'threejs-rendering',
    'ui-ux-pro-max',
    'vercel-react-best-practices',
    'webapp-testing',
    'worktree-cleanup',
    'browser-fps-benchmarks',
    'local-supabase-dev-stack',
    'maintainable-code',
    'pi-agent-profile-routing',
  ]) {
    assert.ok(names.has(name), `missing skill ${name}`);
  }
  for (const [entries, root] of [
    [shared, '.agents/skills'],
    [repo, '.agents/repo-skills'],
  ]) {
    for (const entry of entries.filter((item) => item.isDirectory())) {
      const body = await read(`${root}/${entry.name}/SKILL.md`);
      assert.match(body, new RegExp(`^name: ["']?${entry.name}["']?$`, 'm'));
    }
  }
});

test('website guidance excludes the game and defers to Playwright MCP', async () => {
  const website = await skill('design-taste-frontend');
  assert.match(website, /not the\s+in-game HUD, menus or 3D scenes/);
  assert.match(website, /Use the installed Playwright MCP for browser automation/);
  assert.match(website, /optional supplemental checks/);
  assert.doesNotMatch(website.split('---')[1], /^hooks:/m);
  assert.doesNotMatch(website, /never in\s+the background, a windowed browser or a browser tool/);
  const routes = await read('docs/technical/agents-workflow.md');
  for (const name of ['frontend-design', 'ui-ux-pro-max', 'animate', 'emil-design-eng']) {
    assert.ok(routes.includes(`\`${name}\``), `missing route for ${name}`);
  }
});

test('skills outside the work of the game are only loaded by hand', async () => {
  const instructions = await read('AGENTS.md');
  for (const name of ['design-taste-frontend', 'find-skills', 'openai-docs']) {
    assert.match((await skill(name)).split('---')[1], /^disable-model-invocation: true$/m);
    assert.ok(instructions.includes(`\`${name}\``), `AGENTS.md does not explain ${name}`);
  }
});

test('animation references available review guidance', async () => {
  const animation = await skill('animate');
  assert.match(animation, /emil-design-eng/);
  assert.match(animation, /review-checklist/);
  assert.doesNotMatch(
    animation,
    /review-animations|improve-animations|find-animation-opportunities|animate-expo/,
  );
});

test('regression and planning guidance preserves the final gate and authorization', async () => {
  const regression = await skill('regression-guard');
  assert.match(regression, /risk-proportionate baseline/);
  assert.match(regression, /final full quality gate remains mandatory/);
  assert.match(regression, /available and authorized/);
  for (const name of ['feature-plan', 'safe-code-change']) {
    assert.match(await skill(name), /authorized/);
  }
});

test('Three.js guides disclose their revision and shared asset policy is explicit', async () => {
  const three = await skill('threejs-rendering');
  assert.match(three, /guides target three\.js r186/);
  assert.match(three, /compatibility with r187 is not established/);
  const web = JSON.parse(await read('apps/web/package.json'));
  assert.equal(web.dependencies.three, '^0.187.0');
  const instructions = await read('AGENTS.md');
  assert.match(instructions, /existing generic skills in `\.agents\/skills\/` are shared/);
  assert.match(instructions, /New generic skills belong in the agent's global setup/);
});

test('writing and reviewing code point to the maintainability skill', async () => {
  const skillPath = '.agents/repo-skills/maintainable-code';
  for (const text of [
    await read('AGENTS.md'),
    await skill('safe-code-change'),
    await skill('review-checklist'),
  ]) {
    assert.ok(text.includes(skillPath));
  }
});
