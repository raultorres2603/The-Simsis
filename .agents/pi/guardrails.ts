import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { githubRisk, holdsOnlyPublicValues, isProtectedFile, shellRisk } from './commandRisk.ts';
import { missingSkills, skillsIn } from './skillRouting.ts';

const VERIFICATION_REMINDER =
  'Before finishing, review the actual diff and report verification results and any checks not run. Do not claim a check passed without evidence.';

const skillReminder = (skills: string[]): string =>
  ` These files call for skills that were not read in this session: ${skills.join(', ')}. Read them and check the diff against them, or say why one does not apply.`;

const isGitPush = (command: string): boolean => /\bgit\b[^\n]*\bpush\b/.test(command);

export default function registerGuardrails(pi: ExtensionAPI): void {
  let baseline = '';
  let reminded = false;
  let directEdit = false;
  let shellRan = false;
  /** Skills read in this session, or already asked for once. */
  const knownSkills = new Set<string>();

  const git = async (cwd: string, args: string[]): Promise<string | null> => {
    try {
      const result = await pi.exec('git', ['--no-optional-locks', ...args], {
        cwd,
        timeout: 5000,
        maxBuffer: 256 * 1024,
      });
      return result.code === 0 && !result.truncated ? result.stdout : null;
    } catch {
      return null;
    }
  };

  const status = (cwd: string) => git(cwd, ['status', '--porcelain=v1', '-b']);

  /** Files of the branch and of the working tree that differ from the remote default branch. */
  const changedPaths = async (cwd: string): Promise<string[]> => {
    const lists = await Promise.all([
      git(cwd, ['diff', '--name-only', '-z', '--merge-base', 'origin/main']),
      git(cwd, ['ls-files', '--others', '--exclude-standard', '-z']),
    ]);
    return lists.flatMap((list) => list?.split('\0') ?? []).filter(Boolean);
  };

  const riskOf = async (
    toolName: string,
    input: Record<string, unknown>,
    cwd: string,
  ): Promise<string | null> => {
    const { path, command } = input;
    if (['read', 'write', 'edit'].includes(toolName)) {
      if (typeof path !== 'string' || !isProtectedFile(path)) return null;
      const isHarmlessRead = toolName === 'read' && holdsOnlyPublicValues(path);
      return isHarmlessRead ? null : 'Access to a file that may hold secrets';
    }
    if (toolName !== 'bash') return githubRisk(toolName, input);
    if (typeof command !== 'string') return null;
    const branch = isGitPush(command) ? await git(cwd, ['branch', '--show-current']) : null;
    return shellRisk(command, branch?.trim());
  };

  pi.on('tool_call', async (event, ctx) => {
    const input = event.input as Record<string, unknown>;
    const reason = await riskOf(event.toolName, input, ctx.cwd);
    if (reason && (!ctx.hasUI || !(await ctx.ui.confirm('Operation requires approval', reason)))) {
      return { block: true, reason: `${reason} was not approved.` };
    }
    const source = event.toolName === 'read' ? input.path : input.command;
    if (typeof source === 'string') skillsIn(source).forEach((name) => knownSkills.add(name));
  });

  pi.on('before_agent_start', async (event, ctx) => {
    skillsIn(event.messageType === 'user' ? event.prompt : '').forEach((name) =>
      knownSkills.add(name),
    );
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
    const missing = missingSkills(await changedPaths(ctx.cwd), knownSkills);
    missing.forEach((name) => knownSkills.add(name));
    return {
      entries: [
        ...event.entries,
        {
          type: 'custom_message',
          customType: 'simsis-verification-reminder',
          display: false,
          content: VERIFICATION_REMINDER + (missing.length ? skillReminder(missing) : ''),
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
