import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { basename } from 'node:path';
import { commandsIn, throughGateway, type ToolInput } from './commandRisk.ts';

/**
 * No pull request is opened without a clean vulnerability scan. The hook runs the scan itself, so it
 * does not depend on an agent that remembers it or says that it passed.
 */

const SCAN_TIMEOUT_MS = 20 * 60_000;
const REPORT_TAIL = 6000;

const PULLS_ENDPOINT = /repos\/[^/]+\/[^/]+\/pulls$/;
const SENDS_DATA = /^(?:-X=?POST|POST|-[fFd].*|--(?:field|raw-field|input|data|json)\b.*)$/;

function isPullRequestCommand([path = '', ...args]: string[]): boolean {
  const program = basename(path);
  if (program === 'gh' && /\bpr (?:create|new)\b/.test(args.join(' '))) return true;
  const callsApi = program === 'gh' || program === 'curl';
  return (
    callsApi &&
    args.some((arg) => PULLS_ENDPOINT.test(arg)) &&
    args.some((arg) => SENDS_DATA.test(arg))
  );
}

export function opensPullRequest(toolName: string, toolInput: ToolInput): boolean {
  if (toolName === 'bash') {
    const { command } = toolInput;
    return typeof command === 'string' && commandsIn(command).some(isPullRequestCommand);
  }
  return /create_pull_request$/.test(throughGateway(toolName, toolInput).tool);
}

/** The scan reads the working tree, so this must be what the pull request carries. */
function treeProblem(head: unknown, branch: string, changes: string): string | null {
  if (changes.trim()) return 'Commit the changes first: the scan must read what goes in the PR.';
  if (typeof head !== 'string') return null;
  const wanted = head.split(':').at(-1);
  return wanted === branch ? null : `Switch to ${wanted} first: the scan reads the current branch.`;
}

export default function registerSecurityGate(pi: ExtensionAPI): void {
  pi.on('tool_call', async (event, ctx) => {
    const input = event.input as ToolInput;
    if (!opensPullRequest(event.toolName, input)) return;
    const git = async (args: string[]) => {
      const result = await pi.exec('git', args, { cwd: ctx.cwd, timeout: 5000 });
      if (result.code !== 0) throw new Error(`git ${args.join(' ')} failed.`);
      return result.stdout;
    };
    const root = (await git(['rev-parse', '--show-toplevel'])).trim();
    const branch = (await git(['branch', '--show-current'])).trim();
    const changes = await git(['status', '--porcelain', '--untracked-files=no']);
    const { head } = throughGateway(event.toolName, input).input;
    const problem = treeProblem(head, branch, changes);
    if (problem) return { block: true, reason: problem };

    const scan = await pi.exec('node', ['scripts/security-scan.mjs'], {
      cwd: root,
      signal: ctx.signal,
      timeout: SCAN_TIMEOUT_MS,
      maxBuffer: 2 * 1024 * 1024,
    });
    if (scan.code === 0) return;
    const report = `${scan.stdout}\n${scan.stderr}`.trim().slice(-REPORT_TAIL);
    return {
      block: true,
      reason: `The vulnerability scan did not pass, so the pull request was not opened. Fix the cause and try again.\n${report}`,
    };
  });
}
