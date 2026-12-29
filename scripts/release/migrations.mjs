import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { MIGRATIONS_DIR, REPO_ROOT } from './paths.mjs';

const APPROVALS_FILE = join(REPO_ROOT, 'supabase', 'destructive-migrations.json');

/** Changes that lose data or that the previous version of the game would not understand. */
const DESTRUCTIVE = [
  ['drops a table', /\bdrop\s+table\b/i],
  ['drops a column', /\bdrop\s+column\b/i],
  ['drops a schema', /\bdrop\s+schema\b/i],
  ['drops a type', /\bdrop\s+type\b/i],
  ['drops a function', /\bdrop\s+function\b/i],
  ['drops a view', /\bdrop\s+(?:materialized\s+)?view\b/i],
  ['renames something', /\brename\s+(?:to|column|constraint)\b/i],
  ['changes the type of a column', /\balter\s+column\s+\w+\s+(?:set\s+data\s+)?type\b/i],
  ['truncates a table', /(?:^|;)\s*truncate\b/i],
  ['deletes rows', /\bdelete\s+from\b/i],
];

/** Bodies of functions run later, on purpose. A `do` block runs now, so it stays. */
function statementsThatRunNow(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/(\bdo\s+)?\$(\w*)\$[\s\S]*?\$\2\$/gi, (block, isDo) => (isDo ? block : ' '))
    .replace(/'(?:[^']|'')*'/g, "''");
}

export function destructiveChanges(sql) {
  const statements = statementsThatRunNow(sql);
  return DESTRUCTIVE.filter(([, pattern]) => pattern.test(statements)).map(([what]) => what);
}

export function readMigrations(directory = MIGRATIONS_DIR) {
  return readdirSync(directory)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => {
      const [, version, name] = /^(\d{14})_(\w+)\.sql$/.exec(file) ?? [];
      if (!version) throw new Error(`${file}: the name must be <14 digits>_<name>.sql`);
      const sql = readFileSync(join(directory, file), 'utf8');
      const sha256 = createHash('sha256').update(sql).digest('hex');
      return { version, name, sha256, destructive: destructiveChanges(sql) };
    });
}

/** Destructive migrations need a line, with its reason, that the owner approves in a review. */
export function approvalProblems(migrations, approvals) {
  const missing = migrations
    .filter(({ version, destructive }) => destructive.length > 0 && !approvals[version]?.trim())
    .map(({ version, name, destructive }) => `${version}_${name} ${destructive.join(', ')}`);
  const versions = new Set(migrations.map(({ version }) => version));
  const stale = Object.keys(approvals)
    .filter((version) => !versions.has(version))
    .map((version) => `${version} is approved but does not exist`);
  return [...missing, ...stale];
}

/**
 * What is left to apply. A history that the repository does not explain stops the release: nobody
 * knows then what the database holds.
 */
export function planMigrations(local, appliedVersions) {
  const known = new Set(local.map(({ version }) => version));
  const applied = new Set(appliedVersions);
  const unknown = appliedVersions.filter((version) => !known.has(version));
  if (unknown.length > 0) {
    throw new Error(
      `Drift: the database has migrations that are not in Git: ${unknown.join(', ')}`,
    );
  }
  const pending = local.filter(({ version }) => !applied.has(version));
  const newest = [...applied].sort().at(-1) ?? '';
  const late = pending.filter(({ version }) => version < newest).map(({ version }) => version);
  if (late.length > 0) {
    throw new Error(`Out of order: older than what is applied (${newest}): ${late.join(', ')}`);
  }
  return pending;
}

function main() {
  const migrations = readMigrations();
  const problems = approvalProblems(migrations, JSON.parse(readFileSync(APPROVALS_FILE, 'utf8')));
  if (problems.length > 0) {
    console.error('Approve them in supabase/destructive-migrations.json, with a reason:');
    problems.forEach((problem) => console.error(`- ${problem}`));
    process.exitCode = 1;
    return;
  }
  const count = migrations.filter(({ destructive }) => destructive.length > 0).length;
  console.log(`${migrations.length} migrations, ${count} destructive, all of them approved`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
