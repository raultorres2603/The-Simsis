import { basename } from 'node:path';

/**
 * Decides which operations need the approval of the user. It reads the text of a command, so it
 * catches mistakes of an agent, not somebody who hides a command: it is not a sandbox.
 */

const MAX_NESTING = 3;
const MERGE_RISK = 'Merge of a pull request, which the user does';
const DEFAULT_BRANCHES = new Set(['main', 'master']);
const SOURCE_FOLDERS = new Set(['apps', 'packages', 'supabase', 'docs', '.git', '.agents']);
/** Words that come before the command that really runs. */
const WRAPPERS = new Set(
  'npx sudo env exec command time nohup timeout nice setsid xargs eval if then else elif while until do { !'.split(
    ' ',
  ),
);
const SHELLS = new Set(['bash', 'sh', 'zsh']);
/** They name a file without showing or changing what is in it. */
const NAME_ONLY_COMMANDS = new Set(['ls', 'test', '[', 'stat', 'git', 'echo', 'printf']);

type Command = string[];

export function isProtectedFile(path: string): boolean {
  const name = basename(path.replaceAll('\\', '/')).toLowerCase();
  const isExample = name.endsWith('.example') || name.endsWith('.sample');
  return (
    (/^\.env(\.|$)/.test(name) && !isExample) ||
    /^\.dev\.vars(\.|$)/.test(name) ||
    name === 'auth.json' ||
    name === 'credentials.json'
  );
}

/** `pnpm supabase:env` writes only browser values there, so reading it reveals no secret. */
export const holdsOnlyPublicValues = (path: string): boolean => basename(path) === '.env.local';

/** Comments are not run. Text given to a command as a document is data, unless it is a shell. */
function withoutDocuments(script: string): string {
  const document = /^(.*?)<<-?\s*(['"]?)([\w-]+)\2(.*)\n([\s\S]*?)^\s*\3\s*$/gm;
  const code = script.replace(document, (_all, before, _quote, _tag, after, body) =>
    /(?:^|[\s;|&])(?:ba|z)?sh\b/.test(`${before} ${after}`)
      ? `${before}${after}\n${body}`
      : `${before}${after}`,
  );
  return code.replace(/^\s*#.*$/gm, '');
}

/** `$(...)` and backticks run inside double quotes, but not inside single ones. */
function substitutionsIn(word: string): string[] {
  if (!word.includes('"')) return [];
  const runs = word.replace(/^'[^']*'$/, '').matchAll(/(?<!\\)(?:\$\(([^()]*)\)|`([^`]*)`)/g);
  return [...runs].map((match) => match[1] ?? match[2] ?? '');
}

/** Splits a script into commands and words. Separators inside quotes do not split. */
function splitCommands(script: string): Command[] {
  const commands: Command[] = [[]];
  const nested: Command[] = [];
  const words =
    /((?:\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"|[^\s;&|<>()`'"\\])+)|([;&|()`\n]+)|['"\\<>]/g;
  for (const [, word, separator] of withoutDocuments(script).matchAll(words)) {
    if (separator) commands.push([]);
    else if (word) {
      commands.at(-1)?.push(word.replace(/\\\n/g, '').replace(/\\(.)|['"]/g, '$1'));
      nested.push(...substitutionsIn(word).flatMap(splitCommands));
    }
  }
  return [...commands, ...nested].filter((command) => command.length > 0);
}

function withoutWrappers(command: Command): Command {
  let start = 0;
  while (start < command.length) {
    const word = command[start] ?? '';
    const isAssignment = /^\w+=/.test(word);
    const isWrapperOption = start > 0 && /^(?:-.*|[\d.]+[smhd]?)$/.test(word);
    if (!isAssignment && !isWrapperOption && !WRAPPERS.has(word)) break;
    start += 1;
  }
  return command.slice(start);
}

/** Every command that a script runs, without what wraps it and also inside `bash -c`. */
export function commandsIn(script: string, depth = 0): Command[] {
  return splitCommands(script).flatMap((words) => {
    const command = withoutWrappers(words);
    const inline = command.findIndex((word) => /^-[a-z]*c$/.test(word));
    const inner = command[inline + 1];
    const isShell = SHELLS.has(basename(command[0] ?? ''));
    if (!isShell || inline < 0 || !inner || depth >= MAX_NESTING) return [command];
    return commandsIn(inner, depth + 1);
  });
}

const hasShortFlag = (args: string[], flag: string): boolean =>
  args.some((arg) => /^-[a-zA-Z]+/.exec(arg)?.[0].includes(flag));

const positionals = (args: string[]): string[] => args.filter((arg) => !arg.startsWith('-'));

function isRiskyPush(args: string[], currentBranch: string | undefined): boolean {
  if (args.includes('--dry-run') || hasShortFlag(args, 'n')) return false;
  if (args.includes('--force') || args.includes('--mirror') || args.includes('--all')) return true;
  if (hasShortFlag(args, 'f')) return true;
  const refs = positionals(args).slice(1);
  if (refs.length === 0) return DEFAULT_BRANCHES.has(currentBranch ?? '');
  return refs.some((ref) => {
    const target = (ref.split(':').at(-1) ?? '').replace(/^\+|^refs\/heads\//g, '');
    const branch = target === 'HEAD' ? (currentBranch ?? '') : target;
    return ref.startsWith('+') || DEFAULT_BRANCHES.has(branch);
  });
}

function isRiskyGit(args: string[], currentBranch: string | undefined): boolean {
  let start = 0;
  while (args[start]?.startsWith('-')) start += /^-[Cc]$/.test(args[start] ?? '') ? 2 : 1;
  const [action, ...rest] = args.slice(start);
  switch (action) {
    case 'push':
      return isRiskyPush(rest, currentBranch);
    case 'stash':
      return rest[0] === 'clear';
    case 'reset':
      return rest.includes('--hard');
    case 'clean':
      return (
        (hasShortFlag(rest, 'f') || rest.includes('--force')) &&
        !rest.includes('--dry-run') &&
        !hasShortFlag(rest, 'n')
      );
    case 'checkout':
      return rest.includes('.');
    case 'restore':
      return rest.includes('.') && (!rest.includes('--staged') || rest.includes('--worktree'));
    default:
      return false;
  }
}

function isRiskyRemoval(args: string[]): boolean {
  const recursive =
    hasShortFlag(args, 'r') || hasShortFlag(args, 'R') || args.includes('--recursive');
  if (!recursive) return false;
  return positionals(args).some((target) => {
    const path = target.replace(/^\.\/(?=.)/, '').replace(/(?<=.)\/+$/, '');
    const isWide = /^(?:\/|\/?\*|~|~\/\*|\$\{?HOME\}?|\.|\.\.|\.\/\*)$/.test(path);
    return isWide || SOURCE_FOLDERS.has(path) || path.startsWith('.git/');
  });
}

/** `gh api` sends a POST by itself when it gets a field. */
const SENDS_DATA = /^(?:(?:-X=?|--method=?)?POST|-[fF].*|--(?:field|raw-field|input)\b.*)$/;

/** Only a published GitHub Release deploys, and only the owner publishes one (TASK-092). */
function changesProduction(program: string, args: string[]): boolean {
  const text = positionals(args).join(' ');
  switch (program) {
    case 'wrangler':
      return /^(?:deploy|rollback|versions deploy|pages (?:deploy|deployment create)|secret (?:put|bulk))\b/.test(
        text,
      );
    case 'gh': {
      const changesRelease =
        /\brelease (?:create|edit|delete)\b/.test(text) || /\b(?:workflow run|run rerun)\b/.test(text);
      const callsApi = args.some((arg) => /\/(?:releases|dispatches)$/.test(arg));
      return changesRelease || (callsApi && args.some((arg) => SENDS_DATA.test(arg)));
    }
    case 'node':
      return (
        /release\/production\.mjs\b/.test(text) ||
        (/release\/bootstrap\.mjs\b/.test(text) && args.includes('--apply'))
      );
    default:
      return false;
  }
}

function isDeployment(program: string, args: string[]): boolean {
  if (args.includes('--dry-run')) return false;
  if (changesProduction(program, args)) return true;
  if (program !== 'pnpm' && program !== 'npm') return false;
  if (args.includes('release:bootstrap') && args.includes('--apply')) return true;
  return args.some((arg) => /^deploy(?::[\w-]+)?$/.test(arg));
}

function isDataLoss(program: string, args: string[]): boolean {
  if (program === 'supabase') {
    const action = args.slice(0, 2).join(' ');
    if (/^(?:db push|functions deploy)$/.test(action)) return !args.includes('--dry-run');
    return action === 'db reset' || (args[0] === 'stop' && args.includes('--no-backup'));
  }
  const isCompose =
    /^(?:podman|docker)-compose$/.test(program) ||
    (/^(?:podman|docker)$/.test(program) && args[0] === 'compose');
  if (!isCompose || !args.includes('down')) return false;
  const downOptions = args.slice(args.indexOf('down') + 1);
  return hasShortFlag(downOptions, 'v') || downOptions.includes('--volumes');
}

function changesFiles(program: string, args: string[]): boolean {
  if (program === 'sed' || program === 'perl') return hasShortFlag(args, 'i');
  return ['tee', 'rm', 'mv', 'truncate'].includes(program);
}

function touchesProtectedFile(program: string, args: string[]): boolean {
  if (NAME_ONLY_COMMANDS.has(program)) return false;
  // The first word of a search is what it looks for, not a file.
  const isSearch = /^(?:rg|[ef]?grep)$/.test(program);
  const files = (isSearch ? positionals(args).slice(1) : args).filter(isProtectedFile);
  if (changesFiles(program, args)) return files.length > 0;
  const isCopyTarget = program === 'cp' && isProtectedFile(args.at(-1) ?? '');
  return isCopyTarget || files.some((file) => !holdsOnlyPublicValues(file));
}

/** `echo A=1 > .env` does not name the file as an argument of a command that reads it. */
const writesProtectedFile = (script: string): boolean =>
  [...withoutDocuments(script).matchAll(/>\s*(['"]?)([^\s'";&|<>()]+)\1/g)].some((match) =>
    isProtectedFile(match[2] ?? ''),
  );

const mergesPullRequest = (program: string, args: string[]): boolean =>
  (program === 'gh' && /\bpr merge\b/.test(args.join(' '))) ||
  (/^(?:gh|curl)$/.test(program) && args.some((arg) => /\/pulls\/\d+\/merge$/.test(arg)));

function commandRisk(words: Command, branch: string | undefined): string | null {
  const [path = '', ...args] = words;
  const program = basename(path);
  if (touchesProtectedFile(program, args)) return 'Command on a file that may hold secrets';
  if (isDeployment(program, args)) return 'Deployment';
  if (mergesPullRequest(program, args)) return MERGE_RISK;
  if (program === 'git' && isRiskyGit(args, branch)) {
    return 'Git command that discards work or writes to a protected branch';
  }
  if (program === 'rm' && isRiskyRemoval(args)) return 'Removal of a whole folder of the project';
  if (isDataLoss(program, args)) return 'Command that changes or deletes a database';
  return null;
}

/** Why a shell command needs approval, or null when it does not. */
export function shellRisk(script: string, currentBranch?: string): string | null {
  if (writesProtectedFile(script)) return 'Command on a file that may hold secrets';
  for (const words of commandsIn(script)) {
    const risk = commandRisk(words, currentBranch);
    if (risk) return risk;
  }
  return null;
}

export type ToolInput = Record<string, unknown>;

/** The `mcp` gateway carries the real tool and its arguments inside its own. */
export function throughGateway(tool: string, input: ToolInput): { tool: string; input: ToolInput } {
  if (tool !== 'mcp' || typeof input.tool !== 'string') return { tool, input };
  if (typeof input.args !== 'string') {
    return { tool: input.tool, input: (input.args ?? {}) as ToolInput };
  }
  try {
    return { tool: input.tool, input: JSON.parse(input.args) as ToolInput };
  } catch {
    return { tool: input.tool, input: {} };
  }
}

/** Why a call to the GitHub MCP needs approval, or null when it does not. */
export function githubRisk(toolName: string, toolInput: ToolInput): string | null {
  const { tool, input } = throughGateway(toolName, toolInput);
  if (/merge_pull_request$/.test(tool)) return MERGE_RISK;
  if (!/(?:push_files|create_or_update_file)$/.test(tool)) return null;
  const branch = typeof input.branch === 'string' ? input.branch : 'main';
  return DEFAULT_BRANCHES.has(branch.replace(/^refs\/heads\//, ''))
    ? 'Direct write to the default branch'
    : null;
}
