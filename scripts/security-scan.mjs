#!/usr/bin/env node
/**
 * Looks for known vulnerabilities in the dependencies (OSV-Scanner, Google), for secrets in any file
 * (Gitleaks) and for insecure code (Semgrep Community Edition). Free, without an account. CI and the
 * Pi hook that guards the opening of a pull request run this same file. Needs Podman or Docker and
 * network access.
 *
 * Only package names and versions leave the computer, to the OSV database. The code does not.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCAN_TIMEOUT_MS = 8 * 60_000;
const OUTPUT_LIMIT_BYTES = 64 * 1024 * 1024;

const OSV_IMAGE =
  // v2.8.1
  'ghcr.io/google/osv-scanner@sha256:d643fe87a1690564aad3675d994a2b602b03ac8284f54ee832b2222d0c0c2612';
const GITLEAKS_IMAGE =
  // v8.30.1
  'ghcr.io/gitleaks/gitleaks@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f';
const SEMGREP_IMAGE =
  // 1.190.0
  'docker.io/semgrep/semgrep@sha256:7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402';

const RULESETS = ['p/default', 'p/typescript', 'p/react', 'p/github-actions', 'p/secrets'];

/** Documents, tests, shipped libraries and the skills of the agents do not run in the game. */
const NOT_SCANNED = [
  'docs',
  '*.md',
  '*.test.*',
  '.agents/skills',
  'apps/web/public',
  'node_modules',
  'dist',
];

const EXCLUDED_RULES = [
  // A log with a value in its first argument. The logs of the browser are read by its own player.
  'javascript.lang.security.audit.unsafe-formatstring.unsafe-formatstring',
  // The project installs with pnpm, not with npm.
  'package_managers.npm.npm-missing-minimum-release-age.npm-missing-minimum-release-age',
  // pnpm 11 and later wait one day and block exotic subdependencies without being told.
  'package_managers.pnpm.pnpm-missing-minimum-release-age.pnpm-minimum-release-age',
  'package_managers.pnpm.pnpm-block-exotic-sub-dependencies.pnpm-block-exotic-sub-dependencies',
  // A stricter policy of installation is a decision of the owner (TASK-081).
  'package_managers.pnpm.pnpm-trust-policy.pnpm-trust-policy',
];

/** Reads the JSON of Semgrep. A scan that read no file is a failure, not a pass. */
export function readCodeReport(output) {
  const report = JSON.parse(output);
  const findings = report.results.map(({ check_id, path, start, extra }) => {
    const message = extra.message.replace(/\s+/g, ' ').slice(0, 300);
    return `${extra.severity} ${path}:${start.line} ${check_id}\n    ${message}`;
  });
  return { findings, scannedFiles: report.paths.scanned.length };
}

function findContainerTool() {
  const tool = ['podman', 'docker'].find(
    (name) => spawnSync(name, ['--version'], { stdio: 'ignore' }).status === 0,
  );
  if (!tool) throw new Error('Podman or Docker is needed to run the scanners.');
  return tool;
}

function runScanner(tool, image, args) {
  const result = spawnSync(
    tool,
    [
      'run',
      '--rm',
      // Reads the checkout under SELinux without changing its labels.
      '--security-opt=label=disable',
      `--volume=${REPO_ROOT}:/src:ro`,
      '--workdir=/src',
      // The files belong to another user inside the container.
      '--env=GIT_CONFIG_COUNT=1',
      '--env=GIT_CONFIG_KEY_0=safe.directory',
      '--env=GIT_CONFIG_VALUE_0=/src',
      image,
      ...args,
    ],
    { encoding: 'utf8', timeout: SCAN_TIMEOUT_MS, maxBuffer: OUTPUT_LIMIT_BYTES },
  );
  if (result.error) throw result.error;
  return result;
}

function scanDependencies(tool) {
  const { status, stdout, stderr } = runScanner(tool, OSV_IMAGE, ['scan', 'source', '-r', '/src']);
  console.log(`${stderr}${stdout}`.trim());
  return status === 0;
}

/** Also reads documents and tests, which Semgrep leaves out. What was checked: `.gitleaksignore`. */
function scanSecrets(tool) {
  const options = ['--config=.gitleaks.toml', '--redact', '--no-banner', '--no-color', '--verbose'];
  const { status, stdout, stderr } = runScanner(tool, GITLEAKS_IMAGE, ['dir', ...options, '.']);
  console.log(`${stdout}${stderr}`.trim());
  return status === 0;
}

function scanCode(tool) {
  const { status, stdout, stderr } = runScanner(tool, SEMGREP_IMAGE, [
    'semgrep',
    'scan',
    '--metrics=off',
    '--disable-version-check',
    '--error',
    '--json',
    '--quiet',
    ...RULESETS.map((name) => `--config=${name}`),
    ...NOT_SCANNED.map((pattern) => `--exclude=${pattern}`),
    ...EXCLUDED_RULES.map((rule) => `--exclude-rule=${rule}`),
    '.',
  ]);
  if (status !== 0 && status !== 1) {
    console.error(`Semgrep did not finish (exit ${status}).\n${stderr.slice(-2000)}`);
    return false;
  }
  const { findings, scannedFiles } = readCodeReport(stdout);
  findings.forEach((finding) => console.log(finding));
  console.log(`${findings.length} findings in ${scannedFiles} files`);
  return status === 0 && findings.length === 0 && scannedFiles > 0;
}

function main() {
  const tool = findContainerTool();
  console.log('== Dependencies (OSV-Scanner)');
  const areDependenciesClean = scanDependencies(tool);
  console.log('\n== Secrets (Gitleaks)');
  const areFilesClean = scanSecrets(tool);
  console.log('\n== Code (Semgrep)');
  const isCodeClean = scanCode(tool);
  const isClean = areDependenciesClean && areFilesClean && isCodeClean;
  console.log(`\nsecurity:scan ${isClean ? 'OK' : 'FAILED'}`);
  process.exitCode = isClean ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
