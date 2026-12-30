import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import registerGuardrails from './guardrails.ts';
import registerReleaseTool from './releaseTool.ts';
import registerSecurityGate from './securityGate.ts';

const checks = {
  docs: ['docs:check'],
  assets: ['exec', 'node', 'scripts/verify-assets.mjs'],
  security: ['security:scan'],
  full: ['check'],
} as const;

export default function workflow(pi: ExtensionAPI) {
  registerGuardrails(pi);
  registerSecurityGate(pi);
  registerReleaseTool(pi);

  async function gitSummary(cwd: string): Promise<string> {
    const result = await pi.exec('git', ['--no-optional-locks', 'status', '--porcelain=v1', '-b'], {
      cwd,
      timeout: 5000,
      maxBuffer: 1024 * 1024,
    });
    if (result.code !== 0) return 'Git status unavailable';
    const [branch = '## Unknown branch', ...changes] = result.stdout.trimEnd().split('\n');
    return `${branch.slice(3)} · ${changes.length ? `${changes.length} changed paths` : 'clean'}`;
  }

  pi.on('session_start', async (_event, ctx) => {
    if (ctx.hasUI) ctx.ui.setStatus('simsis', await gitSummary(ctx.cwd));
  });

  pi.registerCommand('simsis-status', {
    description: 'Report the current The Simsis branch and working tree',
    handler: async (_args, ctx) => {
      ctx.ui.notify(await gitSummary(ctx.cwd), 'info');
    },
  });

  pi.registerTool({
    name: 'simsis_check',
    label: 'The Simsis check',
    description:
      'Run one existing local repository check: docs, assets, security (vulnerabilities in dependencies and code) or the full quality gate.',
    parameters: Type.Object({
      check: Type.Union([
        Type.Literal('docs'),
        Type.Literal('assets'),
        Type.Literal('security'),
        Type.Literal('full'),
      ]),
    }),
    async execute(_id, { check }, signal, _update, ctx) {
      if (!Object.hasOwn(checks, check)) throw new Error('Unknown The Simsis check.');
      const root = await pi.exec('git', ['rev-parse', '--show-toplevel'], {
        cwd: ctx.cwd,
        signal,
        timeout: 5000,
      });
      if (root.code !== 0) throw new Error('Run the check inside the The Simsis checkout.');
      const args = [...checks[check]];
      const result = await pi.exec('pnpm', args, {
        cwd: root.stdout.trim(),
        signal,
        timeout: 600_000,
        maxBuffer: 2 * 1024 * 1024,
      });
      const output = [result.stdout, result.stderr].filter(Boolean).join('\n').trimEnd();
      const summary =
        `pnpm ${args.join(' ')} exited with code ${result.code}` +
        (result.truncated ? ' (output limit exceeded)' : result.killed ? ' (interrupted)' : '');
      const tail = output.length > 8000 ? `[Output tail]\n${output.slice(-8000)}` : output;
      if (result.code !== 0) throw new Error(`${summary}\n${tail}`);
      return { content: [{ type: 'text', text: `${summary}\n${tail}` }], details: { check } };
    },
  });
}
