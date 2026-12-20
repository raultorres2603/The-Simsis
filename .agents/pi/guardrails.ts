import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { basename } from 'node:path';

const protectedFile = (path: string): boolean => {
  const name = basename(path.replaceAll('\\', '/')).toLowerCase();
  return (
    ((name === '.env' || name.startsWith('.env.')) &&
      !name.endsWith('.example') &&
      !name.endsWith('.sample')) ||
    name === '.dev.vars' ||
    name.startsWith('.dev.vars.') ||
    name === 'auth.json' ||
    name === 'credentials.json'
  );
};

function riskyCommand(command: string): boolean {
  return command.split(/[;&|\n]+/).some((part) => {
    const dryRun = /(?:^|\s)--dry-run(?:\s|$)/i.test(part);
    if (/\bwrangler\s+deploy\b/i.test(part)) return !dryRun;
    if (/\bpnpm\s+(?:--filter|-F)\s+\S+\s+(?:run\s+)?deploy\b/i.test(part)) return !dryRun;
    if (/\bpnpm\s+(?:run\s+)?deploy(?::[\w-]+)?\b/i.test(part)) return !dryRun;
    if (/\bnpm\s+run\s+deploy(?::[\w-]+)?\b/i.test(part))
      return !/\s--\s+--dry-run(?:\s|$)/i.test(part);
    if (/\bsupabase\s+(?:db\s+push|functions\s+deploy)\b/i.test(part)) return !dryRun;
    if (/\bgit\s+push\s+.*\b(?:main|master)\b/i.test(part)) return !dryRun;
    if (/\bgit\s+reset\s+--hard\b/i.test(part)) return true;
    if (/\bgit\s+clean\s+-[^\s]*f/i.test(part)) {
      return !dryRun && !/\s-[a-z]*n[a-z]*(?:\s|$)/i.test(part);
    }
    return /\brm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)\s+(?:\/\s*$|\.\s*$|\.git(?:\/|\s|$))/i.test(
      part,
    );
  });
}

export default function registerGuardrails(pi: ExtensionAPI): void {
  let baseline = '';
  let reminded = false;
  let directEdit = false;
  let shellRan = false;

  const status = async (cwd: string): Promise<string | null> => {
    try {
      const result = await pi.exec(
        'git',
        ['--no-optional-locks', 'status', '--porcelain=v1', '-b'],
        {
          cwd,
          timeout: 5000,
          maxBuffer: 64 * 1024,
        },
      );
      return result.code === 0 && !result.truncated ? result.stdout : null;
    } catch {
      return null;
    }
  };

  pi.on('tool_call', async (event, ctx) => {
    const path = event.input.path;
    const command = event.input.command;
    const sensitive =
      (event.toolName === 'write' || event.toolName === 'edit') &&
      typeof path === 'string' &&
      protectedFile(path);
    const dangerous =
      event.toolName === 'bash' && typeof command === 'string' && riskyCommand(command);
    if (!sensitive && !dangerous) return;
    const reason = sensitive
      ? 'Write to a potentially sensitive file'
      : 'Potentially destructive or deployment command';
    if (!ctx.hasUI || !(await ctx.ui.confirm('Operation requires approval', reason))) {
      return { block: true, reason: `${reason} was not approved.` };
    }
  });

  pi.on('before_agent_start', async (_event, ctx) => {
    baseline = (await status(ctx.cwd)) ?? '';
    reminded = false;
    directEdit = false;
    shellRan = false;
  });

  pi.on('tool_execution_end', (event) => {
    if (!event.isError && (event.toolName === 'write' || event.toolName === 'edit'))
      directEdit = true;
    if (event.toolName === 'bash') shellRan = true;
  });

  pi.on('agent_before_settle', async (event, ctx) => {
    if (reminded) return;
    const current = await status(ctx.cwd);
    const dirty = Boolean(current?.split('\n').slice(1).some(Boolean));
    if (!directEdit && (!current || !baseline || (current === baseline && !(dirty && shellRan))))
      return;
    reminded = true;
    return {
      entries: [
        ...event.entries,
        {
          type: 'custom_message',
          customType: 'simsis-verification-reminder',
          display: false,
          content:
            'Before finishing, review the actual diff and report verification results and any checks not run. Do not claim a check passed without evidence.',
        },
      ],
      continue: true,
    };
  });

  pi.on('session_compact', async (_event, ctx) => {
    const current = await status(ctx.cwd);
    const lines = current?.trimEnd().split('\n');
    const branch = lines?.[0]?.slice(0, 200) ?? 'Git status unavailable';
    const count = lines ? lines.slice(1).filter(Boolean).length : null;
    const changes = count === null ? 'change count unavailable' : `${count} changed paths`;
    pi.sendMessage(
      {
        customType: 'simsis-compaction-context',
        display: false,
        content: `Git status at compaction: ${branch}; ${changes}. Use the built-in summary for the user's goals, decisions, changed files, pending work and verification; do not infer missing results.`,
      },
      { triggerTurn: false },
    );
  });
}
